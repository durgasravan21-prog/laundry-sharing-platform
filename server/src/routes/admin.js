import express from 'express';
import { db } from '../db/store.js';
import { requireAdmin, requireAuth, sanitizeUser } from '../middleware/auth.js';
import { isCashfreeConfigured, refundCashfreeOrder } from '../services/cashfree.js';
import { formatBookingForViewer } from '../services/slots.js';

const router = express.Router();

router.use(requireAuth, requireAdmin);

router.get('/pending-users', async (_req, res) => {
  try {
    const users = await db.listUsers({ isVerified: false, isAdmin: false });
    return res.json({
      users: users.map((u) =>
        sanitizeUser(u, { includeIdPhoto: true, includeMobile: true, includeUpi: true })
      ),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load pending users.' });
  }
});

router.get('/users', async (_req, res) => {
  try {
    const users = await db.listUsers();
    return res.json({
      users: users.map((u) =>
        sanitizeUser(u, { includeIdPhoto: true, includeMobile: true, includeUpi: true })
      ),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load users.' });
  }
});

router.patch('/users/:id/verify', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const updated = await db.updateUserById(user._id, { isVerified: true });
    return res.json({
      user: sanitizeUser(updated, { includeIdPhoto: true, includeMobile: true, includeUpi: true }),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to verify user.' });
  }
});

router.patch('/users/:id/ban', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.isAdmin) {
      return res.status(400).json({ error: 'Cannot ban an admin account.' });
    }

    const nextBan = typeof req.body?.isBanned === 'boolean' ? req.body.isBanned : !user.isBanned;
    const updated = await db.updateUserById(user._id, { isBanned: nextBan });
    return res.json({
      user: sanitizeUser(updated, { includeIdPhoto: true, includeMobile: true, includeUpi: true }),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update ban status.' });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.isAdmin) {
      return res.status(400).json({ error: 'Cannot delete an admin account.' });
    }

    await db.deleteUserById(user._id);
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete user.' });
  }
});

router.get('/bookings', async (req, res) => {
  try {
    const bookings = await db.listBookings();
    const formatted = await Promise.all(
      bookings.map((b) => formatBookingForViewer(b, req.user))
    );

    const paid = bookings.filter((b) => b.paymentStatus === 'PAID');
    const totalClothes = paid.reduce((s, b) => s + Number(b.clothCount || 0), 0);
    const pendingPayoutsAmount = paid
      .filter((b) => b.status === 'confirmed' && b.payoutStatus !== 'PAID_OUT')
      .reduce((s, b) => s + Number(b.cardHolderEarning || b.clothCount * 8), 0);
    const paidOutAmount = paid
      .filter((b) => b.payoutStatus === 'PAID_OUT')
      .reduce((s, b) => s + Number(b.cardHolderEarning || b.clothCount * 8), 0);

    return res.json({
      bookings: formatted,
      ledger: {
        totalClothes,
        platformFees: totalClothes * 2,
        holderPayouts: totalClothes * 8,
        pendingPayoutsAmount,
        paidOutAmount,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load admin bookings.' });
  }
});

router.patch('/bookings/:id/payout', async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (booking.paymentStatus !== 'PAID') {
      return res.status(400).json({ error: 'Cannot settle payout for a refunded or unpaid booking.' });
    }
    if (booking.status !== 'confirmed') {
      return res.status(400).json({ error: 'Payout can be settled after requester confirms receipt.' });
    }

    const payoutReference = String(req.body?.payoutReference || '').trim() || `UPI_${Date.now()}`;
    const updated = await db.updateBookingById(booking._id, {
      payoutStatus: 'PAID_OUT',
      payoutReference,
      payoutPaidAt: new Date().toISOString(),
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to mark payout sent.' });
  }
});

router.patch('/bookings/:id/resolve', async (req, res) => {
  try {
    const booking = await db.findBookingById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });

    const resolution = String(req.body?.status || '').trim();
    if (!['confirmed', 'returned', 'cancelled'].includes(resolution)) {
      return res.status(400).json({ error: 'Resolution status must be confirmed, returned, or cancelled.' });
    }

    const patch = { status: resolution };
    if (resolution === 'cancelled' && booking.paymentStatus === 'PAID') {
      if (isCashfreeConfigured() && booking.paymentOrderId) {
        try {
          const cfRefund = await refundCashfreeOrder({
            orderId: booking.paymentOrderId,
            refundAmount: booking.totalAmount,
            refundId: `adm_ref_${String(booking._id).slice(-8)}_${Date.now()}`,
            refundNote: 'Admin dispute resolution refund',
          });
          if (cfRefund?.cf_refund_id) patch.refundId = String(cfRefund.cf_refund_id);
        } catch (refundErr) {
          return res.status(502).json({
            error: `Cashfree refund failed: ${refundErr.message}`,
          });
        }
      }
      patch.paymentStatus = 'REFUNDED';
      patch.payoutStatus = 'REFUNDED';
    }

    const updated = await db.updateBookingById(booking._id, patch);
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to resolve dispute.' });
  }
});

export default router;
