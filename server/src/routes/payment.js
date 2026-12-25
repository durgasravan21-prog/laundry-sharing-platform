import express from 'express';
import {
  calculateOrderPricing,
  env,
  getServiceScheduleStatus,
  getTodayIST,
  getWeekdayIST,
  isValidUpiId,
} from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, requirePasswordSet, requireServiceActive } from '../middleware/auth.js';
import {
  createCashfreeOrder,
  ensureCashfreeVendor,
  getCashfreeOrder,
  getCashfreeOrderPayments,
  verifyCashfreeWebhookSignature,
} from '../services/cashfree.js';
import { sendAdminPaymentEmail, sendBookingConfirmationEmails } from '../services/notify.js';
import { enqueueJob } from '../services/jobQueue.js';
import { formatBookingForViewer, getCardHolderSlotStats } from '../services/slots.js';
import { creditReferralIfFirstBooking } from './referrals.js';

const router = express.Router();

export async function validateBookingEligibility(requester, cardHolderId, clothCount) {
  if (!requester.isVerified && !requester.isAdmin) {
    return { status: 403, error: 'Your student account is awaiting admin verification.' };
  }
  const schedule = getServiceScheduleStatus();
  if (!schedule.isWithinServiceHours && !requester.isAdmin) {
    return { status: 503, error: schedule.serviceClosedMessage };
  }
  if (!schedule.isBookingOpenToday) {
    return { status: 403, error: schedule.bookingCutoffMessage };
  }
  const count = Number(clothCount);
  if (!Number.isInteger(count) || count < 1 || count > 9) {
    return { status: 400, error: 'Cloth count must be an integer between 1 and 9.' };
  }

  const todayIST = getTodayIST();
  const todayWeekdayIST = getWeekdayIST();
  const [holder, todayBookings, settings] = await Promise.all([
    db.findUserById(cardHolderId),
    db.listBookings({ cardHolderId: String(cardHolderId), bookingDateIST: todayIST }),
    db.getSettings(),
  ]);

  if (!holder || !holder.isCardHolder || !holder.isVerified || holder.isBanned) {
    return { status: 404, error: 'Verified card holder not found.' };
  }
  if (!isValidUpiId(holder.upiId)) {
    return { status: 400, error: 'Selected card holder has not set a valid payout UPI ID yet.' };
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

  if (!Array.isArray(holder.depositDays) || !holder.depositDays.includes(todayWeekdayIST)) {
    return {
      status: 400,
      error: `This card holder only deposits on ${holder.depositDays.join(', ')} (today is ${todayWeekdayIST} IST).`,
    };
  }
  if (holder.selfClothesDate !== todayIST) {
    return {
      status: 400,
      error: 'This card holder has not uploaded/confirmed today\'s cloth count yet (auto-paused to avoid misunderstanding).',
    };
  }

  const bookedByOthersToday = todayBookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + Number(b.clothCount || 0), 0);
  const selfClothesToday =
    holder.selfClothesDate === todayIST ? Number(holder.selfClothesToday || 0) : 0;
  const stats = {
    todayIST,
    todayWeekdayIST,
    selfClothesToday,
    selfClothesLocked: holder.selfClothesLockedDate === todayIST,
    bookedByOthersToday,
    remainingSlots: Math.max(0, 9 - selfClothesToday - bookedByOthersToday),
  };

  if (count > stats.remainingSlots) {
    return {
      status: 400,
      error: `Only ${stats.remainingSlots} slot(s) remaining for this card holder today.`,
    };
  }

  return { ok: true, holder, count, stats, settings };
}

