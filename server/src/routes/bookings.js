import express from 'express';
import {
  calculateOrderPricing,
  getServiceScheduleStatus,
  getTodayIST,
  getWeekdayIST,
  isValidImageDataUrl,
  isValidUpiId,
  roundMoney,
} from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, requirePasswordSet, requireServiceActive } from '../middleware/auth.js';
import {
  getCashfreeOrder,
  getCashfreeOrderPayments,
  isCashfreeConfigured,
  refundCashfreeOrder,
} from '../services/cashfree.js';
import {
  sendAdminPaymentEmail,
  sendBookingConfirmationEmails,
  sendBookingStageEmail,
} from '../services/notify.js';
import { formatBookingForViewer, formatBookingsForViewer, getCardHolderSlotStats } from '../services/slots.js';
import { enqueueJob } from '../services/jobQueue.js';
import { validateBookingEligibility } from './payment.js';
import { creditReferralIfFirstBooking } from './referrals.js';

const router = express.Router();

// Pay-first invariant: bookings are never created unpaid and always derive pricing/holder from server PaymentOrder.
router.post('/', requireAuth, requirePasswordSet, requireServiceActive, async (req, res) => {
  try {
    const { paymentOrderId } = req.body || {};
    if (!req.user.isVerified && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Account pending admin verification.' });
    }
    const schedule = getServiceScheduleStatus();
    if (!schedule.isWithinServiceHours && !req.user.isAdmin) {
      return res.status(503).json({ serviceStopped: true, closedForDay: true, error: schedule.serviceClosedMessage });
    }
    if (!schedule.isBookingOpenToday) {
      return res.status(403).json({ bookingClosed: true, error: schedule.bookingCutoffMessage });
    }

    const cleanOrderId = String(paymentOrderId || '').trim();
    if (!cleanOrderId) {
      return res.status(400).json({
        error: 'Bookings require an upfront Cashfree payment (paymentOrderId required).',
      });
    }

    const [existing, paymentOrder] = await Promise.all([
      db.findBookingByOrderId(cleanOrderId),
      db.findPaymentOrderByOrderId(cleanOrderId),
    ]);
    if (existing) {
      if (String(existing.requesterId) !== String(req.user._id) && !req.user.isAdmin) {
        return res.status(403).json({ error: 'Order belongs to another user.' });
      }
      return res.json({ booking: await formatBookingForViewer(existing, req.user) });
    }

    if (!paymentOrder) {
      return res.status(404).json({ error: 'Unknown payment order. Please initiate checkout again.' });
    }
    if (String(paymentOrder.requesterId) !== String(req.user._id) && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Order belongs to another user.' });
    }

    const todayIST = getTodayIST();
    const todayWeekdayIST = getWeekdayIST();
    const [holder, todayBookings, cfOrder, payments] = await Promise.all([
      db.findUserById(paymentOrder.cardHolderId),
      db.listBookings({ cardHolderId: String(paymentOrder.cardHolderId), bookingDateIST: todayIST }),
      getCashfreeOrder(cleanOrderId),
      getCashfreeOrderPayments(cleanOrderId),
    ]);

    if (!holder || !holder.isCardHolder || !holder.isVerified || holder.isBanned) {
      return res.status(404).json({ error: 'Verified card holder not found.' });
    }
    if (!isValidUpiId(holder.upiId)) {
      return res.status(400).json({ error: 'Selected card holder has not set a valid payout UPI ID yet.' });
    }
    if (holder.hostel !== req.user.hostel) {
      return res.status(403).json({
        error: `Hostel restriction: cannot book card holder from ${holder.hostel}.`,
      });
    }

    const count = Number(paymentOrder.clothCount);
    if (!holder.depositDays.includes(todayWeekdayIST)) {
      return res.status(400).json({ error: 'Card holder is not scheduled for deposit today.' });
    }
    if (!holder.isAvailable || holder.selfClothesDate !== todayIST) {
      return res.status(400).json({
        error: 'Card holder has paused availability or not uploaded today\'s cloth count yet.',
      });
    }

    const bookedByOthersToday = todayBookings
      .filter((b) => b.status !== 'cancelled')
      .reduce((sum, b) => sum + Number(b.clothCount || 0), 0);
    const selfClothesToday =
      holder.selfClothesDate === todayIST ? Number(holder.selfClothesToday || 0) : 0;
    const remainingSlots = Math.max(0, 9 - selfClothesToday - bookedByOthersToday);
    if (count > remainingSlots) {
      return res.status(400).json({ error: 'Not enough slots remaining today.' });
    }

    const paidOrderAmount = Number(cfOrder.order_amount || 0);
    if (cfOrder.order_status !== 'PAID') {
      await db.updatePaymentOrderByOrderId(cleanOrderId, { status: 'FAILED' });
      return res.status(402).json({
        paid: false,
        status: cfOrder.order_status || 'FAILED',
        orderId: cleanOrderId,
        cardHolderId: String(paymentOrder.cardHolderId),
        clothCount: count,
        amount: Number(paymentOrder.expectedAmount),
        error: 'Cashfree order is not PAID.',
      });
    }
    if (paidOrderAmount + 0.01 < Number(paymentOrder.expectedAmount)) {
      return res.status(400).json({ error: 'Paid amount does not match booking total.' });
    }

    const expectedCustomerId = String(paymentOrder.requesterId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
    if (cfOrder.customer_details?.customer_id && cfOrder.customer_details.customer_id !== expectedCustomerId) {
      return res.status(403).json({ error: 'Payment order does not belong to your account.' });
    }
    const paidPayment = payments.find((p) => p.payment_status === 'SUCCESS') || payments[0];

    if (Number(paymentOrder.freeClothes || 0) > 0) {
      const alreadyUsed = await db.hasActivePaidBookingForRequester(req.user._id);
      if (alreadyUsed) {
        return res.status(409).json({
          error: 'First-booking free cloth welcome offer has already been used.',
        });
      }
    }

    const booking = await db.createBooking({
      requesterId: String(paymentOrder.requesterId),
      cardHolderId: String(holder._id),
      hostel: paymentOrder.hostel || req.user.hostel,
      clothCount: count,
      freeClothes: Number(paymentOrder.freeClothes || 0),
      discountAmount: Number(paymentOrder.discountAmount || 0),
      baseAmount: Number(paymentOrder.baseAmount),
      customerFee: Number(paymentOrder.customerFee || 0),
      customerGst: Number(paymentOrder.customerGst || 0),
      totalAmount: paidOrderAmount || Number(paymentOrder.expectedAmount),
      grossCardHolderEarning: Number(paymentOrder.grossCardHolderEarning),
      cardHolderFee: Number(paymentOrder.cardHolderFee || 0),
      cardHolderGst: Number(paymentOrder.cardHolderGst || 0),
      cardHolderEarning: Number(paymentOrder.cardHolderEarning),
      platformFee: Number(paymentOrder.platformFee),
      status: 'accepted',
      bookingDateIST: getTodayIST(),
      paymentOrderId: cleanOrderId,
      paymentStatus: 'PAID',
      paymentId: paidPayment?.cf_payment_id ? String(paidPayment.cf_payment_id) : '',
    });
    await db.updatePaymentOrderByOrderId(cleanOrderId, { status: 'PAID' });
    await creditReferralIfFirstBooking({ requesterUser: req.user, booking });

    enqueueJob('admin-payment-email', () =>
      sendAdminPaymentEmail({
        orderId: cleanOrderId,
        clothCount: booking.clothCount,
        totalAmount: booking.totalAmount,
        baseAmount: booking.baseAmount,
        customerTotalFee: Number(booking.customerFee || 0) + Number(booking.customerGst || 0),
        cardHolderEarning: booking.cardHolderEarning,
        platformFee: booking.platformFee,
        hostel: booking.hostel,
        requesterName: req.user.name,
        cardHolderName: holder.name,
      })
    );

    enqueueJob('booking-confirmation-emails', () =>
      sendBookingConfirmationEmails({
        booking,
        requester: req.user,
        cardHolder: holder,
      })
    );

    return res.status(201).json({ booking: await formatBookingForViewer(booking, req.user) });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.status ? err.message : 'Booking creation failed.' });
  }
});

