import { getTodayIST } from '../config/env.js';
import { db } from '../db/store.js';
import { getHourIST } from './approvalDigest.js';
import { getMailStatus, sendCouponExpiryReminderEmail } from './notify.js';

let remindersInFlight = false;

/**
 * Expires overdue 7-day winner coupons and sends at most ONE daily reminder
 * email per IST day to each winner with an active, unclaimed coupon.
 *
 * When force=false (scheduled runs):
 *  - Only sends between 8:00 AM and 8:00 PM IST.
 *  - Skips coupons awarded earlier on the same IST day (since the award email was just sent).
 *  - Skips coupons already reminded on todayIST.
 * When force=true (Admin manual button):
 *  - Sends immediately to all active, unclaimed winners.
 */
export async function runDailyCouponExpiryReminders({ force = false } = {}) {
  if (remindersInFlight) {
    return { skipped: true, reason: 'Reminder batch already in flight', expiredCount: 0, sentCount: 0, failedCount: 0 };
  }
  remindersInFlight = true;
  try {
    const expiryRes = await db.expireOverdueRewardCoupons();
    const todayIST = getTodayIST();
    const hourIST = getHourIST();

    if (!force && (hourIST < 8 || hourIST > 20)) {
      return {
        skipped: true,
        reason: 'Outside daily reminder window (8:00 AM – 8:00 PM IST)',
        todayIST,
        expiredCount: expiryRes.expiredCount,
        sentCount: 0,
        failedCount: 0,
        sentTo: [],
        failed: [],
      };
    }

    const activeCoupons = await db.getAllActiveRewardCoupons();
    if (activeCoupons.length === 0) {
      return {
        skipped: false,
        todayIST,
        expiredCount: expiryRes.expiredCount,
        eligibleCount: 0,
        sentCount: 0,
        failedCount: 0,
        sentTo: [],
        failed: [],
        mailStatus: getMailStatus(),
      };
    }

    const nowMs = Date.now();
    const eligible = activeCoupons.filter((c) => {
      if (!c.userEmail) return false;
      if (!force && c.lastReminderDateIST === todayIST) return false;
      if (!force && c.awardedAt) {
        const awardedDateIST = getTodayIST(new Date(c.awardedAt));
        if (awardedDateIST === todayIST) return false;
      }
      return true;
    });

    const sentTo = [];
    const failed = [];

    for (const c of eligible) {
      const expiresMs = new Date(c.expiresAt).getTime();
      const hoursLeft = Math.max(1, Math.round((expiresMs - nowMs) / (60 * 60 * 1000)));
      try {
        const mailRes = await sendCouponExpiryReminderEmail({
          email: c.userEmail,
          name: c.userName,
          hostel: c.hostel,
          round: c.round,
          rank: c.rank,
          discountPercent: c.discountPercent,
          rewardLabel: c.rewardLabel,
          expiresAt: c.expiresAt,
          hoursLeft,
        });
        if (mailRes?.sent) {
          await db.markWinnerCouponReminded(c._id, todayIST);
          sentTo.push(c.userEmail);
        } else {
          failed.push({ email: c.userEmail, reason: mailRes?.reason || 'Mail not sent' });
        }
      } catch (err) {
        failed.push({ email: c.userEmail, reason: err?.message || 'Error sending mail' });
      }
    }

    return {
      skipped: false,
      todayIST,
      expiredCount: expiryRes.expiredCount,
      eligibleCount: eligible.length,
      sentCount: sentTo.length,
      failedCount: failed.length,
      sentTo,
      failed,
      mailStatus: getMailStatus(),
    };
  } finally {
    remindersInFlight = false;
  }
}
