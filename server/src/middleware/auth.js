import crypto from 'crypto';
import { env, getServiceScheduleStatus, getTodayIST } from '../config/env.js';
import { db } from '../db/store.js';

let cachedCerts = null;
let certsExpiresAt = 0;

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64');
}

export function signAuthToken(user) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: String(user._id),
      email: user.email,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
    })
  );
  const body = `${header}.${payload}`;
  const sig = crypto
    .createHmac('sha256', env.authSecret)
    .update(body)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${body}.${sig}`;
}

export function verifyAuthToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', env.authSecret)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  const parsed = JSON.parse(base64UrlDecode(payload).toString('utf8'));
  if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return parsed;
}

async function getGoogleCerts() {
  if (cachedCerts && Date.now() < certsExpiresAt) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(8000) }
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/);
  const maxAge = match ? Number(match[1]) * 1000 : 3600 * 1000;
  cachedCerts = await resp.json();
  certsExpiresAt = Date.now() + maxAge;
  return cachedCerts;
}

export async function verifyFirebaseIdToken(idToken) {
  if (!env.firebaseProjectId) return null;
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) return null;
  const certs = await getGoogleCerts();
  const cert = certs[header.kid];
  if (!cert) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const isValid = verifier.verify(cert, base64UrlDecode(sigB64));
  if (!isValid) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== env.firebaseProjectId ||
    payload.iss !== `https://securetoken.google.com/${env.firebaseProjectId}` ||
    !payload.sub ||
    !payload.exp ||
    payload.exp < nowSec
  ) {
    return null;
  }
  return payload;
}

export function sanitizeUser(
  user,
  {
    includeIdPhoto = false,
    includeMobile = false,
    includeIdentity = true,
    includeSensitiveProfile = false,
    includeUpi = false,
  } = {}
) {
  if (!user) return null;
  const todayIST = getTodayIST();
  const sameDay = user.selfClothesDate === todayIST;
  const selfClothesToday = sameDay ? Number(user.selfClothesToday || 0) : 0;
  const selfClothesLocked = user.selfClothesLockedDate === todayIST;

  if (!includeIdentity) {
    return {
      _id: String(user._id),
      email: null,
      name: user.isCardHolder ? 'Verified Card Holder' : 'Verified Student',
      registrationNumber: null,
      roomNumber: null,
      mobileNumber: null,
      hostel: user.hostel,
      isCardHolder: Boolean(user.isCardHolder),
      isAdmin: false,
      isBanned: false,
      isVerified: Boolean(user.isVerified),
      isAvailable: Boolean(user.isAvailable),
      depositDays: Array.isArray(user.depositDays) ? user.depositDays : [],
      depositDaysLocked: Boolean(user.depositDaysLocked),
      laundryCardNumber: null,
      selfClothesToday,
      selfClothesDate: todayIST,
      selfClothesLocked,
      reportCount: Number(user.reportCount || 0),
    };
  }

  const verificationStatus =
    user.verificationStatus || (user.isAdmin || user.isVerified ? 'approved' : 'pending_review');

  return {
    _id: String(user._id),
    email: includeSensitiveProfile ? user.email : null,
    name: user.name,
    registrationNumber: includeSensitiveProfile ? user.registrationNumber : null,
    roomNumber: includeMobile ? user.roomNumber : null,
    mobileNumber: includeMobile ? user.mobileNumber : null,
    hostel: user.hostel,
    isCardHolder: Boolean(user.isCardHolder),
    isAdmin: Boolean(user.isAdmin),
    isBanned: Boolean(user.isBanned),
    isVerified: Boolean(user.isVerified),
    verificationStatus,
    rejectionReason: user.isVerified ? '' : String(user.rejectionReason || ''),
    isAvailable: Boolean(user.isAvailable),
    depositDays: Array.isArray(user.depositDays) ? user.depositDays : [],
    depositDaysLocked: Boolean(user.depositDaysLocked),
    laundryCardNumber: includeUpi ? user.laundryCardNumber || '' : '',
    ...(includeUpi ? { upiId: user.upiId || '' } : {}),
    selfClothesToday,
    selfClothesDate: todayIST,
    selfClothesLocked,
    needsAnnualUpdate: Boolean(user.needsAnnualUpdate),
    hasPassword: Boolean(user.passwordHash),
    reportCount: Number(user.reportCount || 0),
    ...(includeSensitiveProfile
      ? {
          referralCode: user.referralCode || '',
          referredByCode: user.referredByCode || '',
          referralQualified: Boolean(user.referralQualified),
          freeLaundryDayCredits: Number(user.freeLaundryDayCredits || 0),
          referralDiscount50Credits: Number(user.referralDiscount50Credits || 0),
          referralDiscount25Credits: Number(user.referralDiscount25Credits || 0),
          freeLaundryWinsCount: Number(user.freeLaundryWinsCount || 0),
        }
      : {}),
    ...(includeIdPhoto ? { idCardPhoto: user.idCardPhoto || '' } : {}),
  };
}

export function requirePasswordSet(req, res, next) {
  if (!req.user?.passwordHash) {
    return res.status(403).json({
      needsPasswordSetup: true,
      error: 'Password setup is mandatory. Please set a password before continuing.',
    });
  }
  next();
}

export async function requireServiceActive(req, res, next) {
  try {
    if (req.user?.isAdmin === true) return next();
    const settings = await db.getSettings();
    if (!settings.serviceActive) {
      return res.status(503).json({
        serviceStopped: true,
        closedForDay: false,
        error: settings.serviceMessage || 'Service has stopped. Will come back soon.',
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireWithinServiceHours(req, res, next) {
  if (req.user?.isAdmin === true) return next();
  const schedule = getServiceScheduleStatus();
  if (!schedule.isWithinServiceHours) {
    return res.status(503).json({
      serviceStopped: true,
      closedForDay: true,
      error: schedule.serviceClosedMessage,
      schedule,
    });
  }
  next();
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    let user = null;
    const localClaims = verifyAuthToken(token);
    if (localClaims?.sub) {
      user = await db.findUserById(localClaims.sub);
    } else if (env.firebaseProjectId) {
      const fbClaims = await verifyFirebaseIdToken(token);
      if (fbClaims?.email) {
        user = await db.findUserByEmail(fbClaims.email);
      }
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session token.' });
    }
    if (user.isBanned) {
      return res.status(403).json({ error: 'Account is suspended. Contact admin.' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Authentication failed.' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.isAdmin !== true) {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
}

export async function optionalAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return next();

    let user = null;
    const localClaims = verifyAuthToken(token);
    if (localClaims?.sub) {
      user = await db.findUserById(localClaims.sub);
    } else if (env.firebaseProjectId) {
      const fbClaims = await verifyFirebaseIdToken(token);
      if (fbClaims?.email) {
        user = await db.findUserByEmail(fbClaims.email);
      }
    }
    if (user && !user.isBanned) {
      req.user = user;
    }
  } catch {
    // Ignore invalid optional auth header
  }
  next();
}