router.post('/redeem-free-day', requireAuth, requirePasswordSet, requireServiceActive, async (req, res) => {
  try {
    const { cardHolderId, clothCount } = req.body || {};
    await db.expireOverdueRewardCoupons(String(req.user._id));
    const freshUser = (await db.findUserById(req.user._id)) || req.user;
    if (Number(freshUser.freeLaundryDayCredits || 0) < 1) {
      return res.status(400).json({ error: 'You do not have an active (unexpired) Free 1-Day Laundry pass.' });
    }

    const check = await validateBookingEligibility(req.user, cardHolderId, clothCount);
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const orderId = `free_${String(check.holder._id).slice(-6)}_${Date.now()}`;
    const consumedUser = await db.tryConsumeFreeLaundryDayCredit(req.user._id, orderId);
    if (!consumedUser) {
      return res.status(409).json({ error: 'Free 1-Day Laundry pass was already used or has expired (7-day limit).' });
    }
    const rewardCouponId = consumedUser._consumedCouponId || '';

    const pricing = calculateOrderPricing(check.count, {
      ...check.settings,
      freeClothes: 0,
      firstBookingOffer: false,
    });

    let booking;
    try {
      booking = await db.createBooking({
        requesterId: String(req.user._id),
        cardHolderId: String(check.holder._id),
        hostel: req.user.hostel,
        clothCount: check.count,
        freeClothes: check.count,
        discountAmount: roundMoney(check.count * 10),
        baseAmount: 0,
        customerFee: 0,
        customerGst: 0,
        totalAmount: 0,
        grossCardHolderEarning: pricing.grossCardHolderEarning,
        cardHolderFee: pricing.cardHolderOrderFee,
        cardHolderGst: pricing.cardHolderGstAmount,
        cardHolderEarning: pricing.cardHolderEarning,
        platformFee: 0,
        status: 'accepted',
        bookingDateIST: getTodayIST(),
        paymentOrderId: orderId,
        paymentStatus: 'PAID',
        paymentId: 'FREE_DAY_REWARD',
        payoutStatus: 'PENDING',
        isFreeDayReward: true,
        rewardCouponId,
        referralDiscountPercent: 100,
      });
    } catch (createErr) {
      await db.refundFreeLaundryDayCredit(req.user._id, rewardCouponId);
      throw createErr;
    }

    await creditReferralIfFirstBooking({
      requesterUser: req.user,
      booking,
      settings: check.settings,
    });

    enqueueJob('admin-payment-email', () =>
      sendAdminPaymentEmail({
        orderId,
        clothCount: booking.clothCount,
        totalAmount: 0,
        baseAmount: 0,
        customerTotalFee: 0,
        cardHolderEarning: booking.cardHolderEarning,
        platformFee: 0,
        hostel: booking.hostel,
        requesterName: `${req.user.name} (Weekly Referral Winner Free Day)`,
        cardHolderName: check.holder.name,
      })
    );

    enqueueJob('booking-confirmation-emails', () =>
      sendBookingConfirmationEmails({
        booking,
        requester: req.user,
        cardHolder: check.holder,
      })
    );

    return res.status(201).json({
      booking: await formatBookingForViewer(booking, req.user),
      freeLaundryDayCredits: Number(consumedUser.freeLaundryDayCredits || 0),
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.status ? err.message : 'Could not redeem free laundry day.' });
  }
});

