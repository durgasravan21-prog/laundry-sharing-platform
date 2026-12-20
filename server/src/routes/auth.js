import express from 'express';
import bcrypt from 'bcryptjs';
import {
  ADMIN_EMAIL,
  LPU_HOSTELS,
  VALID_DAYS,
  env,
  getTodayIST,
  getWeekdayIST,
} from '../config/env.js';
import { db } from '../db/store.js';
import { sanitizeUser, signAuthToken, verifyFirebaseIdToken } from '../middleware/auth.js';
import { isCashfreeConfigured } from '../services/cashfree.js';

const router = express.Router();

router.get('/config', (_req, res) => {
  res.json({
    cashfreeMode: env.cashfreeEnv,
    cashfreeConfigured: isCashfreeConfigured(),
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
      depositDays,
      idCardPhoto,
      firebaseIdToken,
    } = req.body || {};

    let verifiedFirebase = null;
    if (firebaseIdToken) {
      verifiedFirebase = await verifyFirebaseIdToken(firebaseIdToken);
      if (!verifiedFirebase) {
        return res.status(401).json({ error: 'Invalid Firebase token.' });
      }
    }

    const cleanEmail = String(verifiedFirebase?.email || email || '').trim().toLowerCase();
    const cleanName = String(name || verifiedFirebase?.name || '').trim();
    const cleanReg = String(registrationNumber || '').trim();
    const cleanMobile = String(mobileNumber || '').trim();
    const cleanRoom = String(roomNumber || '').trim();
    const wantCardHolder = Boolean(isCardHolder);

    if (!cleanEmail || !cleanName || !cleanReg || !cleanMobile || !cleanRoom) {
      return res.status(400).json({ error: 'All student registration fields are required.' });
    }
    if (!LPU_HOSTELS.includes(hostel)) {
      return res.status(400).json({ error: 'Select a valid LPU hostel.' });
    }
    if (!verifiedFirebase && (!password || String(password).length < 6)) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const isAdmin = cleanEmail === ADMIN_EMAIL;
    if (!isAdmin && !idCardPhoto) {
      return res.status(400).json({ error: 'LPU student ID card photo is required.' });
    }

    let cleanDepositDays = [];
    let cleanCardNumber = '';
    if (wantCardHolder) {
      cleanCardNumber = String(laundryCardNumber || '').trim();
      if (!cleanCardNumber) {
        return res.status(400).json({ error: 'Laundry card number is required for Card Holders.' });
      }
      const uniqueDays = Array.from(new Set(Array.isArray(depositDays) ? depositDays : [])).filter(
        (d) => VALID_DAYS.includes(d)
      );
      if (uniqueDays.length !== 2) {
        return res.status(400).json({ error: 'Card Holders must select exactly 2 distinct deposit days.' });
      }
      cleanDepositDays = uniqueDays;
    }

    const existing = await db.findUserByEmail(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = password ? await bcrypt.hash(String(password), 10) : '';

    // Never trust client-sent isAdmin/isVerified flags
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
      isVerified: isAdmin,
      isBanned: false,
      isAvailable: wantCardHolder,
      depositDays: cleanDepositDays,
      depositDaysLocked: wantCardHolder,
      laundryCardNumber: cleanCardNumber,
      selfClothesToday: 0,
      selfClothesDate: getTodayIST(),
      selfClothesLockedDate: '',
      reportCount: 0,
      idCardPhoto: String(idCardPhoto || ''),
    });

    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: sanitizeUser(user, { includeMobile: true }),
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Registration failed.' });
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
      const user = await db.findUserByEmail(claims.email);
      if (!user) {
        return res.status(404).json({
          needsRegistration: true,
          email: claims.email,
          name: claims.name || '',
          error: 'New Google account detected — complete LPU registration.',
        });
      }
      if (user.isBanned) {
        return res.status(403).json({ error: 'Your account has been suspended by the admin.' });
      }
      const token = signAuthToken(user);
      return res.json({ token, user: sanitizeUser(user, { includeMobile: true }) });
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');
    if (!cleanEmail || !rawPassword) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await db.findUserByEmail(cleanEmail);
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const matches = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.isBanned) {
      return res.status(403).json({ error: 'Your account has been suspended by the admin.' });
    }

    const token = signAuthToken(user);
    return res.json({
      token,
      user: sanitizeUser(user, { includeMobile: true }),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Login failed.' });
  }
});

export default router;
