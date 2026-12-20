import express from 'express';
import { calculateOrderPricing, getTodayIST, getWeekdayIST } from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, requireServiceActive } from '../middleware/auth.js';
import {
  getCashfreeOrder,
  getCashfreeOrderPayments,
  isCashfreeConfigured,
  refundCashfreeOrder,
} from '../services/cashfree.js';
import { formatBookingForViewer, formatBookingsForViewer, getCardHolderSlotStats } from '../services/slots.js';

const router = express.Router();

// Pay-first invariant: bookings are never created unpaid.
router.post('/', requireAuth, requireServiceActive, async (req, res) => {
  try {
    const { cardHolderId, clothCount, paymentOrderId } = req.body || {};
    if (!req.user.isVerified && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Account pending admin verification.' });
    }

    const holder = await db.findUserById(cardHolderId);
    if (!holder || !holder.isCardHolder || !holder.isVerified || holder.isBanned) {
      return res.status(404).json({ error: 'Verified card holder not found.' });
    }
    if (holder.hostel !== req.user.hostel) {
      return res.status(403).json({
        error: `Hostel restriction: cannot book card holder from ${holder.hostel}.`,
      });
    }

    const cleanOrderId = String(paymentOrderId || '').trim();
    if (!cleanOrderId) {
      return res.status(400).json({
        error: 'Bookings require an upfront Cashfree payment (paymentOrderId required).',
      });
    }

    const existing = await db.findBookingByOrderId(cleanOrderId);
    if (existing) {
      if (String(existing.requesterId) !== String(req.user._id) && !req.user.isAdmin) {
        return res.status(403).json({ error: 'Order belongs to another user.' });
      }
      return res.json({ booking: await formatBookingForViewer(existing, req.user) });
    }

    const count = Number(clothCount);
    if (!Number.isInteger(count) || count < 1 || count > 9) {
      return res.status(400).json({ error: 'Cloth count must be 1–9.' });
    }

    const todayWeekdayIST = getWeekdayIST();
    if (!holder.depositDays.includes(todayWeekdayIST)) {
      return res.status(400).json({ error: 'Card holder is not scheduled for deposit today.' });
    }

    const stats = await getCardHolderSlotStats(holder);
    if (count > stats.remainingSlots) {
      return res.status(400).json({ error: 'Not enough slots remaining today.' });
    }

    const settings = await db.getSettings();
    const pricing = calculateOrderPricing(count, settings);
    const cfOrder = await getCashfreeOrder(cleanOrderId);
    const paidOrderAmount = Number(cfOrder.order_amount || 0);
    if (cfOrder.order_status !== 'PAID' || paidOrderAmount + 0.01 < pricing.totalAmount) {
      return res.status(400).json({ error: 'Cashfree order is not PAID.' });
    }
    const expectedCustomerId = String(req.user._id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
    if (cfOrder.customer_details?.customer_id && cfOrder.customer_details.customer_id !== expectedCustomerId) {
      return res.status(403).json({ error: 'Payment order does not belong to your account.' });
    }
    const payments = await getCashfreeOrderPayments(cleanOrderId);
    const paidPayment = payments.find((p) => p.payment_status === 'SUCCESS') || payments[0];

    const booking = await db.createBooking({
      requesterId: String(req.user._id),
      cardHolderId: String(holder._id),
      hostel: req.user.hostel,
      clothCount: count,
      baseAmount: pricing.baseAmount,
      customerFee: pricing.customerGatewayFee,
      customerGst: pricing.customerGstAmount,
      totalAmount: paidOrderAmount || pricing.totalAmount,
      grossCardHolderEarning: pricing.grossCardHolderEarning,
      cardHolderFee: pricing.cardHolderOrderFee,
      cardHolderGst: pricing.cardHolderGstAmount,
      cardHolderEarning: pricing.cardHolderEarning,
      platformFee: pricing.platformFee,
      status: 'accepted',
      bookingDateIST: getTodayIST(),
      paymentOrderId: cleanOrderId,
      paymentStatus: 'PAID',
      paymentId: paidPayment?.cf_payment_id ? String(paidPayment.cf_payment_id) : '',
    });

    return res.status(201).json({ booking: await formatBookingForViewer(booking, req.user) });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Booking creation failed.' });
  }
});

router.get('/:userId', requireAuth, async (req, res) => {
  try {
    const userId = String(req.params.userId);
    if (String(req.user._id) !== userId && req.user.isAdmin !== true) {
      return res.status(403).json({ error: 'Not authorized to view these bookings.' });
    }

    const bookings = await db.listBookings({
      $or: [{ requesterId: userId }, { cardHolderId: userId }],
    });

    const formatted = await formatBookingsForViewer(bookings, req.user);
    return res.json({ bookings: formatted });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load bookings.' });
  }
});

router.patch('/:id/accept', requireAuth, async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (String(booking.cardHolderId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Only the assigned card holder can accept.' });
    }
    if (booking.status !== 'pending') {
      return res.status(400).json({ error: `Cannot accept booking in "${booking.status}" state.` });
    }

    const updated = await db.updateBookingById(booking._id, { status: 'accepted' });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to accept booking.' });
  }
});

