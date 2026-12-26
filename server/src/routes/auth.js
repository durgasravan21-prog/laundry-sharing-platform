import express from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  ADMIN_EMAIL,
  DEFAULT_FEE_SETTINGS,
  LPU_HOSTELS,
  VALID_DAYS,
  env,
  getCanonicalEmail,
  getServiceScheduleStatus,
  getTodayIST,
  getWeekdayIST,
  isValidImageDataUrl,
  isValidUpiId,
  normalizeEmail,
  normalizeMobileNumber,
  normalizeRegistrationNumber,
} from '../config/env.js';
import { db } from '../db/store.js';
import { requireAuth, sanitizeUser, signAuthToken, verifyFirebaseIdToken } from '../middleware/auth.js';
import { isCashfreeConfigured } from '../services/cashfree.js';
import { cacheDel, cacheGet, cacheGetOrSet, cacheInvalidatePrefix, cacheSet, cacheTtl } from '../services/cache.js';
import { enqueueJob } from '../services/jobQueue.js';
import { sendOnboardingEmail, sendOtpEmail } from '../services/notify.js';

const router = express.Router();

const OTP_COOLDOWN_SECONDS = 60;
const OTP_TTL_SECONDS = 600;
const OTP_MAX_ATTEMPTS = 5;

async function buildAuthUserPayload(user) {
  const ensured = user?.referralCode ? user : await db.ensureUserReferralCode(user);
  const [feedback, hasBooking, firstOffer, activeRewardCoupons] = await Promise.all([
    db.findFeedbackByUserId(ensured._id),
    db.hasActivePaidBookingForRequester(ensured._id),
    db.getFirstBookingOfferStatus(),
    ensured.isAdmin ? Promise.resolve([]) : db.getActiveRewardCouponsForUser(ensured._id),
  ]);
  const refreshed = ensured.isAdmin ? ensured : (await db.findUserById(ensured._id)) || ensured;
  return {
    ...sanitizeUser(refreshed, { includeMobile: true, includeUpi: true, includeSensitiveProfile: true }),
    hasSubmittedFeedback: Boolean(feedback),
    isFirstBookingEligible: !hasBooking && firstOffer.available,
    firstBookingOffer: firstOffer,
    activeRewardCoupons,
  };
}

router.get('/config', async (_req, res) => {
  const baseConfig = await cacheGetOrSet('auth:config:v1', 30, async () => {
    const settings = await db.getSettings();
    const firstOffer = await db.getFirstBookingOfferStatus(settings);
    return {
      serviceActive: settings.serviceActive !== false,
      serviceMessage: settings.serviceMessage || 'Service has stopped. Will come back soon.',
      hostels: Array.isArray(settings.hostels) && settings.hostels.length ? settings.hostels : LPU_HOSTELS,
      fees: {
        customerGatewayFeePercent:
          settings.customerGatewayFeePercent !== undefined
            ? Number(settings.customerGatewayFeePercent)
            : DEFAULT_FEE_SETTINGS.customerGatewayFeePercent,
        cardHolderFeePercent:
          settings.cardHolderFeePercent !== undefined
            ? Number(settings.cardHolderFeePercent)
            : DEFAULT_FEE_SETTINGS.cardHolderFeePercent,
        gstPercent:
          settings.gstPercent !== undefined ? Number(settings.gstPercent) : DEFAULT_FEE_SETTINGS.gstPercent,
      },
      firstBookingOffer: firstOffer,
      cashfreeMode: env.cashfreeEnv,
      cashfreeConfigured: isCashfreeConfigured(),
      cashfreeSplitEnabled: env.cashfreeEnableSplit,
      referralProgramActive: settings.referralProgramActive !== false,
      referralRound: Math.max(1, Number(settings.referralRound || 1)),
      referralRoundStartedAt: settings.referralRoundStartedAt || null,
      firebase: env.firebaseProjectId
        ? {
            projectId: env.firebaseProjectId,
            apiKey: env.firebaseApiKey,
            authDomain: env.firebaseAuthDomain,
            appId: env.firebaseAppId,
          }
        : null,
    };
  });
  res.setHeader('Cache-Control', 'public, max-age=10, stale-while-revalidate=20');
  return res.json({
    ...baseConfig,
    todayIST: getTodayIST(),
    todayWeekdayIST: getWeekdayIST(),
    schedule: getServiceScheduleStatus(),
  });
});

