import express from 'express';
import bcrypt from 'bcryptjs';
import {
  LPU_HOSTELS,
  VALID_DAYS,
  getSecondWeekdayIST,
  getWeekdayIST,
  isValidUpiId,
  roundMoney,
} from '../config/env.js';
import { db } from '../db/store.js';
import { requireAdmin, requireAuth, sanitizeUser } from '../middleware/auth.js';
import { isCashfreeConfigured, refundCashfreeOrder } from '../services/cashfree.js';
import {
  getMailStatus,
  sendFirstBookingOfferEmail,
  sendOnboardingEmail,
  sendReferralProgramEmail,
  sendReferralWinnerEmail,
  sendTestEmail,
  sendTicketReplyEmail,
  sendVerificationApprovedEmail,
  sendVerificationRejectedEmail,
} from '../services/notify.js';
import {
  approveAllPendingUsersAndNotify,
  runScheduledApprovalDigest,
} from '../services/approvalDigest.js';
import { runDailyCouponExpiryReminders } from '../services/couponReminders.js';
import { cacheInvalidatePrefix, getCacheStats } from '../services/cache.js';
import { enqueueJob, getJobQueueStats } from '../services/jobQueue.js';
import { getTelemetrySummary } from '../services/telemetry.js';
import { formatBookingForViewer, formatBookingsForViewer } from '../services/slots.js';

const router = express.Router();

router.use(requireAuth, requireAdmin);

function buildAdminLedger(bookings) {
  const paid = bookings.filter((b) => b.paymentStatus === 'PAID');
  const totalClothes = paid.reduce((s, b) => s + Number(b.clothCount || 0), 0);
  const platformFees = roundMoney(
    paid.reduce((s, b) => s + Number(b.platformFee !== undefined ? b.platformFee : Number(b.clothCount || 0) * 2), 0)
  );
  const holderPayouts = roundMoney(
    paid.reduce(
      (s, b) => s + Number(b.cardHolderEarning !== undefined ? b.cardHolderEarning : Number(b.clothCount || 0) * 8),
      0
    )
  );
  const pendingPayoutsAmount = roundMoney(
    paid
      .filter((b) => b.status === 'confirmed' && b.payoutStatus !== 'PAID_OUT')
      .reduce(
        (s, b) => s + Number(b.cardHolderEarning !== undefined ? b.cardHolderEarning : Number(b.clothCount || 0) * 8),
        0
      )
  );
  const paidOutAmount = roundMoney(
    paid
      .filter((b) => b.payoutStatus === 'PAID_OUT')
      .reduce(
        (s, b) => s + Number(b.cardHolderEarning !== undefined ? b.cardHolderEarning : Number(b.clothCount || 0) * 8),
        0
      )
  );
  const gatewayFeesCollected = roundMoney(
    paid.reduce(
      (s, b) =>
        s +
        Number(b.customerFee || 0) +
        Number(b.customerGst || 0) +
        Number(b.cardHolderFee || 0) +
        Number(b.cardHolderGst || 0),
      0
    )
  );
  return {
    totalClothes,
    platformFees,
    holderPayouts,
    pendingPayoutsAmount,
    paidOutAmount,
    gatewayFeesCollected,
  };
}