router.patch('/:id/deposited', requireAuth, async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (String(booking.cardHolderId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Only the assigned card holder can mark deposited.' });
    }
    if (booking.status !== 'accepted') {
      return res.status(400).json({ error: 'Booking must be accepted before marking deposited.' });
    }
    const depositPhoto = String(req.body?.depositPhoto || '').trim();
    if (!depositPhoto) {
      return res.status(400).json({ error: 'Deposit counter proof photo is required.' });
    }

    const now = new Date();
    const expectedReturnDate = new Date(now.getTime() + 3 * 86400000);
    const updated = await db.updateBookingById(booking._id, {
      status: 'deposited',
      depositDate: now.toISOString(),
      expectedReturnDate: expectedReturnDate.toISOString(),
      depositPhoto,
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to mark deposited.' });
  }
});

router.patch('/:id/returned', requireAuth, async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (String(booking.cardHolderId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Only the assigned card holder can mark returned.' });
    }
    if (booking.status !== 'deposited') {
      return res.status(400).json({ error: 'Booking must be deposited before marking returned.' });
    }
    const returnPhoto = String(req.body?.returnPhoto || '').trim();
    if (!returnPhoto) {
      return res.status(400).json({ error: 'Return ready proof photo is required.' });
    }

    const updated = await db.updateBookingById(booking._id, {
      status: 'returned',
      returnPhoto,
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to mark returned.' });
  }
});

router.patch('/:id/confirm', requireAuth, async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (String(booking.requesterId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Only the requester can confirm receipt.' });
    }
    if (booking.status !== 'returned') {
      return res.status(400).json({ error: 'Booking must be marked returned first.' });
    }
    if (booking.paymentStatus !== 'PAID') {
      return res.status(400).json({ error: 'Booking payment is not in PAID state.' });
    }

    const updated = await db.updateBookingById(booking._id, { status: 'confirmed' });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to confirm receipt.' });
  }
});

router.patch('/:id/cancel', requireAuth, async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });

    const isParticipant =
      String(booking.requesterId) === String(req.user._id) ||
      String(booking.cardHolderId) === String(req.user._id) ||
      req.user.isAdmin === true;
    if (!isParticipant) {
      return res.status(403).json({ error: 'Not authorized to cancel this booking.' });
    }
    if (booking.status !== 'pending' && booking.status !== 'accepted') {
      return res.status(400).json({
        error: 'Cancellation is only allowed before deposit (pending or accepted state).',
      });
    }

    let refundId = booking.refundId || '';
    if (booking.paymentStatus === 'PAID' && isCashfreeConfigured() && booking.paymentOrderId) {
      try {
        const cfRefund = await refundCashfreeOrder({
          orderId: booking.paymentOrderId,
          refundAmount: booking.totalAmount,
          refundId: `ref_${String(booking._id).slice(-8)}_${Date.now()}`,
        });
        if (cfRefund?.cf_refund_id) {
          refundId = String(cfRefund.cf_refund_id);
        }
      } catch (refundErr) {
        return res.status(502).json({
          error: `Cashfree refund could not be initiated: ${refundErr.message}`,
        });
      }
    }

    const updated = await db.updateBookingById(booking._id, {
      status: 'cancelled',
      paymentStatus: booking.paymentStatus === 'PAID' ? 'REFUNDED' : booking.paymentStatus,
      payoutStatus: booking.paymentStatus === 'PAID' ? 'REFUNDED' : booking.payoutStatus,
      refundId,
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to cancel booking.' });
  }
});

router.patch('/:id/extend', requireAuth, async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (String(booking.requesterId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Only the requester can extend the return deadline.' });
    }
    if (booking.status !== 'deposited' && booking.status !== 'returned') {
      return res.status(400).json({ error: 'Extensions apply only after deposit and before confirmation.' });
    }
    if (Number(booking.extendCount || 0) >= 2) {
      return res.status(400).json({ error: 'Maximum 2 extensions (+4 days) already used.' });
    }

    const baseDate = booking.expectedReturnDate ? new Date(booking.expectedReturnDate) : new Date();
    const nextReturn = new Date(baseDate.getTime() + 2 * 86400000);
    const updated = await db.updateBookingById(booking._id, {
      expectedReturnDate: nextReturn.toISOString(),
      extendCount: Number(booking.extendCount || 0) + 1,
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to extend return date.' });
  }
});

router.patch('/:id/report', requireAuth, async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });

    const isRequester = String(booking.requesterId) === String(req.user._id);
    const isCardHolder = String(booking.cardHolderId) === String(req.user._id);
    if (!isRequester && !isCardHolder) {
      return res.status(403).json({ error: 'Only booking participants can report an issue.' });
    }
    if (booking.status === 'cancelled' || booking.status === 'disputed') {
      return res.status(400).json({ error: `Cannot report a ${booking.status} booking.` });
    }

    const reason = String(req.body?.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ error: 'Dispute reason is required.' });
    }

    const counterpartyId = isRequester ? booking.cardHolderId : booking.requesterId;
    const counterparty = await db.findUserById(counterpartyId);
    if (counterparty) {
      await db.updateUserById(counterparty._id, {
        reportCount: Number(counterparty.reportCount || 0) + 1,
      });
    }

    const updated = await db.updateBookingById(booking._id, {
      status: 'disputed',
      reportReason: reason,
      reportedBy: String(req.user._id),
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to report dispute.' });
  }
});

export default router;