router.post('/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      registrationNumber,
      mobileNumber,
      hostel,
      roomNumber,
      isCardHolder,
      laundryCardNumber,
      upiId,
      depositDays,
      idCardPhoto,
      selfiePhoto,
      firebaseIdToken,
      referralCode,
    } = req.body || {};

    const verificationPhoto = selfiePhoto || idCardPhoto;

    let verifiedFirebase = null;
    if (firebaseIdToken) {
      verifiedFirebase = await verifyFirebaseIdToken(firebaseIdToken);
      if (!verifiedFirebase) {
        return res.status(401).json({ error: 'Invalid Firebase token.' });
      }
    }

    const cleanEmail = normalizeEmail(verifiedFirebase?.email || email);
    const cleanName = String(name || verifiedFirebase?.name || '').trim();
    const cleanReg = normalizeRegistrationNumber(registrationNumber);
    const cleanMobile = normalizeMobileNumber(mobileNumber);
    const cleanRoom = String(roomNumber || '').trim();
    const isAdmin = cleanEmail === ADMIN_EMAIL;

    const [settings, conflict] = await Promise.all([
      db.getSettings(),
      db.findUserConflict({
        email: cleanEmail,
        mobileNumber: cleanMobile,
        registrationNumber: cleanReg,
      }),
    ]);

    if (!settings.serviceActive && !isAdmin) {
      return res.status(503).json({
        serviceStopped: true,
        closedForDay: false,
        error: settings.serviceMessage || 'Service has stopped. Will come back soon.',
      });
    }

    const wantCardHolder = Boolean(isCardHolder) && !isAdmin;
    const validHostels = Array.isArray(settings.hostels) && settings.hostels.length ? settings.hostels : LPU_HOSTELS;

    if (!cleanEmail || !cleanName || !cleanReg || !cleanMobile || !cleanRoom) {
      return res.status(400).json({ error: 'All student registration fields are required.' });
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    }
    if (cleanReg.length < 4) {
      return res.status(400).json({ error: 'Enter a valid student registration number.' });
    }
    if (!validHostels.includes(hostel)) {
      return res.status(400).json({ error: 'Select a valid hostel.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password is mandatory and must be at least 6 characters.' });
    }

    if (!isAdmin && (!verificationPhoto || !isValidImageDataUrl(verificationPhoto))) {
      return res.status(400).json({ error: 'Live selfie photo (PNG/JPG/WEBP) is required for verification.' });
    }

    let cleanDepositDays = [];
    let cleanCardNumber = '';
    let cleanUpiId = '';
    if (wantCardHolder) {
      cleanCardNumber = String(laundryCardNumber || '').trim();
      if (!cleanCardNumber) {
        return res.status(400).json({ error: 'Laundry card number is required for Card Holders.' });
      }
      cleanUpiId = String(upiId || '').trim();
      if (!isValidUpiId(cleanUpiId)) {
        return res.status(400).json({
          error: 'A valid UPI ID (e.g. name@okicici) is required for Card Holder payouts.',
        });
      }
      const uniqueDays = Array.from(new Set(Array.isArray(depositDays) ? depositDays : [])).filter(
        (d) => VALID_DAYS.includes(d)
      );
      if (uniqueDays.length !== 2) {
        return res.status(400).json({ error: 'Card Holders must select exactly 2 distinct deposit days.' });
      }
      cleanDepositDays = uniqueDays;
    }

    if (conflict) {
      return res.status(409).json({ error: conflict.message, field: conflict.field });
    }

    let referredBy = '';
    let referredByCode = '';
    const cleanRefCode = String(referralCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanRefCode && !isAdmin) {
      const referrer = await db.findUserByReferralCode(cleanRefCode);
      if (
        referrer &&
        !referrer.isBanned &&
        !referrer.isAdmin &&
        getCanonicalEmail(referrer.email) !== getCanonicalEmail(cleanEmail) &&
        normalizeMobileNumber(referrer.mobileNumber) !== cleanMobile &&
        normalizeRegistrationNumber(referrer.registrationNumber) !== cleanReg
      ) {
        referredBy = String(referrer._id);
        referredByCode = String(referrer.referralCode || cleanRefCode);
      }
    }

    const [passwordHash, myReferralCode] = await Promise.all([
      bcrypt.hash(String(password), 10),
      db.generateUniqueReferralCode(),
    ]);

    // Provisional instant access so students can explore & order immediately while queued for Admin selfie review
    const user = await db.createUser({
      email: cleanEmail,
      passwordHash,
      firebaseUid: verifiedFirebase?.sub || '',
      name: cleanName,
      registrationNumber: cleanReg,
      mobileNumber: cleanMobile,
      hostel,
      roomNumber: cleanRoom,
      isCardHolder: wantCardHolder,
      isAdmin,
      isVerified: true,
      verificationStatus: isAdmin ? 'approved' : 'pending_review',
      rejectionReason: '',
      selfieSubmittedAt: new Date(),
      isBanned: false,
      isAvailable: false,
      depositDays: cleanDepositDays,
      depositDaysLocked: wantCardHolder,
      laundryCardNumber: cleanCardNumber,
      upiId: cleanUpiId,
      selfClothesToday: 0,
      selfClothesDate: '',
      selfClothesLockedDate: '',
      reportCount: 0,
      idCardPhoto: String(verificationPhoto || ''),
      referralCode: myReferralCode,
      referredBy,
      referredByCode,
      referralQualified: false,
      freeLaundryDayCredits: 0,
      referralDiscount50Credits: 0,
      referralDiscount25Credits: 0,
      freeLaundryWinsCount: 0,
    });

    if (referredBy) {
      await cacheInvalidatePrefix('referrals:');
    }

    if (!isAdmin) {
      enqueueJob('onboarding-email', () =>
        sendOnboardingEmail({
          email: user.email,
          name: user.name,
          hostel: user.hostel,
          isCardHolder: user.isCardHolder,
          depositDays: user.depositDays,
        })
      ).catch((mailErr) => {
        console.error('[MAIL] Onboarding email error:', mailErr?.message || mailErr);
      });
    }

    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: await buildAuthUserPayload(user),
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Email, mobile number, or registration number is already registered.' });
    }
    if (!err?.status) console.error('[AUTH/REGISTER]', err);
    return res.status(err.status || 500).json({ error: err.status ? err.message : 'Registration failed.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password, firebaseIdToken } = req.body || {};

    if (firebaseIdToken) {
      const claims = await verifyFirebaseIdToken(firebaseIdToken);
      if (!claims?.email) {
        return res.status(401).json({ error: 'Invalid Firebase ID token.' });
      }
      const cleanEmail = normalizeEmail(claims.email);
      const canonicalEmail = getCanonicalEmail(cleanEmail);
      const isAdminEmail = canonicalEmail === getCanonicalEmail(ADMIN_EMAIL);

      let user = await db.findUserByEmail(cleanEmail);
      if (!user && claims.sub) {
        user = await db.findUserByFirebaseUid(claims.sub);
      }

      if (!user && isAdminEmail) {
        // Auto-provision admin account on first Google Sign-In
        user = await db.createUser({
          email: ADMIN_EMAIL,
          passwordHash: '',
          firebaseUid: claims.sub || '',
          name: String(claims.name || 'Durga Sravan (Admin)').trim(),
          registrationNumber: 'ADMIN-LPU',
          mobileNumber: '9000000001',
          hostel: 'BH-1',
          roomNumber: 'HQ-01',
          isCardHolder: false,
          isAdmin: true,
          isVerified: true,
          isBanned: false,
          isAvailable: false,
          depositDays: [],
          depositDaysLocked: false,
          laundryCardNumber: '',
          upiId: '',
          selfClothesToday: 0,
          selfClothesDate: getTodayIST(),
          selfClothesLockedDate: '',
          reportCount: 0,
          idCardPhoto: '',
        });
      } else if (!user) {
        console.log(`[AUTH/GOOGLE] No existing user matched email=${cleanEmail} canonical=${canonicalEmail}`);
        return res.status(404).json({
          needsRegistration: true,
          email: cleanEmail,
          name: claims.name || '',
          error: `No existing account found for ${cleanEmail} — complete student registration.`,
        });
      } else {
        const patch = {};
        if (claims.sub && user.firebaseUid !== claims.sub) {
          patch.firebaseUid = claims.sub;
        }
        if (isAdminEmail && (!user.isAdmin || !user.isVerified || user.isCardHolder)) {
          patch.isAdmin = true;
          patch.isVerified = true;
          patch.isCardHolder = false;
          patch.isBanned = false;
        }
        if (Object.keys(patch).length > 0) {
          try {
            const updatedUser = await db.updateUserById(user._id, patch);
            if (updatedUser) user = updatedUser;
          } catch (linkErr) {
            console.error('[AUTH/GOOGLE] Failed to update user patch:', linkErr?.message || linkErr);
          }
        }
      }

      if (user.isBanned) {
        return res.status(403).json({ error: 'Your account has been suspended by the admin.' });
      }
      const token = signAuthToken(user);
      return res.json({
        token,
        user: await buildAuthUserPayload(user),
      });
    }

    const cleanEmail = normalizeEmail(email);
    const rawPassword = String(password || '');
    if (!cleanEmail || !rawPassword) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    let user = await db.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!user.passwordHash) {
      return res.status(401).json({
        error: 'This account has no password set yet. Sign in with Google or click "Reset Password via Google" to set one.',
      });
    }

    const matches = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (cleanEmail === ADMIN_EMAIL && (!user.isAdmin || !user.isVerified)) {
      user = await db.updateUserById(user._id, { isAdmin: true, isVerified: true });
    }
    if (user.isBanned) {
      return res.status(403).json({ error: 'Your account has been suspended by the admin.' });
    }

    const token = signAuthToken(user);
    return res.json({
      token,
      user: await buildAuthUserPayload(user),
    });
  } catch (err) {
    console.error('[AUTH/LOGIN] Error:', err?.message || err);
    return res.status(500).json({ error: 'Login failed.' });
  }
});