router.post('/create-order', requireAuth, requirePasswordSet, requireServiceActive, async (req, res) => {
  try {
    const { cardHolderId, clothCount, useReferralReward } = req.body || {};
    const [check, hasBooking] = await Promise.all([
      validateBookingEligibility(req.user, cardHolderId, clothCount),
      db.hasActivePaidBookingForRequester(req.user._id),
    ]);
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const wantRefReward = useReferralReward !== false;
    let referralDiscountPercent = 0;
    if (wantRefReward) {
      if (Number(req.user.referralDiscount50Credits || 0) >= 1) {
        referralDiscountPercent = 50;
      } else if (Number(req.user.referralDiscount25Credits || 0) >= 1) {
        referralDiscountPercent = 25;
      }
    }

    const firstBookingOffer = !hasBooking && referralDiscountPercent === 0;
    const pricing = calculateOrderPricing(check.count, {
      ...check.settings,
      firstBookingOffer,
      referralDiscountPercent,
    });
    const amount = pricing.totalAmount;
    const orderId = `ls_${String(check.holder._id).slice(-6)}_${Date.now()}`;

    let orderSplits;
    if (env.cashfreeEnableSplit && check.holder.upiId && pricing.cardHolderEarning <= amount) {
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

    const noteSuffix =
      referralDiscountPercent > 0
        ? ` (${referralDiscountPercent}% Referral Discount)`
        : pricing.freeClothes
        ? ' (1st Cloth Free)'
        : '';

    const cfOrder = await createCashfreeOrder({
      orderId,
      amount,
      customerId: req.user._id,
      customerName: req.user.name,
      customerEmail: req.user.email,
      customerPhone: req.user.mobileNumber,
      orderNote: `LaundryShare ${check.count} clothes${noteSuffix} (${req.user.hostel})`,
      orderSplits,
      orderTags: {
        requester_id: String(req.user._id),
        card_holder_id: String(check.holder._id),
        cloth_count: String(check.count),
        hostel: String(req.user.hostel),
      },
      returnOrigin,
    });

    const finalOrderId = String(cfOrder.order_id || orderId);
    await db.createPaymentOrder({
      orderId: finalOrderId,
      requesterId: String(req.user._id),
      cardHolderId: String(check.holder._id),
      hostel: req.user.hostel,
      clothCount: check.count,
      freeClothes: pricing.freeClothes,
      referralDiscountPercent,
      discountAmount: pricing.discountAmount,
      baseAmount: pricing.baseAmount,
      customerFee: pricing.customerGatewayFee,
      customerGst: pricing.customerGstAmount,
      expectedAmount: amount,
      grossCardHolderEarning: pricing.grossCardHolderEarning,
      cardHolderFee: pricing.cardHolderOrderFee,
      cardHolderGst: pricing.cardHolderGstAmount,
      cardHolderEarning: pricing.cardHolderEarning,
      platformFee: pricing.platformFee,
      status: 'CREATED',
    });

    return res.json({
      orderId: finalOrderId,
      paymentSessionId: cfOrder.payment_session_id,
      amount,
      pricing,
      clothCount: check.count,
      mode: env.cashfreeEnv,
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.status ? err.message : 'Failed to initiate Cashfree order.',
    });
  }
});

async function finalizePaidCashfreeOrder({ cleanOrderId, paymentOrder, requesterUser, cfOrder, payments }) {
  const existing = await db.findBookingByOrderId(cleanOrderId);
  if (existing) {
    return { booking: existing, alreadyExisted: true };
  }

  if (Number(paymentOrder.freeClothes || 0) > 0) {
    const alreadyUsed = await db.hasActivePaidBookingForRequester(paymentOrder.requesterId);
    if (alreadyUsed) {
      const err = new Error('First-booking free cloth welcome offer has already been applied to another active booking.');
      err.status = 409;
      throw err;
    }
  }

  if (cfOrder.order_status !== 'PAID') {
    await db.updatePaymentOrderByOrderId(cleanOrderId, { status: 'FAILED' });
    return {
      notPaid: true,
      status: cfOrder.order_status || 'FAILED',
      error: `Payment not completed (Cashfree status: ${cfOrder.order_status || 'FAILED'}).`,
    };
  }
  if (cfOrder.order_currency && String(cfOrder.order_currency).toUpperCase() !== 'INR') {
    const err = new Error('Invalid payment currency.');
    err.status = 400;
    throw err;
  }

  // Security invariant: bind Cashfree order strictly to server PaymentOrder requester/holder/count
  const expectedCustomerId = String(paymentOrder.requesterId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  if (cfOrder.customer_details?.customer_id && cfOrder.customer_details.customer_id !== expectedCustomerId) {
    const err = new Error('Payment order does not belong to your account.');
    err.status = 403;
    throw err;
  }
  const tags = cfOrder.order_tags || {};
  if (tags.requester_id && String(tags.requester_id) !== String(paymentOrder.requesterId)) {
    const err = new Error('Payment order requester mismatch.');
    err.status = 403;
    throw err;
  }
  if (tags.card_holder_id && String(tags.card_holder_id) !== String(paymentOrder.cardHolderId)) {
    const err = new Error('Payment order card holder mismatch.');
    err.status = 400;
    throw err;
  }
  if (tags.cloth_count && Number(tags.cloth_count) !== Number(paymentOrder.clothCount)) {
    const err = new Error('Payment order cloth count mismatch.');
    err.status = 400;
    throw err;
  }

  const paidOrderAmount = Number(cfOrder.order_amount || 0);
  if (paidOrderAmount + 0.01 < Number(paymentOrder.expectedAmount)) {
    const err = new Error('Paid amount does not match booking total.');
    err.status = 400;
    throw err;
  }

  const paidPayment = payments.find((p) => p.payment_status === 'SUCCESS') || payments[0];
  if (payments.length > 0 && paidPayment?.payment_status !== 'SUCCESS') {
    await db.updatePaymentOrderByOrderId(cleanOrderId, { status: 'FAILED' });
    return {
      notPaid: true,
      status: paidPayment?.payment_status || 'FAILED',
      error: 'Cashfree payment transaction was not successful.',
    };
  }

  const check = await validateBookingEligibility(requesterUser, paymentOrder.cardHolderId, paymentOrder.clothCount);
  if (!check.ok) {
    const err = new Error(check.error);
    err.status = check.status;
    throw err;
  }

  const refDiscountPct = Number(paymentOrder.referralDiscountPercent || 0);
  if (refDiscountPct === 50 || refDiscountPct === 25) {
    const consumedDiscount = await db.tryConsumeReferralDiscountCredit(
      paymentOrder.requesterId,
      refDiscountPct
    );
    if (!consumedDiscount) {
      const err = new Error(`Your ${refDiscountPct}% referral discount pass was already used.`);
      err.status = 409;
      throw err;
    }
  }

  const paidFinalAmount = paidOrderAmount || Number(paymentOrder.expectedAmount);
  const splitActive = Boolean(
    env.cashfreeEnableSplit &&
      check.holder.cashfreeVendorId &&
      Number(paymentOrder.cardHolderEarning) <= paidFinalAmount
  );
  let booking;
  try {
    booking = await db.createBooking({
      requesterId: String(paymentOrder.requesterId),
      cardHolderId: String(paymentOrder.cardHolderId),
      hostel: paymentOrder.hostel || requesterUser.hostel,
      clothCount: Number(paymentOrder.clothCount),
      freeClothes: Number(paymentOrder.freeClothes || 0),
      referralDiscountPercent: refDiscountPct,
      discountAmount: Number(paymentOrder.discountAmount || 0),
      baseAmount: Number(paymentOrder.baseAmount),
      customerFee: Number(paymentOrder.customerFee || 0),
      customerGst: Number(paymentOrder.customerGst || 0),
      totalAmount: paidFinalAmount,
      grossCardHolderEarning: Number(paymentOrder.grossCardHolderEarning),
      cardHolderFee: Number(paymentOrder.cardHolderFee || 0),
      cardHolderGst: Number(paymentOrder.cardHolderGst || 0),
      cardHolderEarning: Number(paymentOrder.cardHolderEarning),
      platformFee: Number(paymentOrder.platformFee),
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
      payoutAmount: splitActive ? Number(paymentOrder.cardHolderEarning) : 0,
      payoutReference: splitActive ? 'CASHFREE_EASY_SPLIT' : '',
      payoutPaidAt: splitActive ? new Date().toISOString() : null,
    });
    await db.updatePaymentOrderByOrderId(cleanOrderId, { status: 'PAID' });
    await creditReferralIfFirstBooking({
      requesterUser,
      booking,
      settings: check.settings,
    });
  } catch (createErr) {
    if (createErr?.code === 11000 || createErr?.status === 409) {
      const dup = await db.findBookingByOrderId(cleanOrderId);
      if (dup) {
        if (refDiscountPct === 50 || refDiscountPct === 25) {
          await db.refundReferralDiscountCredit(paymentOrder.requesterId, refDiscountPct);
        }
        return { booking: dup, alreadyExisted: true };
      }
    }
    if (refDiscountPct === 50 || refDiscountPct === 25) {
      await db.refundReferralDiscountCredit(paymentOrder.requesterId, refDiscountPct);
    }
    throw createErr;
  }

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
      requesterName: requesterUser.name,
      cardHolderName: check.holder.name,
    })
  );

  enqueueJob('booking-confirmation-emails', () =>
    sendBookingConfirmationEmails({
      booking,
      requester: requesterUser,
      cardHolder: check.holder,
    })
  );

  return { booking, alreadyExisted: false };
}

