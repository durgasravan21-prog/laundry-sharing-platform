import express from 'express';
import { LPU_HOSTELS, VALID_DAYS, getServiceScheduleStatus, getTodayIST, getWeekdayIST, isValidImageDataUrl, isValidUpiId } from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, requirePasswordSet, requireServiceActive, sanitizeUser } from '../middleware/auth.js';
import { cacheGetOrSet } from '../services/cache.js';
import { getCardHolderSlotStats, getCardHolderSlotStatsMap } from '../services/slots.js';
import { creditReferralIfCardHolderFirstUpload } from './referrals.js';

const router = express.Router();

router.get('/me', requireAuth, async (req, res) => {
  try {
    const settings = await db.getSettings();
    const round = Math.max(1, Number(settings.referralRound || 1));
    const [slotStats, feedback, hasBooking, referralDetails, firstOffer, activeRewardCoupons] = await Promise.all([
      req.user.isCardHolder
        ? getCardHolderSlotStats(req.user)
        : Promise.resolve({
            todayIST: getTodayIST(),
            todayWeekdayIST: getWeekdayIST(),
            selfClothesToday: 0,
            selfClothesLocked: false,
            bookedByOthersToday: 0,
            remainingSlots: 0,
          }),
      db.findFeedbackByUserId(String(req.user._id)),
      db.hasActivePaidBookingForRequester(String(req.user._id)),
      req.user.isAdmin
        ? Promise.resolve(null)
        : db.getUserReferralDetails(String(req.user._id), round),
      db.getFirstBookingOfferStatus(settings),
      req.user.isAdmin
        ? Promise.resolve([])
        : db.getActiveRewardCouponsForUser(String(req.user._id)),
    ]);

    let currentUser = req.user.isAdmin
      ? req.user
      : (await db.findUserById(String(req.user._id))) || req.user;
    if (!currentUser.referralCode) {
      currentUser = await db.ensureUserReferralCode(currentUser);
    }
    if (
      currentUser.isCardHolder &&
      currentUser.isAvailable &&
      (!slotStats.isDepositDayToday || !slotStats.uploadedToday)
    ) {
      const resetUser = await db.updateUserById(currentUser._id, { isAvailable: false });
      if (resetUser) {
        currentUser = resetUser;
      } else {
        currentUser = { ...currentUser, isAvailable: false };
      }
    }

    return res.json({
      user: {
        ...sanitizeUser(currentUser, {
          includeMobile: true,
          includeSensitiveProfile: true,
          includeUpi: true,
        }),
        ...slotStats,
        hasSubmittedFeedback: Boolean(feedback),
        isFirstBookingEligible: !hasBooking && firstOffer.available,
        firstBookingOffer: firstOffer,
        activeRewardCoupons,
        referralDetails,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

router.patch('/resubmit-selfie', requireAuth, requirePasswordSet, requireServiceActive, async (req, res) => {
  try {
    if (req.user.isBanned) {
      return res.status(403).json({ error: 'Account suspended.' });
    }
    if (req.user.isVerified && req.user.verificationStatus !== 'rejected') {
      return res.status(400).json({ error: 'Your verification is already active.' });
    }

    const { selfiePhoto, idCardPhoto } = req.body || {};
    const verificationPhoto = selfiePhoto || idCardPhoto;
    if (!verificationPhoto || !isValidImageDataUrl(verificationPhoto)) {
      return res.status(400).json({ error: 'Please capture a clear live selfie photo (PNG/JPG/WEBP).' });
    }

    // Security invariant: once rejected, keep isVerified false until Admin explicitly approves the new selfie
    const updated = await db.updateUserById(req.user._id, {
      idCardPhoto: String(verificationPhoto).trim(),
      verificationStatus: 'pending_review',
      rejectionReason: '',
      selfieSubmittedAt: new Date(),
      isVerified: false,
    });

    const slotStats = updated.isCardHolder ? await getCardHolderSlotStats(updated) : {};
    return res.json({
      user: {
        ...sanitizeUser(updated, {
          includeMobile: true,
          includeSensitiveProfile: true,
          includeUpi: true,
        }),
        ...slotStats,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to resubmit selfie.' });
  }
});

router.patch('/:id/annual-update', requireAuth, requirePasswordSet, requireServiceActive, async (req, res) => {
  try {
    const targetId = String(req.params.id);
    if (String(req.user._id) !== targetId && req.user.isAdmin !== true) {
      return res.status(403).json({ error: 'You can only update your own academic year details.' });
    }

    const target = await db.findUserById(targetId);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    if (!target.needsAnnualUpdate && req.user.isAdmin !== true) {
      return res.status(400).json({
        error: 'Annual profile update has not been unlocked by the admin.',
      });
    }

    const settings = await db.getSettings();
    const validHostels =
      Array.isArray(settings.hostels) && settings.hostels.length ? settings.hostels : LPU_HOSTELS;

    const { hostel, roomNumber, laundryCardNumber, upiId, depositDays, idCardPhoto, selfiePhoto } = req.body || {};
    const verificationPhoto = selfiePhoto || idCardPhoto;
    const patch = { needsAnnualUpdate: false };

    if (hostel !== undefined) {
      if (!validHostels.includes(hostel)) {
        return res.status(400).json({ error: 'Select a valid LPU hostel.' });
      }
      patch.hostel = hostel;
    }

    if (roomNumber !== undefined) {
      const cleanRoom = String(roomNumber || '').trim();
      if (!cleanRoom) return res.status(400).json({ error: 'Room number is required.' });
      patch.roomNumber = cleanRoom;
    }

    if (target.isCardHolder) {
      if (laundryCardNumber !== undefined) {
        const cleanCard = String(laundryCardNumber || '').trim();
        if (!cleanCard) return res.status(400).json({ error: 'Laundry card number is required.' });
        patch.laundryCardNumber = cleanCard;
      }
      if (upiId !== undefined) {
        const cleanUpi = String(upiId || '').trim();
        if (!isValidUpiId(cleanUpi)) {
          return res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@okicici).' });
        }
        patch.upiId = cleanUpi;
        patch.cashfreeVendorId = '';
      }
      if (depositDays !== undefined) {
        if (target.depositDaysLocked) {
          return res.status(400).json({
            error: 'Deposit days are locked. Ask the admin to unlock them for the new year.',
          });
        }
        const uniqueDays = Array.from(new Set(Array.isArray(depositDays) ? depositDays : [])).filter(
          (d) => VALID_DAYS.includes(d)
        );
        if (uniqueDays.length !== 2) {
          return res.status(400).json({ error: 'Pick exactly 2 distinct deposit days.' });
        }
        patch.depositDays = uniqueDays;
        patch.depositDaysLocked = true;
      }
    }

    if (verificationPhoto) {
      if (!isValidImageDataUrl(verificationPhoto)) {
        return res.status(400).json({ error: 'Please capture a valid live selfie photo (PNG/JPG/WEBP).' });
      }
      patch.idCardPhoto = String(verificationPhoto).trim();
    } else if (target.needsAnnualUpdate && !target.idCardPhoto) {
      return res.status(400).json({ error: 'Please capture a live selfie photo.' });
    }

    // Lifetime approval invariant: never alter isVerified here
    const updated = await db.updateUserById(target._id, patch);
    const slotStats = updated.isCardHolder ? await getCardHolderSlotStats(updated) : {};

    return res.json({
      user: {
        ...sanitizeUser(updated, {
          includeMobile: true,
          includeSensitiveProfile: true,
          includeUpi: true,
        }),
        ...slotStats,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save annual update.' });
  }
});

router.patch('/:id', requireAuth, requirePasswordSet, async (req, res) => {
  try {
    const targetId = String(req.params.id);
    if (String(req.user._id) !== targetId && req.user.isAdmin !== true) {
      return res.status(403).json({ error: 'You can only update your own profile.' });
    }

    const target = await db.findUserById(targetId);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (!target.isVerified && !target.isAdmin && req.user.isAdmin !== true) {
      return res.status(403).json({
        error: 'Verification rejected or awaiting admin review. Resubmit your selfie to continue.',
      });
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
        error: 'Deposit days can only be set during registration or admin-unlocked annual update.',
      });
    }

    const patch = {};
    const todayIST = getTodayIST();
    const todayWeekdayIST = getWeekdayIST();
    const isDepositDayToday =
      Array.isArray(target.depositDays) && target.depositDays.includes(todayWeekdayIST);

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

    const effectiveUpi = patch.upiId !== undefined ? patch.upiId : target.upiId;

    let preStats = null;
    if (body.selfClothesToday !== undefined || body.lockSelfClothesToday === true) {
      if (!target.isCardHolder) {
        return res.status(400).json({ error: 'Only Card Holders can set self clothes.' });
      }

      if (!isDepositDayToday) {
        return res.status(400).json({
          error: `Locked today (${todayWeekdayIST} IST). Unlocks on your deposit days: ${(target.depositDays || []).join(', ')}.`,
        });
      }

      preStats = await getCardHolderSlotStats(target);
      if (preStats.selfClothesLocked) {
        return res.status(400).json({
          error: `Today's cloth count is already fixed at ${preStats.selfClothesToday} and cannot be edited today.`,
        });
      }

      let nextCount = preStats.selfClothesToday;
      if (body.selfClothesToday !== undefined) {
        const parsed = Number(body.selfClothesToday);
        if (!Number.isInteger(parsed) || parsed < 0 || parsed > 9) {
          return res.status(400).json({ error: 'selfClothesToday must be an integer between 0 and 9.' });
        }
        const maxSelf = Math.max(0, 9 - preStats.bookedByOthersToday);
        if (parsed > maxSelf) {
          return res.status(400).json({
            error: `Cannot exceed ${maxSelf} own clothes (${preStats.bookedByOthersToday} already booked today).`,
          });
        }
        nextCount = parsed;
      }

      patch.selfClothesToday = nextCount;
      patch.selfClothesDate = todayIST;
      if (body.lockSelfClothesToday === true) {
        patch.selfClothesLockedDate = todayIST;
      }
      if (body.isAvailable !== false && isValidUpiId(effectiveUpi)) {
        patch.isAvailable = true;
      }
    }

    if (typeof body.isAvailable === 'boolean') {
      if (!target.isCardHolder) {
        return res.status(400).json({ error: 'Only Card Holders can toggle availability.' });
      }
      if (body.isAvailable) {
        if (!isValidUpiId(effectiveUpi)) {
          return res.status(400).json({ error: 'Add a valid Payout UPI ID before turning availability ON.' });
        }
        if (!isDepositDayToday) {
          return res.status(400).json({
            error: `Locked today (${todayWeekdayIST} IST). Availability only turns ON on your deposit days (${(target.depositDays || []).join(', ')}).`,
          });
        }
        const uploadedForToday = (patch.selfClothesDate || target.selfClothesDate) === todayIST;
        if (!uploadedForToday) {
          return res.status(400).json({
            error: "Upload or confirm today's cloth count first so Availability turns ON for today.",
          });
        }
      }
      patch.isAvailable = body.isAvailable;
    }

    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No valid updatable fields provided.' });
    }

    const updated = await db.updateUserById(target._id, patch);
    let slotStats = {};
    if (updated.isCardHolder) {
      if (preStats) {
        const selfClothesToday =
          updated.selfClothesDate === todayIST ? Number(updated.selfClothesToday || 0) : 0;
        const uploadedToday = updated.selfClothesDate === todayIST;
        const updatedIsDepositDay =
          Array.isArray(updated.depositDays) && updated.depositDays.includes(todayWeekdayIST);
        const remainingSlots = Math.max(0, 9 - selfClothesToday - preStats.bookedByOthersToday);
        slotStats = {
          todayIST: preStats.todayIST,
          todayWeekdayIST: preStats.todayWeekdayIST,
          isDepositDayToday: updatedIsDepositDay,
          uploadedToday,
          effectiveAvailableToday: Boolean(
            updated.isAvailable && updatedIsDepositDay && uploadedToday && remainingSlots > 0
          ),
          selfClothesToday,
          selfClothesLocked: updated.selfClothesLockedDate === todayIST,
          bookedByOthersToday: preStats.bookedByOthersToday,
          remainingSlots,
        };
      } else {
        slotStats = await getCardHolderSlotStats(updated);
      }
    }

    let referralCredited = false;
    if (
      updated.isCardHolder &&
      updated.referredBy &&
      !updated.referralQualified &&
      slotStats.uploadedToday &&
      slotStats.isDepositDayToday &&
      slotStats.remainingSlots > 0 &&
      updated.isAvailable &&
      isValidUpiId(updated.upiId)
    ) {
      const refEv = await creditReferralIfCardHolderFirstUpload({
        cardHolderUser: updated,
        slotDateIST: todayIST,
      });
      if (refEv) {
        referralCredited = true;
        updated.referralQualified = true;
      }
    }

    return res.json({
      referralCredited,
      user: {
        ...sanitizeUser(updated, {
          includeMobile: true,
          includeSensitiveProfile: true,
          includeUpi: true,
        }),
        ...slotStats,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update user.' });
  }
});

router.get('/card-holders', requireAuth, requirePasswordSet, requireServiceActive, async (req, res) => {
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
    const cacheKey = `card_holders:${req.user.hostel}:${todayIST}`;

    const allEligibleInHostel = await cacheGetOrSet(cacheKey, 15, async () => {
      const users = await db.listUsers(
        {
          isCardHolder: true,
          isVerified: true,
          isBanned: false,
          isAvailable: true,
          hostel: req.user.hostel,
        },
        '_id name hostel isCardHolder isVerified isAvailable depositDays depositDaysLocked upiId selfClothesToday selfClothesDate selfClothesLockedDate reportCount'
      );

      const scheduledHolders = users.filter(
        (holder) =>
          holder.selfClothesDate === todayIST &&
          isValidUpiId(holder.upiId) &&
          Array.isArray(holder.depositDays) &&
          holder.depositDays.includes(todayWeekdayIST)
      );
      const statsMap = await getCardHolderSlotStatsMap(scheduledHolders);

      const list = [];
      for (const holder of scheduledHolders) {
        const stats = statsMap.get(String(holder._id));
        if (!stats || stats.remainingSlots <= 0) continue;

        // Privacy invariant: hide personal identity, room, card number, email & phone before payment is done
        list.push({
          ...sanitizeUser(holder, {
            includeIdentity: false,
            includeMobile: false,
            includeIdPhoto: false,
            includeSensitiveProfile: false,
            includeUpi: false,
          }),
          ...stats,
        });
      }
      return list;
    });

    const eligible = allEligibleInHostel.filter((h) => String(h._id) !== String(req.user._id));

    return res.json({
      hostel: req.user.hostel,
      todayIST,
      todayWeekdayIST,
      schedule: getServiceScheduleStatus(),
      cardHolders: eligible,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch card holders.' });
  }
});

export default router;