router.post('/set-password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const cleanNew = String(newPassword || '');
    if (cleanNew.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    if (req.user.passwordHash) {
      const cleanCurr = String(currentPassword || '');
      if (!cleanCurr) {
        return res.status(400).json({ error: 'Current password is required to change password.' });
      }
      const matches = await bcrypt.compare(cleanCurr, req.user.passwordHash);
      if (!matches) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
    }

    const passwordHash = await bcrypt.hash(cleanNew, 10);
    const updated = await db.updateUserById(req.user._id, { passwordHash });
    return res.json({
      user: await buildAuthUserPayload(updated),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update password.' });
  }
});

router.post('/reset-password-google', async (req, res) => {
  try {
    const { firebaseIdToken, newPassword } = req.body || {};
    const cleanNew = String(newPassword || '');
    if (!firebaseIdToken) {
      return res.status(400).json({ error: 'Google verification token is required.' });
    }
    if (cleanNew.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const claims = await verifyFirebaseIdToken(firebaseIdToken);
    if (!claims?.email) {
      return res.status(401).json({ error: 'Google verification failed.' });
    }

    const cleanEmail = String(claims.email).trim().toLowerCase();
    const user = await db.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ error: 'No account found for this Google email. Please register first.' });
    }
    if (user.isBanned) {
      return res.status(403).json({ error: 'Your account has been suspended by the admin.' });
    }

    const passwordHash = await bcrypt.hash(cleanNew, 10);
    const updated = await db.updateUserById(user._id, { passwordHash });
    const token = signAuthToken(updated);
    return res.json({
      token,
      user: await buildAuthUserPayload(updated),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Password reset failed.' });
  }
});

function hashOtpCode(cleanEmail, code) {
  return crypto
    .createHash('sha256')
    .update(`${cleanEmail}:${String(code).trim()}:${env.authSecret}`)
    .digest('hex');
}

router.post('/send-otp', async (req, res) => {
  try {
    const cleanEmail = normalizeEmail(req.body?.email || '');
    const purpose = req.body?.purpose === 'reset' ? 'reset' : 'login';
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid registered email address.' });
    }

    const cooldownKey = `otp_cd:${cleanEmail}`;
    const remaining = await cacheTtl(cooldownKey);
    if (remaining > 0) {
      res.setHeader('Retry-After', String(remaining));
      return res.status(429).json({
        error: `Only 1 verification code can be sent per minute. Please wait ${remaining}s before resending.`,
        retryAfterSeconds: remaining,
        cooldownSeconds: OTP_COOLDOWN_SECONDS,
      });
    }

    const user = await db.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ error: 'No account found for this email. Please register first.' });
    }
    if (user.isBanned) {
      return res.status(403).json({ error: 'Your account has been suspended by the admin.' });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeKey = `otp_code:${cleanEmail}`;
    const record = {
      hash: hashOtpCode(cleanEmail, code),
      purpose,
      attempts: 0,
      createdAt: Date.now(),
    };

    await Promise.all([
      cacheSet(codeKey, record, OTP_TTL_SECONDS),
      cacheSet(cooldownKey, 1, OTP_COOLDOWN_SECONDS),
    ]);

    enqueueJob('otp-email', () =>
      sendOtpEmail({
        email: cleanEmail,
        name: user.name,
        code,
        purpose,
      })
    ).catch((err) => {
      console.error('[MAIL] Queued OTP email error:', err?.message || err);
    });

    return res.json({
      sent: true,
      queued: true,
      cooldownSeconds: OTP_COOLDOWN_SECONDS,
      retryAfterSeconds: OTP_COOLDOWN_SECONDS,
      expiresInSeconds: OTP_TTL_SECONDS,
      message: 'Verification code queued for delivery. Please wait 60s before requesting a new code.',
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to send verification code.' });
  }
});

