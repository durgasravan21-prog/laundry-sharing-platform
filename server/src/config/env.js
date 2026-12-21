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
  resendApiKey: (process.env.RESEND_API_KEY || '').trim(),
  brevoApiKey: (process.env.BREVO_API_KEY || '').trim(),
  gmailAppsScriptUrl: (process.env.GMAIL_APPS_SCRIPT_URL || '').trim(),
  gmailAppsScriptSecret: (process.env.GMAIL_APPS_SCRIPT_SECRET || '').trim(),
  gmailUser: (process.env.GMAIL_USER || 'laundryshareservice@gmail.com').trim(),
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim(),
  notifyFromEmail: (process.env.NOTIFY_FROM_EMAIL || 'laundryshareservice@gmail.com').trim(),
  notifyToEmail: (process.env.NOTIFY_TO_EMAIL || 'laundryshareservice@gmail.com').trim(),
  redisUrl: (process.env.REDIS_URL || '').trim(),
  otelSlowMs: Number(process.env.OTEL_SLOW_MS || 250),
  isRender: Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID),
};

export function isValidUpiId(upi) {
  return /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(String(upi || '').trim());
}

export function isValidImageDataUrl(value) {
  const s = String(value || '').trim();
  if (!s || s.length > 6 * 1024 * 1024) return false;
  return /^(data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+|data:image\/svg\+xml;(?:charset=utf-8,[^<>"]*|base64,[A-Za-z0-9+/=]+))$/i.test(
    s
  );
}

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function normalizeMobileNumber(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function normalizeRegistrationNumber(value) {
  return String(value || '').trim().replace(/\s+/g, '').toUpperCase();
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

export const DEFAULT_FEE_SETTINGS = {
  customerGatewayFeePercent: 2.5,
  cardHolderFeePercent: 2.0,
  gstPercent: 18,
};

export function roundMoney(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

export function calculateOrderPricing(clothCount, settings = {}) {
  const count = Number(clothCount || 0);
  const custPct =
    settings.customerGatewayFeePercent !== undefined
      ? Number(settings.customerGatewayFeePercent)
      : DEFAULT_FEE_SETTINGS.customerGatewayFeePercent;
  const chPct =
    settings.cardHolderFeePercent !== undefined
      ? Number(settings.cardHolderFeePercent)
      : DEFAULT_FEE_SETTINGS.cardHolderFeePercent;
  const gstPct =
    settings.gstPercent !== undefined ? Number(settings.gstPercent) : DEFAULT_FEE_SETTINGS.gstPercent;

  const freeClothes =
    settings.firstBookingOffer && count >= 2 ? 1 : Math.min(count, Math.max(0, Number(settings.freeClothes || 0)));
  const billableClothes = Math.max(0, count - freeClothes);
  const discountAmount = roundMoney(freeClothes * 10);

  const baseAmount = roundMoney(billableClothes * 10);
  const customerGatewayFee = roundMoney(baseAmount * (custPct / 100));
  const customerGstAmount = roundMoney(customerGatewayFee * (gstPct / 100));
  const customerTotalFee = roundMoney(customerGatewayFee + customerGstAmount);
  const totalAmount = roundMoney(baseAmount + customerTotalFee);

  const grossCardHolderEarning = roundMoney(billableClothes * 8);
  const cardHolderOrderFee = roundMoney(grossCardHolderEarning * (chPct / 100));
  const cardHolderGstAmount = roundMoney(cardHolderOrderFee * (gstPct / 100));
  const cardHolderTotalFee = roundMoney(cardHolderOrderFee + cardHolderGstAmount);
  const cardHolderEarning = roundMoney(Math.max(0, grossCardHolderEarning - cardHolderTotalFee));

  const platformFee = roundMoney(billableClothes * 2);

  return {
    clothCount: count,
    freeClothes,
    billableClothes,
    discountAmount,
    baseAmount,
    customerGatewayFee,
    customerGstAmount,
    customerTotalFee,
    totalAmount,
    grossCardHolderEarning,
    cardHolderOrderFee,
    cardHolderGstAmount,
    cardHolderTotalFee,
    cardHolderEarning,
    platformFee,
    rates: {
      customerGatewayFeePercent: custPct,
      cardHolderFeePercent: chPct,
      gstPercent: gstPct,
    },
  };
}

