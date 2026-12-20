import express from 'express';
import { getTodayIST, getWeekdayIST, isValidUpiId } from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, sanitizeUser } from '../middleware/auth.js';
import { getCardHolderSlotStats } from '../services/slots.js';

const router = express.Router();

router.get('/me', requireAuth, async (req, res) => {
  try {
    const slotStats = req.user.isCardHolder
      ? await getCardHolderSlotStats(req.user)
      : {
          todayIST: getTodayIST(),
          todayWeekdayIST: getWeekdayIST(),
          selfClothesToday: 0,
          selfClothesLocked: false,
          bookedByOthersToday: 0,
          remainingSlots: 0,
        };

    return res.json({
      user: {
        ...sanitizeUser(req.user, { includeMobile: true, includeUpi: true }),
        ...slotStats,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load profile.' });
  }
});

router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const targetId = String(req.params.id);
    if (String(req.user._id) !== targetId && req.user.isAdmin !== true) {
      return res.status(403).json({ error: 'You can only update your own profile.' });
    }

    const target = await db.findUserById(targetId);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const body = req.body || {};

    // Immutable rule: deposit days are permanently locked once set
    if (body.depositDays !== undefined) {
      if (target.depositDaysLocked) {
        return res.status(400).json({
          error: 'Deposit days are permanently locked once fixed and cannot be edited.',
        });
      }
      return res.status(400).json({
        error: 'Deposit days can only be set during registration.',
      });
    }

    const patch = {};
    const todayIST = getTodayIST();

    if (typeof body.isAvailable === 'boolean') {
      if (!target.isCardHolder) {
        return res.status(400).json({ error: 'Only Card Holders can toggle availability.' });
      }
      patch.isAvailable = body.isAvailable;
    }

    if (body.upiId !== undefined) {
      if (!target.isCardHolder && !target.isAdmin) {
        return res.status(400).json({ error: 'Only Card Holders or Admin can save a payout UPI ID.' });
      }
      const cleanUpi = String(body.upiId || '').trim();
      if (!isValidUpiId(cleanUpi)) {
        return res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@okicici).' });
      }
      patch.upiId = cleanUpi;
      patch.cashfreeVendorId = ''; // reset cached vendor if UPI changes
    }

    if (body.selfClothesToday !== undefined || body.lockSelfClothesToday === true) {
      if (!target.isCardHolder) {
        return res.status(400).json({ error: 'Only Card Holders can set self clothes.' });
      }

      const stats = await getCardHolderSlotStats(target);
      if (stats.selfClothesLocked) {
        return res.status(400).json({
          error: `Today's cloth count is already fixed at ${stats.selfClothesToday} and cannot be edited today.`,
        });
      }

      let nextCount = stats.selfClothesToday;
      if (body.selfClothesToday !== undefined) {
        const parsed = Number(body.selfClothesToday);
        if (!Number.isInteger(parsed) || parsed < 0 || parsed > 9) {
          return res.status(400).json({ error: 'selfClothesToday must be an integer between 0 and 9.' });
        }
        const maxSelf = Math.max(0, 9 - stats.bookedByOthersToday);
        if (parsed > maxSelf) {
          return res.status(400).json({
            error: `Cannot exceed ${maxSelf} own clothes (${stats.bookedByOthersToday} already booked today).`,
          });
        }
        nextCount = parsed;
      }

      patch.selfClothesToday = nextCount;
      patch.selfClothesDate = todayIST;
      if (body.lockSelfClothesToday === true) {
        patch.selfClothesLockedDate = todayIST;
      }
    }

    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No valid updatable fields provided.' });
    }

    const updated = await db.updateUserById(target._id, patch);
    const slotStats = updated.isCardHolder ? await getCardHolderSlotStats(updated) : {};

    return res.json({
      user: {
        ...sanitizeUser(updated, { includeMobile: true, includeUpi: true }),
        ...slotStats,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update user.' });
  }
});

router.get('/card-holders', requireAuth, async (req, res) => {
  try {
    if (!req.user.isVerified && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Account pending admin verification.' });
    }

    // Strict hostel isolation: reject cross-hostel queries
    if (req.query.hostel && String(req.query.hostel) !== req.user.hostel) {
      return res.status(403).json({
        error: `Hostel isolation: you can only view card holders in ${req.user.hostel}.`,
      });
    }

    const todayWeekdayIST = getWeekdayIST();
    const todayIST = getTodayIST();

    const users = await db.listUsers({
      isCardHolder: true,
      isVerified: true,
      isBanned: false,
      isAvailable: true,
      hostel: req.user.hostel,
    });

    const eligible = [];
    for (const holder of users) {
      if (String(holder._id) === String(req.user._id)) continue;
      if (!Array.isArray(holder.depositDays) || !holder.depositDays.includes(todayWeekdayIST)) {
        continue;
      }
      const stats = await getCardHolderSlotStats(holder);
      if (stats.remainingSlots <= 0) continue;

      // Privacy invariant: hide personal identity, room, card number & phone before payment is done
      eligible.push({
        ...sanitizeUser(holder, {
          includeIdentity: false,
          includeMobile: false,
          includeIdPhoto: false,
          includeUpi: false,
        }),
        ...stats,
      });
    }

    return res.json({
      hostel: req.user.hostel,
      todayIST,
      todayWeekdayIST,
      cardHolders: eligible,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch card holders.' });
  }
});

export default router;