async function verifyAndConsumeOtp(cleanEmail, rawCode) {
  const cleanCode = String(rawCode || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, status: 400, error: 'Please enter the 6-digit code sent to your email.' };
  }
  const codeKey = `otp_code:${cleanEmail}`;
  const entry = await cacheGet(codeKey);
  if (!entry || !entry.hash) {
    return { ok: false, status: 401, error: 'Verification code expired or not requested. Request a new code.' };
  }
  if (Number(entry.attempts || 0) >= OTP_MAX_ATTEMPTS) {
    await cacheDel(codeKey);
    return { ok: false, status: 429, error: 'Too many wrong attempts. Please request a fresh code.' };
  }

  const expectedBuf = Buffer.from(entry.hash, 'hex');
  const actualBuf = Buffer.from(hashOtpCode(cleanEmail, cleanCode), 'hex');
  const matched = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
  if (!matched) {
    const nextAttempts = Number(entry.attempts || 0) + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      await cacheDel(codeKey);
    } else {
      const remTtl = Math.max(30, await cacheTtl(codeKey));
      await cacheSet(codeKey, { ...entry, attempts: nextAttempts }, remTtl);
    }
    return { ok: false, status: 401, error: 'Invalid verification code.' };
  }

  await cacheDel(codeKey);
  return { ok: true };
}

