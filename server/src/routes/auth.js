import express from 'express';
import bcrypt from 'bcryptjs';
import {
  ADMIN_EMAIL,
  DEFAULT_FEE_SETTINGS,
  LPU_HOSTELS,
  VALID_DAYS,
  env,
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
import { sendOnboardingEmail } from '../services/notify.js';

const router = express.Router();

async function buildAuthUserPayload(user) {
  const [feedback, hasBooking] = await Promise.all([
    db.findFeedbackByUserId(user._id),
    db.hasActivePaidBookingForRequester(user._id),
  ]);
  return {
    ...sanitizeUser(user, { includeMobile: true, includeUpi: true, includeSensitiveProfile: true }),
    hasSubmittedFeedback: Boolean(feedback),
    isFirstBookingEligible: !hasBooking,
  };
}

router.get('/config', async (_req, res) => {
  const settings = await db.getSettings();
  res.json({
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
    cashfreeMode: env.cashfreeEnv,
    cashfreeConfigured: isCashfreeConfigured(),
    cashfreeSplitEnabled: env.cashfreeEnableSplit,
    todayIST: getTodayIST(),
    todayWeekdayIST: getWeekdayIST(),
    firebase: env.firebaseProjectId
      ? {
          projectId: env.firebaseProjectId,
          apiKey: env.firebaseApiKey,
          authDomain: env.firebaseAuthDomain,
          appId: env.firebaseAppId,
        }
      : null,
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

    const passwordHash = await bcrypt.hash(String(password), 10);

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
      isAvailable: wantCardHolder,
      depositDays: cleanDepositDays,
      depositDaysLocked: wantCardHolder,
      laundryCardNumber: cleanCardNumber,
      upiId: cleanUpiId,
      selfClothesToday: 0,
      selfClothesDate: getTodayIST(),
      selfClothesLockedDate: '',
      reportCount: 0,
      idCardPhoto: String(verificationPhoto || ''),
    });

    if (!isAdmin) {
      sendOnboardingEmail({
        email: user.email,
        name: user.name,
        hostel: user.hostel,
        isCardHolder: user.isCardHolder,
        depositDays: user.depositDays,
      }).catch((mailErr) => {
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
      const cleanEmail = String(claims.email).trim().toLowerCase();
      let user = await db.findUserByEmail(cleanEmail);

      if (!user && cleanEmail === ADMIN_EMAIL) {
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
        return res.status(404).json({
          needsRegistration: true,
          email: cleanEmail,
          name: claims.name || '',
          error: 'New Google account detected — complete student registration.',
        });
      } else if (cleanEmail === ADMIN_EMAIL && (!user.isAdmin || !user.isVerified || user.isCardHolder)) {
        user = await db.updateUserById(user._id, {
          isAdmin: true,
          isVerified: true,
          isCardHolder: false,
          isBanned: false,
        });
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

    const cleanEmail = String(email || '').trim().toLowerCase();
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

export default router;