router.get('/:userId', requireAuth, requirePasswordSet, async (req, res) => {
  try {
    const userId = String(req.params.userId);
    if (String(req.user._id) !== userId && req.user.isAdmin !== true) {
      return res.status(403).json({ error: 'Not authorized to view these bookings.' });
    }

    const filter = { $or: [{ requesterId: userId }, { cardHolderId: userId }] };
    const projection = req.query.lite === '1' ? '-depositPhoto -returnPhoto' : null;
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;

    if (hasPagination) {
      const paged = await db.listBookingsPaginated(filter, {
        page: req.query.page,
        limit: req.query.limit || 25,
        projection,
      });
      const formatted = await formatBookingsForViewer(paged.items, req.user);
      return res.json({
        bookings: formatted,
        page: paged.page,
        limit: paged.limit,
        total: paged.total,
        totalPages: paged.totalPages,
        hasMore: paged.hasMore,
      });
    }

    const bookings = await db.listBookings(filter, projection);
    const formatted = await formatBookingsForViewer(bookings, req.user);
    return res.json({ bookings: formatted, total: formatted.length, page: 1, totalPages: 1, hasMore: false });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load bookings.' });
  }
});

router.patch('/:id/accept', requireAuth, requirePasswordSet, async (req, res) => {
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
    return res.status(500).json({ error: 'Failed to accept booking.' });
  }
});

