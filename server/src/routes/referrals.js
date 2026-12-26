import express from 'express';
import { env } from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, verifyAuthToken, verifyFirebaseIdToken } from '../middleware/auth.js';
import { cacheGetOrSet } from '../services/cache.js';

const router = express.Router();

export async function creditReferralIfFirstBooking({ requesterUser, booking, settings } = {}) {
  try {
    if (!requesterUser || !booking) return null;
    if (!requesterUser.referredBy || requesterUser.referralQualified) return null;
    const cfg = settings || (await db.getSettings());
    if (cfg.referralProgramActive === false) return null;
    const referrer = await db.findUserById(requesterUser.referredBy, '_id isBanned isAdmin');
    if (!referrer || referrer.isBanned || referrer.isAdmin) return null;
    return await db.recordQualifiedReferral({
      referrerId: String(referrer._id),
      referredUserId: String(requesterUser._id),
      bookingId: String(booking._id),
      round: Number(cfg.referralRound || 1),
    });
  } catch (err) {
    console.error('[REFERRAL] Credit error:', err?.message || err);
    return null;
  }
}

export async function creditReferralIfCardHolderFirstUpload({ cardHolderUser, slotDateIST, settings } = {}) {
  try {
    if (!cardHolderUser || !cardHolderUser.isCardHolder) return null;
    if (!cardHolderUser.referredBy || cardHolderUser.referralQualified) return null;
    const cfg = settings || (await db.getSettings());
    if (cfg.referralProgramActive === false) return null;
    const referrer = await db.findUserById(cardHolderUser.referredBy, '_id isBanned isAdmin');
    if (!referrer || referrer.isBanned || referrer.isAdmin) return null;
    const syntheticRef = `card_holder_upload:${String(slotDateIST || 'today')}:${String(cardHolderUser._id)}`;
    return await db.recordQualifiedReferral({
      referrerId: String(referrer._id),
      referredUserId: String(cardHolderUser._id),
      bookingId: syntheticRef,
      round: Number(cfg.referralRound || 1),
    });
  } catch (err) {
    console.error('[REFERRAL] Card Holder upload credit error:', err?.message || err);
    return null;
  }
}

async function resolveOptionalUser(req) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return null;
    const localClaims = verifyAuthToken(token);
    if (localClaims?.sub) {
      return await db.findUserById(localClaims.sub);
    }
    if (env.firebaseProjectId) {
      const fbClaims = await verifyFirebaseIdToken(token);
      if (fbClaims?.email) {
        return await db.findUserByEmail(fbClaims.email);
      }
    }
    return null;
  } catch {
    return null;
  }
}