router.get('/dashboard', async (req, res) => {
  try {
    const [rawUsers, rawBookings, settings, tickets, feedbacks] = await Promise.all([
      db.listUsers({}, '-idCardPhoto -passwordHash'),
      db.listBookings({}, '-depositPhoto -returnPhoto'),
      db.getSettings(),
      db.listTickets(),
      db.listFeedbacks(),
    ]);

    const usersBase = rawUsers.map((u) =>
      sanitizeUser(u, { includeIdPhoto: false, includeMobile: true, includeSensitiveProfile: true, includeUpi: true })
    );
    const round = Math.max(1, Number(settings.referralRound || 1));
    const referralsSnapshot = await db.getReferralRoundSnapshot(round);
    const userByIdMap = new Map(rawUsers.map((u) => [String(u._id), u]));
    const referredChildrenMap = new Map();
    for (const u of rawUsers) {
      if (u.referredBy) {
        const pid = String(u.referredBy);
        if (!referredChildrenMap.has(pid)) referredChildrenMap.set(pid, []);
        referredChildrenMap.get(pid).push({
          userId: String(u._id),
          name: u.name,
          hostel: u.hostel || '',
          registrationNumber: u.registrationNumber || '',
          qualified: Boolean(u.referralQualified),
        });
      }
    }
    const users = usersBase.map((u) => {
      const raw = userByIdMap.get(String(u._id));
      const parent = raw?.referredBy ? userByIdMap.get(String(raw.referredBy)) : null;
      return {
        ...u,
        referredByName: parent ? parent.name : '',
        referredStudents: referredChildrenMap.get(String(u._id)) || [],
      };
    });
    const regByUserId = new Map(
      users.map((u) => [String(u._id), u.registrationNumber || ''])
    );
    const enrichedTickets = tickets.map((t) => ({
      ...t,
      registrationNumber: t.registrationNumber || regByUserId.get(String(t.userId)) || '',
    }));
    const enrichedFeedbacks = feedbacks.map((fb) => ({
      ...fb,
      registrationNumber: fb.registrationNumber || regByUserId.get(String(fb.userId)) || '',
    }));
    const bookings = await formatBookingsForViewer(rawBookings, req.user);
    const ledger = buildAdminLedger(rawBookings);
    const feedbackTotal = enrichedFeedbacks.length;
    const averageRating =
      feedbackTotal > 0
        ? Math.round((enrichedFeedbacks.reduce((sum, f) => sum + Number(f.rating || 0), 0) / feedbackTotal) * 10) / 10
        : 0;

    return res.json({
      users,
      bookings,
      ledger,
      settings,
      tickets: enrichedTickets,
      feedbacks: enrichedFeedbacks,
      feedbackMeta: { total: feedbackTotal, averageRating },
      mailStatus: getMailStatus(),
      referrals: {
        active: settings.referralProgramActive !== false,
        round,
        roundStartedAt: settings.referralRoundStartedAt || null,
        totalQualifiedThisRound: referralsSnapshot.totalQualifiedThisRound,
        leaderboard: referralsSnapshot.leaderboard,
        allTimeReferrers: referralsSnapshot.allTimeReferrers || [],
        winners: referralsSnapshot.winners,
        creditHolders: referralsSnapshot.creditHolders,
      },
      perfMeta: {
        cache: getCacheStats(),
        queue: getJobQueueStats(),
        telemetry: getTelemetrySummary(),
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load admin dashboard.' });
  }
});

router.get('/settings', async (_req, res) => {
  try {
    const settings = await db.getSettings();
    return res.json({ settings });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load settings.' });
  }
});

router.patch('/settings', async (req, res) => {
  try {
    const body = req.body || {};
    const patch = {};
    if (typeof body.serviceActive === 'boolean') {
      patch.serviceActive = body.serviceActive;
    }
    if (typeof body.referralProgramActive === 'boolean') {
      patch.referralProgramActive = body.referralProgramActive;
    }
    if (typeof body.serviceMessage === 'string' && body.serviceMessage.trim()) {
      patch.serviceMessage = body.serviceMessage.trim();
    }
    if (body.customerGatewayFeePercent !== undefined) {
      const val = Number(body.customerGatewayFeePercent);
      if (Number.isNaN(val) || val < 0 || val > 15) {
        return res.status(400).json({ error: 'Customer gateway fee % must be between 0 and 15.' });
      }
      patch.customerGatewayFeePercent = roundMoney(val);
    }
    if (body.cardHolderFeePercent !== undefined) {
      const val = Number(body.cardHolderFeePercent);
      if (Number.isNaN(val) || val < 0 || val > 15) {
        return res.status(400).json({ error: 'Card holder fee % must be between 0 and 15.' });
      }
      patch.cardHolderFeePercent = roundMoney(val);
    }
    if (body.gstPercent !== undefined) {
      const val = Number(body.gstPercent);
      if (Number.isNaN(val) || val < 0 || val > 28) {
        return res.status(400).json({ error: 'GST % must be between 0 and 28.' });
      }
      patch.gstPercent = roundMoney(val);
    }
    if (typeof body.firstBookingOfferActive === 'boolean') {
      patch.firstBookingOfferActive = body.firstBookingOfferActive;
    }
    if (body.firstBookingOfferLimit !== undefined) {
      const val = Math.floor(Number(body.firstBookingOfferLimit));
      if (!Number.isFinite(val) || val < 0 || val > 100000) {
        return res.status(400).json({ error: 'First-booking member limit must be 0 (unlimited) or a positive whole number.' });
      }
      patch.firstBookingOfferLimit = val;
    }
    const settings = await db.updateSettings(patch);
    const firstBookingOffer = await db.getFirstBookingOfferStatus(settings);
    return res.json({ settings, firstBookingOffer });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update service settings.' });
  }
});

router.post('/hostels', async (req, res) => {
  try {
    const name = String(req.body?.hostel || '').trim();
    if (!name || name.length < 2 || name.length > 40) {
      return res.status(400).json({ error: 'Hostel name must be between 2 and 40 characters.' });
    }
    const settings = await db.getSettings();
    const current = Array.isArray(settings.hostels) && settings.hostels.length ? settings.hostels : [...LPU_HOSTELS];
    if (current.some((h) => h.toLowerCase() === name.toLowerCase())) {
      return res.status(409).json({ error: `Hostel "${name}" already exists.` });
    }
    const updated = await db.updateSettings({ hostels: [...current, name] });
    return res.status(201).json({ hostels: updated.hostels, settings: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to add hostel.' });
  }
});

router.delete('/hostels/:name', async (req, res) => {
  try {
    const name = decodeURIComponent(String(req.params.name || '')).trim();
    const settings = await db.getSettings();
    const current = Array.isArray(settings.hostels) && settings.hostels.length ? settings.hostels : [...LPU_HOSTELS];
    const next = current.filter((h) => h !== name);
    if (next.length === 0) {
      return res.status(400).json({ error: 'At least one hostel must remain configured.' });
    }
    const updated = await db.updateSettings({ hostels: next });
    return res.json({ hostels: updated.hostels, settings: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to remove hostel.' });
  }
});

router.get('/pending-users', async (_req, res) => {
  try {
    const allStudents = await db.listUsers(
      {
        isAdmin: false,
        $or: [
          { verificationStatus: 'pending_review' },
          { isVerified: false, verificationStatus: { $ne: 'rejected' } },
        ],
      },
      '-passwordHash'
    );
    const pending = allStudents.filter(
      (u) => u.verificationStatus === 'pending_review' || (!u.isVerified && u.verificationStatus !== 'rejected')
    );
    return res.json({
      users: pending.map((u) =>
        sanitizeUser(u, { includeIdPhoto: true, includeMobile: true, includeSensitiveProfile: true, includeUpi: true })
      ),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load pending users.' });
  }
});

router.get('/users', async (req, res) => {
  try {
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    if (hasPagination) {
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
      const result = await db.listUsersPaginated({}, { page, limit, projection: '-idCardPhoto -passwordHash' });
      return res.json({
        users: result.items.map((u) =>
          sanitizeUser(u, { includeIdPhoto: false, includeMobile: true, includeSensitiveProfile: true, includeUpi: true })
        ),
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.total,
          totalPages: result.totalPages,
          hasMore: result.hasMore,
        },
      });
    }
    const users = await db.listUsers({}, '-idCardPhoto -passwordHash');
    return res.json({
      users: users.map((u) =>
        sanitizeUser(u, { includeIdPhoto: false, includeMobile: true, includeSensitiveProfile: true, includeUpi: true })
      ),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load users.' });
  }
});

router.get('/users/:id/photo', async (req, res) => {
  try {
    const user = await db.findUserWithPhotoById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ idCardPhoto: user.idCardPhoto || '' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load student selfie.' });
  }
});

router.patch('/users/:id/verify', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    // Lifetime approval saved permanently in DB until rejected/revoked/removed by admin
    const updated = await db.updateUserById(user._id, {
      isVerified: true,
      verificationStatus: 'approved',
      rejectionReason: '',
    });
    if (!updated.isAdmin && user.verificationStatus !== 'approved') {
      enqueueJob('verify-approved-email', () => sendVerificationApprovedEmail({ email: updated.email, name: updated.name }))
        .catch((err) => {
          console.error('[MAIL] Verify email error:', err?.message || err);
        });
    }
    return res.json({
      user: sanitizeUser(updated, { includeIdPhoto: false, includeMobile: true, includeSensitiveProfile: true, includeUpi: true }),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to verify user.' });
  }
});

router.patch('/users/:id/reject', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.isAdmin) {
      return res.status(400).json({ error: 'Cannot reject an admin account.' });
    }

    const reason =
      String(req.body?.reason || '').trim().slice(0, 300) ||
      'Verification selfie was unclear or invalid. Please retake a clear live front-camera selfie and resubmit.';

    const updated = await db.updateUserById(user._id, {
      isVerified: false,
      verificationStatus: 'rejected',
      isAvailable: false,
      rejectionReason: reason,
    });

    enqueueJob('verify-rejected-email', () => sendVerificationRejectedEmail({ email: updated.email, name: updated.name, reason }))
      .catch((err) => {
        console.error('[MAIL] Reject email error:', err?.message || err);
      });

    return res.json({
      user: sanitizeUser(updated, { includeIdPhoto: false, includeMobile: true, includeSensitiveProfile: true, includeUpi: true }),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to reject user.' });
  }
});

router.patch('/users/:id/revoke', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.isAdmin) {
      return res.status(400).json({ error: 'Cannot revoke admin verification.' });
    }

    const reason =
      String(req.body?.reason || '').trim().slice(0, 300) ||
      'Verification was revoked by Admin. Please submit a clear live front-camera selfie.';
    const updated = await db.updateUserById(user._id, {
      isVerified: false,
      verificationStatus: 'rejected',
      isAvailable: false,
      rejectionReason: reason,
    });
    return res.json({
      user: sanitizeUser(updated, { includeIdPhoto: true, includeMobile: true, includeSensitiveProfile: true, includeUpi: true }),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to revoke approval.' });
  }
});

router.patch('/users/:id/role', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.isAdmin) {
      return res.status(400).json({ error: 'Cannot change role of an admin account.' });
    }

    const body = req.body || {};
    const wantCardHolder = Boolean(body.isCardHolder);

    if (!wantCardHolder) {
      const updated = await db.updateUserById(user._id, {
        isCardHolder: false,
        isAvailable: false,
      });
      return res.json({
        user: sanitizeUser(updated, { includeIdPhoto: true, includeMobile: true, includeSensitiveProfile: true, includeUpi: true }),
      });
    }

    const cleanCard = String(
      body.laundryCardNumber !== undefined ? body.laundryCardNumber : user.laundryCardNumber || ''
    ).trim();
    if (!cleanCard) {
      return res.status(400).json({ error: 'Laundry card number is required for Card Holders.' });
    }

    const rawUpi = body.upiId !== undefined ? String(body.upiId || '').trim() : String(user.upiId || '').trim();
    if (!isValidUpiId(rawUpi)) {
      return res.status(400).json({
        error: 'A valid UPI ID (e.g. name@okicici) is required for Card Holder payouts.',
      });
    }

    let nextDays = Array.isArray(user.depositDays) && user.depositDays.length === 2 ? user.depositDays : [];
    if (Array.isArray(body.depositDays) && body.depositDays.length > 0) {
      const uniqueDays = Array.from(new Set(body.depositDays)).filter((d) => VALID_DAYS.includes(d));
      if (uniqueDays.length !== 2) {
        return res.status(400).json({ error: 'Card Holders must have exactly 2 distinct deposit days.' });
      }
      nextDays = uniqueDays;
    } else if (nextDays.length !== 2) {
      nextDays = [getWeekdayIST(), getSecondWeekdayIST(3)];
    }

    const patch = {
      isCardHolder: true,
      isAvailable: typeof body.isAvailable === 'boolean' ? body.isAvailable : false,
      laundryCardNumber: cleanCard,
      upiId: rawUpi,
      depositDays: nextDays,
      depositDaysLocked: true,
      selfClothesDate: '',
      selfClothesToday: 0,
    };
    if (rawUpi !== (user.upiId || '')) {
      patch.cashfreeVendorId = '';
    }

    const updated = await db.updateUserById(user._id, patch);
    return res.json({
      user: sanitizeUser(updated, { includeIdPhoto: true, includeMobile: true, includeSensitiveProfile: true, includeUpi: true }),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to switch user role.' });
  }
});

router.patch('/users/:id/reset-details', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const settings = await db.getSettings();
    const validHostels =
      Array.isArray(settings.hostels) && settings.hostels.length ? settings.hostels : LPU_HOSTELS;

    const {
      hostel,
      roomNumber,
      laundryCardNumber,
      depositDays,
      unlockDepositDays,
      requireAnnualUpdate,
      clearIdPhoto,
    } = req.body || {};

    const patch = {};
    if (hostel !== undefined && hostel !== '') {
      if (!validHostels.includes(hostel)) {
        return res.status(400).json({ error: 'Select a valid hostel from configured list.' });
      }
      patch.hostel = hostel;
    }
    if (roomNumber !== undefined && String(roomNumber).trim()) {
      patch.roomNumber = String(roomNumber).trim();
    }
    if (user.isCardHolder && laundryCardNumber !== undefined && String(laundryCardNumber).trim()) {
      patch.laundryCardNumber = String(laundryCardNumber).trim();
    }
    if (user.isCardHolder && unlockDepositDays === true) {
      patch.depositDaysLocked = false;
    }
    if (user.isCardHolder && Array.isArray(depositDays) && depositDays.length > 0) {
      const uniqueDays = Array.from(new Set(depositDays)).filter((d) => VALID_DAYS.includes(d));
      if (uniqueDays.length !== 2) {
        return res.status(400).json({ error: 'Deposit days must be exactly 2 distinct weekdays.' });
      }
      patch.depositDays = uniqueDays;
      patch.depositDaysLocked = unlockDepositDays === true ? false : true;
    }
    if (typeof requireAnnualUpdate === 'boolean') {
      patch.needsAnnualUpdate = requireAnnualUpdate;
    }
    if (clearIdPhoto === true) {
      patch.idCardPhoto = '';
    }

    const updated = await db.updateUserById(user._id, patch);
    return res.json({
      user: sanitizeUser(updated, { includeIdPhoto: true, includeMobile: true, includeSensitiveProfile: true, includeUpi: true }),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to reset user academic details.' });
  }
});

router.post('/annual-reset', async (req, res) => {
  try {
    const { unlockDepositDays = true, requireAnnualUpdate = true } = req.body || {};
    const patch = {};
    if (unlockDepositDays) patch.depositDaysLocked = false;
    if (requireAnnualUpdate) patch.needsAnnualUpdate = true;

    // Preserves lifetime isVerified approvals for all students
    const updatedCount = await db.bulkUpdateNonAdminUsers(patch);
    return res.json({ updatedCount, patch });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to run annual academic reset.' });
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
      user: sanitizeUser(updated, { includeIdPhoto: true, includeMobile: true, includeSensitiveProfile: true, includeUpi: true }),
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
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const lite = req.query.lite === '1' || req.query.lite === 'true';
    const projection = lite ? '-depositPhoto -returnPhoto' : '';

    // Always compute accurate ledger totals without pulling heavy photo payloads
    const allForLedger = await db.listBookings({}, '-depositPhoto -returnPhoto');
    const paid = allForLedger.filter((b) => b.paymentStatus === 'PAID');
    const totalClothes = paid.reduce((s, b) => s + Number(b.clothCount || 0), 0);
    const platformFees = roundMoney(
      paid.reduce((s, b) => s + Number(b.platformFee !== undefined ? b.platformFee : Number(b.clothCount || 0) * 2), 0)
    );
    const holderPayouts = roundMoney(
      paid.reduce(
        (s, b) => s + Number(b.cardHolderEarning !== undefined ? b.cardHolderEarning : Number(b.clothCount || 0) * 8),
        0
      )
    );
    const pendingPayoutsAmount = roundMoney(
      paid
        .filter((b) => b.status === 'confirmed' && b.payoutStatus !== 'PAID_OUT')
        .reduce(
          (s, b) => s + Number(b.cardHolderEarning !== undefined ? b.cardHolderEarning : Number(b.clothCount || 0) * 8),
          0
        )
    );
    const paidOutAmount = roundMoney(
      paid
        .filter((b) => b.payoutStatus === 'PAID_OUT')
        .reduce(
          (s, b) => s + Number(b.cardHolderEarning !== undefined ? b.cardHolderEarning : Number(b.clothCount || 0) * 8),
          0
        )
    );
    const gatewayFeesCollected = roundMoney(
      paid.reduce(
        (s, b) =>
          s +
          Number(b.customerFee || 0) +
          Number(b.customerGst || 0) +
          Number(b.cardHolderFee || 0) +
          Number(b.cardHolderGst || 0),
        0
      )
    );

    let sliceBookings = lite ? allForLedger : await db.listBookings({}, projection);
    let pagination = null;
    if (hasPagination) {
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
      const pg = await db.listBookingsPaginated({}, { page, limit, projection });
      sliceBookings = pg.items;
      pagination = {
        page: pg.page,
        limit: pg.limit,
        total: pg.total,
        totalPages: pg.totalPages,
        hasMore: pg.hasMore,
      };
    }

    const formatted = await formatBookingsForViewer(sliceBookings, req.user);
    return res.json({
      bookings: formatted,
      ...(pagination ? { pagination } : {}),
      ledger: {
        totalClothes,
        platformFees,
        holderPayouts,
        pendingPayoutsAmount,
        paidOutAmount,
        gatewayFeesCollected,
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
    const exactPayoutAmount = roundMoney(
      booking.cardHolderEarning !== undefined ? booking.cardHolderEarning : Number(booking.clothCount || 0) * 8
    );
    const updated = await db.updateBookingById(booking._id, {
      payoutStatus: 'PAID_OUT',
      payoutAmount: exactPayoutAmount,
      payoutReference,
      payoutPaidAt: new Date().toISOString(),
    });
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to mark payout sent.' });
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
      if (!booking.isFreeDayReward && Number(booking.totalAmount || 0) > 0 && isCashfreeConfigured() && booking.paymentOrderId) {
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
    if (resolution === 'cancelled') {
      if (booking.isFreeDayReward) {
        await db.refundFreeLaundryDayCredit(booking.requesterId, booking.rewardCouponId || '');
      } else if (Number(booking.referralDiscountPercent || 0) === 50 || Number(booking.referralDiscountPercent || 0) === 25) {
        await db.refundReferralDiscountCredit(booking.requesterId, booking.referralDiscountPercent, booking.rewardCouponId || '');
      }
      if (booking.couponCode) {
        await db.refundDiscountCoupon(booking.couponCode, booking.requesterId);
      }
      await db.cancelQualifiedReferralByBookingId(booking._id);
    }
    return res.json({ booking: await formatBookingForViewer(updated, req.user) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to resolve dispute.' });
  }
});

router.patch('/users/:id/reset-password', async (req, res) => {
  try {
    const user = await db.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.updateUserById(user._id, { passwordHash });
    return res.json({ reset: true });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to reset user password.' });
  }
});

router.get('/tickets', async (req, res) => {
  try {
    const tickets = await db.listTickets();
    const openCount = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    if (hasPagination) {
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
      const total = tickets.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const start = (page - 1) * limit;
      return res.json({
        tickets: tickets.slice(start, start + limit),
        openCount,
        pagination: { page, limit, total, totalPages, hasMore: page < totalPages },
      });
    }
    return res.json({ tickets, openCount });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load tickets.' });
  }
});

router.patch('/tickets/:id/resolve', async (req, res) => {
  try {
    const ticket = await db.findTicketById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });
    const nextStatus = String(req.body?.status || 'resolved').trim();
    if (!['open', 'in_progress', 'resolved', 'closed'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid ticket status.' });
    }
    const adminReply = String(req.body?.adminReply || '').trim();
    const patch = {
      status: nextStatus,
      adminReply,
      resolvedBy: req.user.email,
    };
    if (nextStatus === 'resolved' || nextStatus === 'closed') {
      patch.resolvedAt = new Date().toISOString();
    }
    const updated = await db.updateTicketById(ticket._id, patch);
    if (adminReply && updated?.userEmail) {
      enqueueJob('ticket-reply-email', () =>
        sendTicketReplyEmail({
          email: updated.userEmail,
          name: updated.userName,
          subject: updated.subject,
          category: updated.category,
          adminReply,
          status: nextStatus,
        })
      ).catch(() => {});
    }
    return res.json({ ticket: updated });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update ticket.' });
  }
});

router.get('/feedbacks', async (req, res) => {
  try {
    const feedbacks = await db.listFeedbacks();
    const total = feedbacks.length;
    const averageRating =
      total > 0
        ? Math.round((feedbacks.reduce((sum, f) => sum + Number(f.rating || 0), 0) / total) * 10) / 10
        : 0;
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    if (hasPagination) {
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const start = (page - 1) * limit;
      return res.json({
        feedbacks: feedbacks.slice(start, start + limit),
        total,
        averageRating,
        pagination: { page, limit, total, totalPages, hasMore: page < totalPages },
      });
    }
    return res.json({ feedbacks, total, averageRating });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load student feedbacks.' });
  }
});

router.post('/mail-test', async (req, res) => {
  try {
    const targetEmail = String(req.body?.to || '').trim();
    const result = await sendTestEmail({
      to: targetEmail || undefined,
      requestedBy: req.user?.email || 'Admin',
    });
    return res.json({
      ...result,
      mailStatus: getMailStatus(),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Mail test failed.' });
  }
});

router.post('/mail-onboarding-all', async (_req, res) => {
  try {
    const allStudents = await db.listUsers({ isAdmin: false }, 'email name hostel isCardHolder depositDays');
    const seen = new Set();
    const students = [];
    let skippedCount = 0;
    for (const u of allStudents) {
      const email = String(u.email || '').trim().toLowerCase();
      if (!email || /@(test|example|invalid)\./i.test(email) || seen.has(email)) {
        skippedCount += 1;
        continue;
      }
      seen.add(email);
      students.push(u);
    }

    let sentCount = 0;
    let failedCount = 0;
    let sampleReason = '';
    const sentTo = [];
    const failed = [];

    for (let i = 0; i < students.length; i += 1) {
      const u = students[i];
      const o = await sendOnboardingEmail({
        email: u.email,
        name: u.name,
        hostel: u.hostel,
        isCardHolder: u.isCardHolder,
        depositDays: u.depositDays,
      });
      if (o?.sent) {
        sentCount += 1;
        sentTo.push(u.email);
      } else {
        failedCount += 1;
        const reason = o?.reason || 'Unknown delivery error';
        failed.push({ email: u.email, reason });
        if (!sampleReason) sampleReason = reason;
      }
      if (i < students.length - 1) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }

    return res.json({
      total: students.length,
      skippedCount,
      sentCount,
      failedCount,
      sentTo,
      failed,
      sampleReason,
      mailStatus: getMailStatus(),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to send onboarding emails.' });
  }
});

router.post('/mail-offer-all', async (req, res) => {
  try {
    const onlyEligible = req.body?.onlyEligible !== false;
    const [allStudents, paidBookings] = await Promise.all([
      db.listUsers({ isAdmin: false }, 'email name hostel isCardHolder isBanned'),
      onlyEligible
        ? db.listBookings({ status: { $ne: 'cancelled' }, paymentStatus: 'PAID' }, 'requesterId')
        : Promise.resolve([]),
    ]);

    const bookedUserIds = new Set(paidBookings.map((b) => String(b.requesterId || '')));
    const seen = new Set();
    const students = [];
    let skippedCount = 0;
    let skippedAlreadyBooked = 0;

    for (const u of allStudents) {
      if (u.isBanned) {
        skippedCount += 1;
        continue;
      }
      const email = String(u.email || '').trim().toLowerCase();
      if (!email || /@(test|example|invalid)\./i.test(email) || seen.has(email)) {
        skippedCount += 1;
        continue;
      }
      if (onlyEligible && bookedUserIds.has(String(u._id))) {
        skippedAlreadyBooked += 1;
        continue;
      }
      seen.add(email);
      students.push(u);
    }

    let sentCount = 0;
    let failedCount = 0;
    let sampleReason = '';
    const sentTo = [];
    const failed = [];

    for (let i = 0; i < students.length; i += 1) {
      const u = students[i];
      const o = await sendFirstBookingOfferEmail({
        email: u.email,
        name: u.name,
        hostel: u.hostel,
        isCardHolder: u.isCardHolder,
      });
      if (o?.sent) {
        sentCount += 1;
        sentTo.push(u.email);
      } else {
        failedCount += 1;
        const reason = o?.reason || 'Unknown delivery error';
        failed.push({ email: u.email, reason });
        if (!sampleReason) sampleReason = reason;
      }
      if (i < students.length - 1) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }

    return res.json({
      total: students.length,
      onlyEligible,
      skippedCount,
      skippedAlreadyBooked,
      sentCount,
      failedCount,
      sentTo,
      failed,
      sampleReason,
      mailStatus: getMailStatus(),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to send free offer emails.' });
  }
});

router.post('/mail-referrals-all', async (_req, res) => {
  try {
    const [settings, allStudents] = await Promise.all([
      db.getSettings(),
      db.listUsers({ isAdmin: false }, '_id email name hostel isCardHolder isBanned referralCode'),
    ]);
    const round = Math.max(1, Number(settings.referralRound || 1));
    const seen = new Set();
    const students = [];
    let skippedCount = 0;

    for (const u of allStudents) {
      if (u.isBanned) {
        skippedCount += 1;
        continue;
      }
      const email = String(u.email || '').trim().toLowerCase();
      if (!email || /@(test|example|invalid)\./i.test(email) || seen.has(email)) {
        skippedCount += 1;
        continue;
      }
      seen.add(email);
      const ensured = u.referralCode ? u : await db.ensureUserReferralCode(u);
      students.push(ensured || u);
    }

    let sentCount = 0;
    let failedCount = 0;
    let sampleReason = '';
    const sentTo = [];
    const failed = [];

    for (let i = 0; i < students.length; i += 1) {
      const u = students[i];
      const o = await sendReferralProgramEmail({
        email: u.email,
        name: u.name,
        hostel: u.hostel,
        isCardHolder: u.isCardHolder,
        referralCode: u.referralCode || '',
        round,
      });
      if (o?.sent) {
        sentCount += 1;
        sentTo.push(u.email);
      } else {
        failedCount += 1;
        const reason = o?.reason || 'Unknown delivery error';
        failed.push({ email: u.email, reason });
        if (!sampleReason) sampleReason = reason;
      }
      if (i < students.length - 1) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }

    return res.json({
      total: students.length,
      round,
      skippedCount,
      sentCount,
      failedCount,
      sentTo,
      failed,
      sampleReason,
      mailStatus: getMailStatus(),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to send referral announcement emails.' });
  }
});

router.post('/approve-all-pending', async (_req, res) => {
  try {
    const result = await approveAllPendingUsersAndNotify();
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to approve waiting students.' });
  }
});

router.post('/approval-report/send', async (req, res) => {
  try {
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const host = req.get('host');
    const baseUrl =
      host && !host.includes('localhost') && !host.includes('127.0.0.1')
        ? `${proto}://${host}`
        : undefined;
    const result = await runScheduledApprovalDigest({
      force: true,
      slotLabelOverride: String(req.body?.slotLabel || '').trim() || undefined,
      baseUrl,
    });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to send approval report.' });
  }
});

router.get('/referrals', async (_req, res) => {
  try {
    const settings = await db.getSettings();
    const round = Math.max(1, Number(settings.referralRound || 1));
    const snapshot = await db.getReferralRoundSnapshot(round);
    return res.json({
      active: settings.referralProgramActive !== false,
      round,
      roundStartedAt: settings.referralRoundStartedAt || null,
      totalQualifiedThisRound: snapshot.totalQualifiedThisRound,
      leaderboard: snapshot.leaderboard,
      allTimeReferrers: snapshot.allTimeReferrers || [],
      winners: snapshot.winners,
      activeCoupons: snapshot.activeCoupons || [],
      creditHolders: snapshot.creditHolders,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load referral leaderboard.' });
  }
});

router.post('/referrals/send-coupon-reminders', async (req, res) => {
  try {
    const force = req.body?.force !== false;
    const result = await runDailyCouponExpiryReminders({ force });
    return res.json({
      ok: true,
      ...result,
      summary: result.skipped
        ? `Skipped: ${result.reason}`
        : `Sent ${result.sentCount} reminder(s), ${result.failedCount} failed, ${result.expiredCount} expired coupon(s) cleared.`,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to send coupon expiry reminders.' });
  }
});

router.post('/referrals/award-winner', async (req, res) => {
  try {
    const settings = await db.getSettings();
    const round = Math.max(1, Number(settings.referralRound || 1));
    const snapshot = await db.getReferralRoundSnapshot(round);
    const requestedUserId = String(req.body?.userId || '').trim();
    const requestedRank = Number(req.body?.rank || 0);
    const advanceRound = req.body?.advanceRound !== false;

    const grantsToProcess = [];

    if (requestedUserId) {
      let targetEntry = snapshot.leaderboard.find((r) => r.userId === requestedUserId) || null;
      if (!targetEntry) {
        const u = await db.findUserById(requestedUserId);
        if (!u || u.isAdmin || u.isBanned) {
          return res.status(404).json({ error: 'Selected student is not eligible for referral reward.' });
        }
        targetEntry = {
          userId: String(u._id),
          rank: 1,
          name: u.name,
          email: u.email,
          hostel: u.hostel,
          qualifiedCount: 0,
        };
      }
      const assignRank = [1, 2, 3].includes(requestedRank)
        ? requestedRank
        : [1, 2, 3].includes(Number(targetEntry.rank))
        ? Number(targetEntry.rank)
        : 1;
      grantsToProcess.push({ entry: targetEntry, rank: assignRank });
    } else {
      const qualifiedTop3 = snapshot.leaderboard.filter((r) => Number(r.qualifiedCount || 0) > 0).slice(0, 3);
      if (qualifiedTop3.length === 0) {
        return res.status(400).json({
          error: 'No student has qualified referrals (completed 1st bookings) in the current round yet.',
        });
      }
      qualifiedTop3.forEach((entry, idx) => {
        grantsToProcess.push({ entry, rank: idx + 1 });
      });
    }

    const awardedWinners = [];
    for (const item of grantsToProcess) {
      const updatedWinner = await db.grantReferralPodiumReward({
        userId: item.entry.userId,
        round,
        rank: item.rank,
        qualifiedCount: Number(item.entry.qualifiedCount || 0),
        awardedBy: req.user?.email || 'admin',
      });
      if (!updatedWinner) continue;

      const discountPercent = item.rank === 1 ? 100 : item.rank === 2 ? 50 : 25;
      const rewardLabel =
        item.rank === 1 ? '1 Day FREE Laundry' : item.rank === 2 ? '50% Discount' : '25% Discount';

      awardedWinners.push({
        rank: item.rank,
        discountPercent,
        rewardLabel,
        userId: String(updatedWinner._id),
        name: updatedWinner.name,
        email: updatedWinner.email,
        hostel: updatedWinner.hostel,
        qualifiedCount: Number(item.entry.qualifiedCount || 0),
        expiresAt: updatedWinner._grantedCouponExpiresAt || null,
        freeLaundryDayCredits: Number(updatedWinner.freeLaundryDayCredits || 0),
        referralDiscount50Credits: Number(updatedWinner.referralDiscount50Credits || 0),
        referralDiscount25Credits: Number(updatedWinner.referralDiscount25Credits || 0),
      });

      enqueueJob(`referral-winner-email-r${item.rank}`, () =>
        sendReferralWinnerEmail({
          email: updatedWinner.email,
          name: updatedWinner.name,
          hostel: updatedWinner.hostel,
          round,
          rank: item.rank,
          discountPercent,
          rewardLabel,
          qualifiedCount: Number(item.entry.qualifiedCount || 0),
          expiresAt: updatedWinner._grantedCouponExpiresAt || null,
        })
      ).catch((mailErr) => {
        console.error('[MAIL] Referral winner email error:', mailErr?.message || mailErr);
      });
    }

    if (awardedWinners.length === 0) {
      return res.status(404).json({ error: 'Winner user not found.' });
    }

    let nextRound = round;
    let nextSettings = settings;
    if (advanceRound) {
      nextRound = round + 1;
      nextSettings = await db.updateSettings({
        referralRound: nextRound,
        referralRoundStartedAt: new Date().toISOString(),
      });
    }
    await cacheInvalidatePrefix('referrals:');

    return res.json({
      awarded: true,
      roundAwarded: round,
      nextRound,
      winner: awardedWinners[0],
      winners: awardedWinners,
      settings: nextSettings,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to award weekly referral winner.' });
  }
});

router.post('/referrals/reset-round', async (_req, res) => {
  try {
    const settings = await db.getSettings();
    const round = Math.max(1, Number(settings.referralRound || 1));
    const nextRound = round + 1;
    const nextSettings = await db.updateSettings({
      referralRound: nextRound,
      referralRoundStartedAt: new Date().toISOString(),
    });
    await cacheInvalidatePrefix('referrals:');
    return res.json({
      reset: true,
      previousRound: round,
      nextRound,
      settings: nextSettings,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to start next referral round.' });
  }
});

router.get('/coupons', async (_req, res) => {
  try {
    const [settings, coupons] = await Promise.all([
      db.getSettings(),
      db.listDiscountCoupons(),
    ]);
    const firstBookingOffer = await db.getFirstBookingOfferStatus(settings);
    const nowMs = Date.now();
    const enriched = coupons.map((c) => {
      const maxUses = Math.max(1, Number(c.maxUses || 1));
      const usedCount = Number(c.usedCount || 0);
      const isExpired = Boolean(c.expiresAt && new Date(c.expiresAt).getTime() <= nowMs);
      const limitReached = usedCount >= maxUses;
      return {
        ...c,
        maxUses,
        usedCount,
        remainingUses: Math.max(0, maxUses - usedCount),
        isExpired,
        limitReached,
        effectiveStatus: !c.active
          ? 'paused'
          : isExpired
          ? 'expired'
          : limitReached
          ? 'limit_reached'
          : 'active',
      };
    });
    return res.json({
      firstBookingOffer,
      coupons: enriched,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load discount coupons.' });
  }
});

router.post('/coupons', async (req, res) => {
  try {
    const body = req.body || {};
    const code = String(body.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
      return res.status(400).json({ error: 'Coupon code must be 3–20 letters, numbers, hyphens, or underscores.' });
    }
    const discountType = ['percent', 'flat', 'free_clothes'].includes(body.discountType)
      ? body.discountType
      : 'percent';
    const discountValue = Number(body.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      return res.status(400).json({ error: 'Discount value must be greater than 0.' });
    }
    if (discountType === 'percent' && discountValue > 100) {
      return res.status(400).json({ error: 'Percent discount cannot exceed 100%.' });
    }
    if (discountType === 'flat' && discountValue > 90) {
      return res.status(400).json({ error: 'Flat discount cannot exceed INR 90 (max 9 clothes).' });
    }
    if (discountType === 'free_clothes' && (!Number.isInteger(discountValue) || discountValue > 9)) {
      return res.status(400).json({ error: 'Free clothes must be a whole number from 1 to 9.' });
    }
    const minClothes = Math.max(1, Math.min(9, Math.floor(Number(body.minClothes || 1))));
    const minAmount = Math.max(0, roundMoney(Number(body.minAmount || 0)));
    if (!Number.isFinite(minAmount) || minAmount < 0 || minAmount > 900) {
      return res.status(400).json({ error: 'Minimum order price (minAmount) must be between INR 0 and INR 900.' });
    }
    const maxUses = Math.floor(Number(body.maxUses));
    if (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 100000) {
      return res.status(400).json({ error: 'Members limit (maxUses) must be a whole number >= 1.' });
    }

    let expiresAt = null;
    if (body.expiresInDays !== undefined && body.expiresInDays !== '' && Number(body.expiresInDays) > 0) {
      const days = Math.min(365, Math.max(1, Number(body.expiresInDays)));
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    } else if (body.expiresAt) {
      const parsed = new Date(body.expiresAt);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: 'Invalid expiry date.' });
      }
      expiresAt = parsed;
    }

    const coupon = await db.createDiscountCoupon({
      code,
      label: String(body.label || '').trim().slice(0, 80),
      discountType,
      discountValue: discountType === 'free_clothes' ? Math.floor(discountValue) : roundMoney(discountValue),
      minClothes,
      minAmount,
      maxUses,
      expiresAt,
      active: body.active !== false,
      createdBy: req.user?.email || 'admin',
    });
    return res.status(201).json({ coupon });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: `Coupon code "${String(req.body?.code || '').trim().toUpperCase()}" already exists.` });
    }
    return res.status(500).json({ error: err.message || 'Failed to create coupon.' });
  }
});

router.patch('/coupons/:id', async (req, res) => {
  try {
    const existing = await db.findDiscountCouponById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Coupon not found.' });
    const body = req.body || {};
    const patch = {};
    if (typeof body.active === 'boolean') patch.active = body.active;
    if (typeof body.label === 'string') patch.label = body.label.trim().slice(0, 80);
    if (body.maxUses !== undefined) {
      const maxUses = Math.floor(Number(body.maxUses));
      if (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 100000) {
        return res.status(400).json({ error: 'Members limit must be a whole number >= 1.' });
      }
      patch.maxUses = maxUses;
    }
    if (body.expiresAt !== undefined) {
      if (!body.expiresAt) {
        patch.expiresAt = null;
      } else {
        const parsed = new Date(body.expiresAt);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ error: 'Invalid expiry date.' });
        }
        patch.expiresAt = parsed;
      }
    }
    if (body.minClothes !== undefined) {
      patch.minClothes = Math.max(1, Math.min(9, Math.floor(Number(body.minClothes))));
    }
    if (body.minAmount !== undefined) {
      const minAmt = Math.max(0, roundMoney(Number(body.minAmount || 0)));
      if (!Number.isFinite(minAmt) || minAmt < 0 || minAmt > 900) {
        return res.status(400).json({ error: 'Minimum order price must be between INR 0 and INR 900.' });
      }
      patch.minAmount = minAmt;
    }
    const updated = await db.updateDiscountCouponById(req.params.id, patch);
    return res.json({ coupon: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update coupon.' });
  }
});

router.delete('/coupons/:id', async (req, res) => {
  try {
    const deleted = await db.deleteDiscountCouponById(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Coupon not found.' });
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete coupon.' });
  }
});

router.get('/performance', async (_req, res) => {
  try {
    return res.json({
      uptimeSeconds: Math.round(process.uptime()),
      cache: getCacheStats(),
      queue: getJobQueueStats(),
      telemetry: getTelemetrySummary(),
      memoryMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load performance telemetry.' });
  }
});

export default router;
