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

const INVISIBLE_EMAIL_CHARS = /[\u200B-\u200D\uFEFF\u00A0]/g;

export function normalizeEmail(value) {
  return String(value || '').replace(INVISIBLE_EMAIL_CHARS, '').trim().toLowerCase();
}

export function getCanonicalEmail(value) {
  const normalized = normalizeEmail(value);
  const atIdx = normalized.lastIndexOf('@');
  if (atIdx <= 0) return normalized;
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const dotless = local.replace(/\./g, '');
    if (dotless) return `${dotless}@gmail.com`;
  }
  return normalized;
}

export function buildCanonicalEmailRegex(value) {
  const normalized = normalizeEmail(value);
  const atIdx = normalized.lastIndexOf('@');
  if (atIdx <= 0) return null;
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Use literal UTF-8 characters (not JS \uXXXX escapes) so MongoDB PCRE2 compiles cleanly.
  const pad = '(?:\\s|\u200B|\u200C|\u200D|\uFEFF|\u00A0)*';
  if ((domain === 'gmail.com' || domain === 'googlemail.com') && local.length <= 64) {
    const dotless = local.replace(/\./g, '');
    if (!dotless || dotless.length > 64) return null;
    const chars = Array.from(dotless).map((ch) => escRe(ch));
    return new RegExp(`^${pad}${chars.join('\\.?')}@(?:gmail|googlemail)\\.com${pad}$`, 'i');
  }
  return new RegExp(`^${pad}${escRe(normalized)}${pad}$`, 'i');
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

export const SERVICE_OPEN_MINUTE_IST = 7 * 60; // 7:00 AM IST
export const BOOKING_CUTOFF_MINUTE_IST = 18 * 60 + 15; // 6:15 PM IST
export const SERVICE_CLOSE_MINUTE_IST = 19 * 60; // 7:00 PM IST

export function getISTClock(date = new Date()) {
  if (process.env.NODE_ENV === 'test' && process.env.TEST_IST_MINUTES !== undefined && process.env.TEST_IST_MINUTES !== '') {
    const forced = Number(process.env.TEST_IST_MINUTES);
    if (Number.isFinite(forced) && forced >= 0 && forced < 1440) {
      const hour = Math.floor(forced / 60);
      const minute = Math.floor(forced % 60);
      return { hour, minute, minutesSinceMidnight: hour * 60 + minute };
    }
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return {
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

export function formatISTClock12h(hour, minute) {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${period} IST`;
}

export function getServiceScheduleStatus(date = new Date()) {
  const { hour, minute, minutesSinceMidnight } = getISTClock(date);
  const isWithinServiceHours =
    minutesSinceMidnight >= SERVICE_OPEN_MINUTE_IST && minutesSinceMidnight < SERVICE_CLOSE_MINUTE_IST;
  const isBookingOpenToday =
    minutesSinceMidnight >= SERVICE_OPEN_MINUTE_IST && minutesSinceMidnight < BOOKING_CUTOFF_MINUTE_IST;

  return {
    istHour: hour,
    istMinute: minute,
    minutesSinceMidnightIST: minutesSinceMidnight,
    istTimeLabel: formatISTClock12h(hour, minute),
    openHourLabel: '7:00 AM IST',
    closeHourLabel: '7:00 PM IST',
    bookingCutoffLabel: '6:15 PM IST',
    isWithinServiceHours,
    isBookingOpenToday,
    serviceClosedMessage:
      'Laundry service has closed for today. Please come back in the morning (daily service hours: 7:00 AM – 7:00 PM IST).',
    bookingCutoffMessage:
      'Booking of deposit closes at 6:15 PM IST daily. No new bookings can be placed after 6:15 PM — please come back tomorrow at 7:00 AM IST.',
  };
}

export const DEFAULT_FEE_SETTINGS = {
  customerGatewayFeePercent: 2.5,
  cardHolderFeePercent: 2.0,
  gstPercent: 18,
};

export const REWARD_COUPON_TTL_DAYS = 7;
export const REWARD_COUPON_TTL_MS = REWARD_COUPON_TTL_DAYS * 24 * 60 * 60 * 1000;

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

  const refDiscountPct =
    settings.referralDiscountPercent !== undefined
      ? Math.max(0, Math.min(100, Number(settings.referralDiscountPercent || 0)))
      : 0;

  const coupon = settings.coupon && typeof settings.coupon === 'object' ? settings.coupon : null;
  let couponCode = '';

  let freeClothes = 0;
  let billableClothes = count;
  let discountAmount = 0;
  let baseAmount = roundMoney(count * 10);
  let grossCardHolderEarning = roundMoney(count * 8);
  let platformFee = roundMoney(count * 2);

  if (refDiscountPct === 100) {
    freeClothes = count;
    billableClothes = 0;
    discountAmount = baseAmount;
    baseAmount = 0;
    platformFee = 0;
  } else if (refDiscountPct > 0) {
    discountAmount = roundMoney(baseAmount * (refDiscountPct / 100));
    baseAmount = roundMoney(Math.max(0, baseAmount - discountAmount));
    platformFee = roundMoney(Math.max(0, baseAmount - grossCardHolderEarning));
  } else if (coupon && coupon.code && count > 0) {
    couponCode = String(coupon.code).trim().toUpperCase();
    const cType = String(coupon.discountType || '');
    const cVal = Math.max(0, Number(coupon.discountValue || 0));
    if (cType === 'percent') {
      const pct = Math.min(100, cVal);
      discountAmount = roundMoney(baseAmount * (pct / 100));
      baseAmount = roundMoney(Math.max(0, baseAmount - discountAmount));
      platformFee = roundMoney(Math.max(0, baseAmount - grossCardHolderEarning));
    } else if (cType === 'flat') {
      discountAmount = roundMoney(Math.min(baseAmount, cVal));
      baseAmount = roundMoney(Math.max(0, baseAmount - discountAmount));
      platformFee = roundMoney(Math.max(0, baseAmount - grossCardHolderEarning));
    } else if (cType === 'free_clothes') {
      freeClothes = Math.min(count, Math.max(0, Math.floor(cVal)));
      billableClothes = Math.max(0, count - freeClothes);
      discountAmount = roundMoney(freeClothes * 10);
      baseAmount = roundMoney(billableClothes * 10);
      grossCardHolderEarning = roundMoney(billableClothes * 8);
      platformFee = roundMoney(billableClothes * 2);
    }
  } else {
    freeClothes =
      settings.firstBookingOffer && count >= 2 ? 1 : Math.min(count, Math.max(0, Number(settings.freeClothes || 0)));
    billableClothes = Math.max(0, count - freeClothes);
    discountAmount = roundMoney(freeClothes * 10);
    baseAmount = roundMoney(billableClothes * 10);
    grossCardHolderEarning = roundMoney(billableClothes * 8);
    platformFee = roundMoney(billableClothes * 2);
  }

  const customerGatewayFee = roundMoney(baseAmount * (custPct / 100));
  const customerGstAmount = roundMoney(customerGatewayFee * (gstPct / 100));
  const customerTotalFee = roundMoney(customerGatewayFee + customerGstAmount);
  const totalAmount = roundMoney(baseAmount + customerTotalFee);

  const cardHolderOrderFee = roundMoney(grossCardHolderEarning * (chPct / 100));
  const cardHolderGstAmount = roundMoney(cardHolderOrderFee * (gstPct / 100));
  const cardHolderTotalFee = roundMoney(cardHolderOrderFee + cardHolderGstAmount);
  const cardHolderEarning = roundMoney(Math.max(0, grossCardHolderEarning - cardHolderTotalFee));

  return {
    clothCount: count,
    freeClothes,
    referralDiscountPercent: refDiscountPct,
    couponCode,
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

