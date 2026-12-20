import express from 'express';
import { calculateOrderPricing, env, getTodayIST, getWeekdayIST } from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, requireServiceActive } from '../middleware/auth.js';
import {
  createCashfreeOrder,
  ensureCashfreeVendor,
  getCashfreeOrder,
  getCashfreeOrderPayments,
  verifyCashfreeWebhookSignature,
} from '../services/cashfree.js';
import { formatBookingForViewer, getCardHolderSlotStats } from '../services/slots.js';

const router = express.Router();

async function validateBookingEligibility(requester, cardHolderId, clothCount) {
  if (!requester.isVerified && !requester.isAdmin) {
    return { status: 403, error: 'Your student account is awaiting admin verification.' };
  }
  const count = Number(clothCount);
  if (!Number.isInteger(count) || count < 1 || count > 9) {
    return { status: 400, error: 'Cloth count must be an integer between 1 and 9.' };
  }

  const holder = await db.findUserById(cardHolderId);
  if (!holder || !holder.isCardHolder || !holder.isVerified || holder.isBanned) {
    return { status: 404, error: 'Verified card holder not found.' };
  }
  if (String(holder._id) === String(requester._id)) {
    return { status: 400, error: 'You cannot book your own laundry card.' };
  }
  if (holder.hostel !== requester.hostel) {
    return {
      status: 403,
      error: `Hostel restriction: you belong to ${requester.hostel}, cannot book ${holder.hostel}.`,
    };
  }
  if (!holder.isAvailable) {
    return { status: 400, error: 'This card holder has paused availability.' };
  }

  const todayWeekdayIST = getWeekdayIST();
  if (!Array.isArray(holder.depositDays) || !holder.depositDays.includes(todayWeekdayIST)) {
    return {
      status: 400,
      error: `This card holder only deposits on ${holder.depositDays.join(', ')} (today is ${todayWeekdayIST} IST).`,
    };
  }

  const stats = await getCardHolderSlotStats(holder);
  if (count > stats.remainingSlots) {
    return {
      status: 400,
      error: `Only ${stats.remainingSlots} slot(s) remaining for this card holder today.`,
    };
  }

  return { ok: true, holder, count, stats };
}

router.post('/create-order', requireAuth, requireServiceActive, async (req, res) => {
  try {
    const { cardHolderId, clothCount } = req.body || {};
    const check = await validateBookingEligibility(req.user, cardHolderId, clothCount);
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const settings = await db.getSettings();
    const pricing = calculateOrderPricing(check.count, settings);
    const amount = pricing.totalAmount;
    const orderId = `ls_${String(check.holder._id).slice(-6)}_${Date.now()}`;

    let orderSplits;
    if (env.cashfreeEnableSplit && check.holder.upiId) {
      const vendorId = await ensureCashfreeVendor(check.holder);
      if (vendorId) {
        if (!check.holder.cashfreeVendorId) {
          await db.updateUserById(check.holder._id, { cashfreeVendorId: vendorId });
        }
        orderSplits = [{ vendor_id: vendorId, amount: pricing.cardHolderEarning }];
      }
    }

    const reqOrigin = String(req.headers.origin || '').trim();
    const returnOrigin = reqOrigin.startsWith('https://') ? reqOrigin : '';

    const cfOrder = await createCashfreeOrder({
      orderId,
      amount,
      customerId: req.user._id,
      customerName: req.user.name,
      customerEmail: req.user.email,
      customerPhone: req.user.mobileNumber,
      orderNote: `LaundryShare ${check.count} clothes + fee/GST (${req.user.hostel})`,
      orderSplits,
      orderTags: {
        requester_id: String(req.user._id),
        card_holder_id: String(check.holder._id),
        cloth_count: String(check.count),
        hostel: String(req.user.hostel),
      },
      returnOrigin,
    });

    return res.json({
      orderId: cfOrder.order_id || orderId,
      paymentSessionId: cfOrder.payment_session_id,
      amount,
      pricing,
      clothCount: check.count,
      mode: env.cashfreeEnv,
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Failed to initiate Cashfree order.',
    });
  }
});