router.patch('/:id/deposited', requireAuth, requirePasswordSet, async (req, res) => {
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
    if (!depositPhoto || !isValidImageDataUrl(depositPhoto)) {
      return res.status(400).json({ error: 'Valid deposit counter proof photo (PNG/JPG/WEBP) is required.' });
    }

    const now = new Date();
    const expectedReturnDate = new Date(now.getTime() + 3 * 86400000);
    const updated = await db.updateBookingById(booking._id, {
      status: 'deposited',
      depositDate: now.toISOString(),
      expectedReturnDate: expectedReturnDate.toISOString(),
      depositPhoto,
    });
    enqueueJob('stage-email-deposited', async () => {
      const requester = await db.findUserById(booking.requesterId);
      await sendBookingStageEmail({ booking: updated, recipient: requester, stage: 'deposited', counterPartyName: req.user.name });
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to mark deposited.' });
  }
});

router.patch('/:id/returned', requireAuth, requirePasswordSet, async (req, res) => {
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
    if (!returnPhoto || !isValidImageDataUrl(returnPhoto)) {
      return res.status(400).json({ error: 'Valid return ready proof photo (PNG/JPG/WEBP) is required.' });
    }

    const updated = await db.updateBookingById(booking._id, {
      status: 'returned',
      returnPhoto,
    });
    enqueueJob('stage-email-returned', async () => {
      const requester = await db.findUserById(booking.requesterId);
      await sendBookingStageEmail({ booking: updated, recipient: requester, stage: 'returned', counterPartyName: req.user.name });
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to mark returned.' });
  }
});

router.patch('/:id/confirm', requireAuth, requirePasswordSet, async (req, res) => {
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
    enqueueJob('stage-email-confirmed', async () => {
      const holder = await db.findUserById(booking.cardHolderId);
      await sendBookingStageEmail({ booking: updated, recipient: holder, stage: 'confirmed', counterPartyName: req.user.name });
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to confirm receipt.' });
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
    const isCashfreePaid =
      booking.paymentStatus === 'PAID' &&
      !booking.isFreeDayReward &&
      Number(booking.totalAmount || 0) > 0;
    if (isCashfreePaid && isCashfreeConfigured() && booking.paymentOrderId) {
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
    if (booking.isFreeDayReward) {
      await db.refundFreeLaundryDayCredit(booking.requesterId, booking.rewardCouponId || '');
    } else if (Number(booking.referralDiscountPercent || 0) === 50 || Number(booking.referralDiscountPercent || 0) === 25) {
      await db.refundReferralDiscountCredit(booking.requesterId, booking.referralDiscountPercent, booking.rewardCouponId || '');
    }
    if (booking.couponCode) {
      await db.refundDiscountCoupon(booking.couponCode, booking.requesterId);
    }
    await db.cancelQualifiedReferralByBookingId(booking._id);
    enqueueJob('stage-email-cancelled', async () => {
      const [requester, holder] = await Promise.all([
        db.findUserById(booking.requesterId),
        db.findUserById(booking.cardHolderId),
      ]);
      await Promise.all([
        sendBookingStageEmail({ booking: updated, recipient: requester, stage: 'cancelled' }),
        sendBookingStageEmail({ booking: updated, recipient: holder, stage: 'cancelled' }),
      ]);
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