router.get('/leaderboard', async (req, res) => {
  try {
    const [settings, viewer] = await Promise.all([db.getSettings(), resolveOptionalUser(req)]);
    const active = settings.referralProgramActive !== false;
    const round = Math.max(1, Number(settings.referralRound || 1));

    const snapshot = await cacheGetOrSet(`referrals:board:r${round}`, 15, () =>
      db.getReferralRoundSnapshot(round)
    );

    const viewerId = viewer ? String(viewer._id) : '';
    const publicLeaderboard = active
      ? snapshot.leaderboard.map((row) => ({
          rank: row.rank,
          name: row.name,
          hostel: row.hostel,
          isCardHolder: Boolean(row.isCardHolder),
          qualifiedCount: row.qualifiedCount,
          pendingCount: row.pendingCount,
          freeLaundryWinsCount: row.freeLaundryWinsCount,
          isYou: Boolean(viewerId && row.userId === viewerId),
        }))
      : [];

    const publicWinners = (snapshot.winners || []).map((w) => ({
      round: Number(w.round || 1),
      rank: Number(w.rank || 1),
      discountPercent: Number(w.discountPercent || (Number(w.rank || 1) === 2 ? 50 : Number(w.rank || 1) === 3 ? 25 : 100)),
      rewardLabel:
        w.rewardLabel ||
        (Number(w.rank || 1) === 2 ? '50% Discount' : Number(w.rank || 1) === 3 ? '25% Discount' : '1 Day FREE Laundry'),
      name: w.userName,
      hostel: w.hostel,
      qualifiedCount: Number(w.qualifiedCount || 0),
      awardedAt: w.awardedAt,
      expiresAt: w.expiresAt || null,
      status: w.status || 'active',
      isYou: Boolean(viewerId && String(w.userId) === viewerId),
    }));

    let me = null;
    if (viewer && !viewer.isBanned) {
      const [ensured, activeRewardCoupons, details] = await Promise.all([
        db.ensureUserReferralCode(viewer),
        db.getActiveRewardCouponsForUser(viewerId),
        db.getUserReferralDetails(viewerId, round),
      ]);
      const refreshedViewer = (await db.findUserById(viewerId)) || ensured;
      const myRow = snapshot.leaderboard.find((r) => r.userId === viewerId);
      me = {
        referralCode: refreshedViewer.referralCode || '',
        referredByName: details.referredByName || '',
        rank: myRow ? myRow.rank : null,
        qualifiedCount: details.qualifiedCount,
        allTimeQualifiedCount: details.allTimeQualifiedCount,
        pendingCount: details.pendingReferrals.length,
        pendingReferrals: details.pendingReferrals,
        qualifiedReferrals: details.qualifiedReferrals,
        freeLaundryDayCredits: Number(refreshedViewer.freeLaundryDayCredits || 0),
        referralDiscount50Credits: Number(refreshedViewer.referralDiscount50Credits || 0),
        referralDiscount25Credits: Number(refreshedViewer.referralDiscount25Credits || 0),
        freeLaundryWinsCount: Number(refreshedViewer.freeLaundryWinsCount || 0),
        activeRewardCoupons,
      };
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      active,
      round,
      roundStartedAt: settings.referralRoundStartedAt || null,
      totalQualifiedThisRound: active ? snapshot.totalQualifiedThisRound : 0,
      leaderboard: publicLeaderboard,
      winners: publicWinners,
      me,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load referral leaderboard.' });
  }
});

router.get('/my-stats', requireAuth, async (req, res) => {
  try {
    const [settings, userWithCode] = await Promise.all([
      db.getSettings(),
      db.ensureUserReferralCode(req.user),
    ]);
    const round = Math.max(1, Number(settings.referralRound || 1));
    const [snapshot, details, activeRewardCoupons] = await Promise.all([
      cacheGetOrSet(`referrals:board:r${round}`, 15, () => db.getReferralRoundSnapshot(round)),
      db.getUserReferralDetails(String(userWithCode._id), round),
      db.getActiveRewardCouponsForUser(String(userWithCode._id)),
    ]);
    const refreshed = (await db.findUserById(String(userWithCode._id))) || userWithCode;
    const myRow = snapshot.leaderboard.find((r) => r.userId === String(userWithCode._id));
    return res.json({
      active: settings.referralProgramActive !== false,
      round,
      referralCode: refreshed.referralCode || '',
      referredByName: details.referredByName || '',
      rank: myRow ? myRow.rank : null,
      qualifiedCount: details.qualifiedCount,
      allTimeQualifiedCount: details.allTimeQualifiedCount,
      pendingCount: details.pendingReferrals.length,
      pendingReferrals: details.pendingReferrals,
      qualifiedReferrals: details.qualifiedReferrals,
      freeLaundryDayCredits: Number(refreshed.freeLaundryDayCredits || 0),
      referralDiscount50Credits: Number(refreshed.referralDiscount50Credits || 0),
      referralDiscount25Credits: Number(refreshed.referralDiscount25Credits || 0),
      freeLaundryWinsCount: Number(refreshed.freeLaundryWinsCount || 0),
      activeRewardCoupons,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load your referral stats.' });
  }
});

export default router;