router.post('/verify', requireAuth, requirePasswordSet, requireServiceActive, async (req, res) => {
  try {
    const cleanOrderId = String(req.body?.orderId || '').trim();
    if (!cleanOrderId) {
      return res.status(400).json({ error: 'orderId is required.' });
    }

    // Parallel idempotency & server PaymentOrder lookup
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
      return res.status(404).json({ error: 'Unknown payment order. Please initiate a new checkout.' });
    }
    if (String(paymentOrder.requesterId) !== String(req.user._id) && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Order belongs to another user.' });
    }

    // Parallel Cashfree order & payments API calls
    const [cfOrder, payments] = await Promise.all([
      getCashfreeOrder(cleanOrderId),
      getCashfreeOrderPayments(cleanOrderId),
    ]);

    const outcome = await finalizePaidCashfreeOrder({
      cleanOrderId,
      paymentOrder,
      requesterUser: req.user,
      cfOrder,
      payments,
    });
    if (outcome.notPaid) {
      return res.status(402).json({
        paid: false,
        status: outcome.status,
        orderId: cleanOrderId,
        cardHolderId: String(paymentOrder.cardHolderId),
        clothCount: Number(paymentOrder.clothCount),
        amount: Number(paymentOrder.expectedAmount),
        error: outcome.error,
      });
    }

    return res.status(outcome.alreadyExisted ? 200 : 201).json({
      booking: await formatBookingForViewer(outcome.booking, req.user),
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.status ? err.message : 'Failed to verify Cashfree payment.',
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
    const orderId = String(event?.data?.order?.order_id || '').trim();
    const cfPaymentId = event?.data?.payment?.cf_payment_id;
    const paymentStatus = String(event?.data?.payment?.payment_status || '').toUpperCase();
    const eventType = String(event?.type || '').toUpperCase();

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
      } else if (paymentStatus === 'SUCCESS' || eventType.includes('PAYMENT_SUCCESS')) {
        const paymentOrder = await db.findPaymentOrderByOrderId(orderId);
        if (paymentOrder) {
          const requesterUser = await db.findUserById(paymentOrder.requesterId);
          if (requesterUser) {
            const [cfOrder, payments] = await Promise.all([
              getCashfreeOrder(orderId),
              getCashfreeOrderPayments(orderId),
            ]);
            await finalizePaidCashfreeOrder({
              cleanOrderId: orderId,
              paymentOrder,
              requesterUser,
              cfOrder,
              payments,
            }).catch((whErr) => {
              console.error('[CF/WEBHOOK] Finalize order error:', whErr.message);
            });
          }
        }
      }
    }

    return res.json({ received: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Webhook processing error.' });
  }
});

export default router;
