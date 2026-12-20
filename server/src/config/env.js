import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

export const VALID_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const LPU_HOSTELS = [
  'BH-1',
  'BH-2',
  'BH-3',
  'BH-4',
  'BH-5',
  'BH-6',
  'BH-7',
  'BH-8',
  'GH-1',
  'GH-2',
  'GH-3',
  'GH-4',
  'GH-5',
  'GH-6',
  'Apartments',
];

export const ADMIN_EMAIL = 'durgasravan21@gmail.com';
export const CONTACT_VISIBLE_STATES = new Set([
  'accepted',
  'deposited',
  'returned',
  'confirmed',
  'disputed',
]);

const ephemeralSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: (process.env.CLIENT_URL || '').trim(),
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  cashfreeAppId: (process.env.CASHFREE_APP_ID || '').trim(),
  cashfreeSecretKey: (process.env.CASHFREE_SECRET_KEY || '').trim(),
  cashfreeEnv: (() => {
    const explicit = (process.env.CASHFREE_ENV || '').trim().toLowerCase();
    if (explicit === 'production' || explicit === 'prod') return 'production';
    if (explicit === 'sandbox' || explicit === 'test') return 'sandbox';
    const appId = (process.env.CASHFREE_APP_ID || '').trim();
    if (appId.startsWith('TEST')) return 'sandbox';
    return process.env.NODE_ENV === 'production' ? 'production' : 'sandbox';
  })(),
  cashfreeEnableSplit: process.env.CASHFREE_ENABLE_SPLIT === 'true',
  authSecret: (process.env.AUTH_SECRET || '').trim() || ephemeralSecret,
  firebaseProjectId: (process.env.FIREBASE_PROJECT_ID || '').trim(),
  firebaseApiKey: (process.env.FIREBASE_API_KEY || '').trim(),
  firebaseAuthDomain: (process.env.FIREBASE_AUTH_DOMAIN || '').trim(),
  firebaseAppId: (process.env.FIREBASE_APP_ID || '').trim(),
};

export function isValidUpiId(upi) {
  return /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(String(upi || '').trim());
}

export function getTodayIST(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getWeekdayIST(date = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
  }).format(date);
}

export function getSecondWeekdayIST(offsetDays = 3) {
  const target = new Date(Date.now() + offsetDays * 86400000);
  return getWeekdayIST(target);
}