router.post('/verify', requireAuth, requireServiceActive, async (req, res) => {
  try {
    const { orderId, cardHolderId, clothCount } = req.body || {};
    const cleanOrderId = String(orderId || '').trim();
    if (!cleanOrderId) {
      return res.status(400).json({ error: 'orderId is required.' });
    }

    // Idempotent check
    const existing = await db.findBookingByOrderId(cleanOrderId);
    if (existing) {
      if (String(existing.requesterId) !== String(req.user._id) && !req.user.isAdmin) {
        return res.status(403).json({ error: 'Order belongs to another user.' });
      }
      return res.json({ booking: await formatBookingForViewer(existing, req.user) });
    }

    const check = await validateBookingEligibility(req.user, cardHolderId, clothCount);
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const cfOrder = await getCashfreeOrder(cleanOrderId);
    if (cfOrder.order_status !== 'PAID') {
      return res.status(400).json({
        error: `Payment not completed (Cashfree status: ${cfOrder.order_status || 'UNKNOWN'}).`,
      });
    }
    if (cfOrder.order_currency && String(cfOrder.order_currency).toUpperCase() !== 'INR') {
      return res.status(400).json({ error: 'Invalid payment currency.' });
    }

    // Security invariant: bind Cashfree order strictly to authenticated requester and selected holder/count
    const expectedCustomerId = String(req.user._id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
    if (cfOrder.customer_details?.customer_id && cfOrder.customer_details.customer_id !== expectedCustomerId) {
      return res.status(403).json({ error: 'Payment order does not belong to your account.' });
    }
    const tags = cfOrder.order_tags || {};
    if (tags.requester_id && String(tags.requester_id) !== String(req.user._id)) {
      return res.status(403).json({ error: 'Payment order requester mismatch.' });
    }
    if (tags.card_holder_id && String(tags.card_holder_id) !== String(check.holder._id)) {
      return res.status(400).json({ error: 'Payment order card holder mismatch.' });
    }
    if (tags.cloth_count && Number(tags.cloth_count) !== check.count) {
      return res.status(400).json({ error: 'Payment order cloth count mismatch.' });
    }

    const settings = await db.getSettings();
    const pricing = calculateOrderPricing(check.count, settings);
    const paidOrderAmount = Number(cfOrder.order_amount || 0);
    if (paidOrderAmount + 0.01 < pricing.totalAmount) {
      return res.status(400).json({ error: 'Paid amount does not match booking total.' });
    }

    const payments = await getCashfreeOrderPayments(cleanOrderId);
    const paidPayment = payments.find((p) => p.payment_status === 'SUCCESS') || payments[0];
    if (payments.length > 0 && paidPayment?.payment_status !== 'SUCCESS') {
      return res.status(400).json({ error: 'Cashfree payment transaction is not marked SUCCESS.' });
    }

    const splitActive = Boolean(env.cashfreeEnableSplit && check.holder.cashfreeVendorId);
    let booking;
    try {
      booking = await db.createBooking({
        requesterId: String(req.user._id),
        cardHolderId: String(check.holder._id),
        hostel: req.user.hostel,
        clothCount: check.count,
        baseAmount: pricing.baseAmount,
        customerFee: pricing.customerGatewayFee,
        customerGst: pricing.customerGstAmount,
        totalAmount: paidOrderAmount || pricing.totalAmount,
        grossCardHolderEarning: pricing.grossCardHolderEarning,
        cardHolderFee: pricing.cardHolderOrderFee,
        cardHolderGst: pricing.cardHolderGstAmount,
        cardHolderEarning: pricing.cardHolderEarning,
        platformFee: pricing.platformFee,
        // Paid orders immediately confirm & unlock details for both Card Holder and Requester
        status: 'accepted',
        bookingDateIST: getTodayIST(),
        depositDate: null,
        expectedReturnDate: null,
        extendCount: 0,
        depositPhoto: '',
        returnPhoto: '',
        reportReason: '',
        reportedBy: '',
        paymentOrderId: cleanOrderId,
        paymentStatus: 'PAID',
        paymentId: paidPayment?.cf_payment_id ? String(paidPayment.cf_payment_id) : String(cfOrder.cf_order_id || ''),
        payoutStatus: splitActive ? 'PAID_OUT' : 'PENDING',
        payoutReference: splitActive ? 'CASHFREE_EASY_SPLIT' : '',
        payoutPaidAt: splitActive ? new Date().toISOString() : null,
      });
    } catch (createErr) {
      if (createErr?.code === 11000 || createErr?.status === 409) {
        const dup = await db.findBookingByOrderId(cleanOrderId);
        if (dup && String(dup.requesterId) === String(req.user._id)) {
          return res.json({ booking: await formatBookingForViewer(dup, req.user) });
        }
      }
      throw createErr;
    }

    return res.status(201).json({
      booking: await formatBookingForViewer(booking, req.user),
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Failed to verify Cashfree payment.',
    });
  }
});

router.post('/webhook', async (req, res) => {
  try {
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];

    if (!env.cashfreeSecretKey) {
      return res.status(503).json({ error: 'Cashfree webhook secret not configured.' });
    }

    const valid = verifyCashfreeWebhookSignature({
      rawBody: req.rawBody || '',
      timestamp,
      signature,
    });

    if (!valid) {
      return res.status(401).json({ error: 'Invalid Cashfree webhook signature.' });
    }

    const event = req.body || {};
    const orderId = event?.data?.order?.order_id;
    const cfPaymentId = event?.data?.payment?.cf_payment_id;
    const eventType = event?.type || '';

    if (orderId) {
      const booking = await db.findBookingByOrderId(orderId);
      if (booking) {
        if (eventType.includes('REFUND') && event?.data?.refund?.refund_status === 'SUCCESS') {
          await db.updateBookingById(booking._id, {
            paymentStatus: 'REFUNDED',
            refundId: String(event.data.refund.cf_refund_id || booking.refundId || ''),
          });
        } else if (cfPaymentId && !booking.paymentId) {
          await db.updateBookingById(booking._id, {
            paymentId: String(cfPaymentId),
          });
        }
      }
    }

    return res.json({ received: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Webhook processing error.' });
  }
});

export default router;