router.post('/verify-otp-login', async (req, res) => {
  try {
    const cleanEmail = normalizeEmail(req.body?.email || '');
    if (!cleanEmail) {
      return res.status(400).json({ error: 'Email is required.' });
    }
    const check = await verifyAndConsumeOtp(cleanEmail, req.body?.code);
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    let user = await db.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    if (user.isBanned) {
      return res.status(403).json({ error: 'Your account has been suspended by the admin.' });
    }
    if (cleanEmail === ADMIN_EMAIL && (!user.isAdmin || !user.isVerified)) {
      user = await db.updateUserById(user._id, { isAdmin: true, isVerified: true });
    }

    const token = signAuthToken(user);
    return res.json({
      token,
      user: await buildAuthUserPayload(user),
    });
  } catch (err) {
    return res.status(500).json({ error: 'OTP sign-in failed.' });
  }
});

router.post('/reset-password-otp', async (req, res) => {
  try {
    const cleanEmail = normalizeEmail(req.body?.email || '');
    const cleanNew = String(req.body?.newPassword || '');
    if (!cleanEmail) {
      return res.status(400).json({ error: 'Email is required.' });
    }
    if (cleanNew.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const check = await verifyAndConsumeOtp(cleanEmail, req.body?.code);
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const user = await db.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    if (user.isBanned) {
      return res.status(403).json({ error: 'Your account has been suspended by the admin.' });
    }

    const passwordHash = await bcrypt.hash(cleanNew, 10);
    const updated = await db.updateUserById(user._id, { passwordHash });
    const token = signAuthToken(updated);
    return res.json({
      token,
      user: await buildAuthUserPayload(updated),
    });
  } catch (err) {
    return res.status(500).json({ error: 'OTP password reset failed.' });
  }
});

export default router;
