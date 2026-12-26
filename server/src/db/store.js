import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  DEFAULT_FEE_SETTINGS,
  LPU_HOSTELS,
  REWARD_COUPON_TTL_MS,
  buildCanonicalEmailRegex,
  env,
  getCanonicalEmail,
  getTodayIST,
  normalizeEmail,
  normalizeMobileNumber,
  normalizeRegistrationNumber,
} from '../config/env.js';
import {
  BookingModel,
  DiscountCouponModel,
  FeedbackModel,
  PaymentOrderModel,
  ReferralEventModel,
  ReferralWinnerModel,
  SettingsModel,
  TicketModel,
  UserModel,
} from './models.js';
import { cacheGet, cacheInvalidatePrefix, cacheSet, initCache } from '../services/cache.js';

let usingMongo = false;

const memUsers = [];
const memBookings = [];
const memPaymentOrders = [];
const memFeedbacks = [];
const memTickets = [];
const memReferralEvents = [];
const memReferralWinners = [];
const memDiscountCoupons = [];
let cachedSettings = null;
let settingsCachedAt = 0;
const SETTINGS_CACHE_TTL_MS = 15000;
const SETTINGS_CACHE_KEY = 'settings:platform';
const DEFAULT_USER_PROJECTION = '-idCardPhoto';
let memSettings = {
  key: 'platform',
  serviceActive: true,
  serviceMessage: 'Service has stopped. Will come back soon.',
  hostels: [...LPU_HOSTELS],
  ...DEFAULT_FEE_SETTINGS,
  referralProgramActive: true,
  referralRound: 1,
  referralRoundStartedAt: new Date().toISOString(),
  firstBookingOfferActive: true,
  firstBookingOfferLimit: 0,
};

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function makeProofSvg(tag, headline, subline, accent) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="230" viewBox="0 0 420 230">
    <rect width="420" height="230" rx="12" fill="#faf9f6" stroke="#e6e4df" stroke-width="2"/>
    <rect width="420" height="48" rx="12" fill="${accent}"/>
    <rect y="36" width="420" height="12" fill="${accent}"/>
    <text x="18" y="30" fill="#ffffff" font-family="Inter, sans-serif" font-size="13" font-weight="700">${tag}</text>
    <rect x="20" y="68" width="84" height="104" rx="8" fill="#eceae4"/>
    <circle cx="62" cy="102" r="18" fill="#a1a1aa"/>
    <path d="M36 154 C36 132, 88 132, 88 154" fill="#a1a1aa"/>
    <text x="122" y="98" fill="#18181b" font-family="Inter, sans-serif" font-size="15" font-weight="700">${headline}</text>
    <text x="122" y="122" fill="#52525b" font-family="Inter, sans-serif" font-size="12">${subline}</text>
    <text x="122" y="144" fill="#71717a" font-family="Inter, sans-serif" font-size="11">Lovely Professional University</text>
    <rect x="122" y="160" width="132" height="22" rx="6" fill="#ecfdf5" stroke="#a7f3d0"/>
    <text x="134" y="175" fill="#065f46" font-family="Inter, sans-serif" font-size="10" font-weight="700">VERIFIED UPLOAD</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const SAMPLE_ID_PHOTO = makeProofSvg(
  'LPU STUDENT ID',
  'Test Requester • 12200001',
  'Hostel BH-1 • Room B-204',
  '#d94e1f'
);

function clonePlain(doc) {
  if (!doc) return null;
  if (typeof doc.toObject === 'function') {
    const obj = doc.toObject();
    obj._id = String(obj._id);
    return obj;
  }
  return { ...doc, _id: String(doc._id) };
}

function withFeeDefaults(settingsObj) {
  return {
    ...DEFAULT_FEE_SETTINGS,
    referralProgramActive: true,
    referralRound: 1,
    referralRoundStartedAt: new Date().toISOString(),
    firstBookingOfferActive: true,
    firstBookingOfferLimit: 0,
    ...settingsObj,
    referralProgramActive: settingsObj?.referralProgramActive !== false,
    referralRound: Math.max(1, Number(settingsObj?.referralRound || 1)),
    firstBookingOfferActive: settingsObj?.firstBookingOfferActive !== false,
    firstBookingOfferLimit: Math.max(0, Math.floor(Number(settingsObj?.firstBookingOfferLimit || 0))),
    customerGatewayFeePercent:
      settingsObj?.customerGatewayFeePercent !== undefined
        ? Number(settingsObj.customerGatewayFeePercent)
        : DEFAULT_FEE_SETTINGS.customerGatewayFeePercent,
    cardHolderFeePercent:
      settingsObj?.cardHolderFeePercent !== undefined
        ? Number(settingsObj.cardHolderFeePercent)
        : DEFAULT_FEE_SETTINGS.cardHolderFeePercent,
    gstPercent:
      settingsObj?.gstPercent !== undefined
        ? Number(settingsObj.gstPercent)
        : DEFAULT_FEE_SETTINGS.gstPercent,
  };
}

export const db = {
  isMongo() {
    return usingMongo;
  },

  async getSettings() {
    if (cachedSettings && Date.now() - settingsCachedAt < SETTINGS_CACHE_TTL_MS) {
      return { ...cachedSettings, hostels: [...(cachedSettings.hostels || [])] };
    }
    const remoteCached = await cacheGet(SETTINGS_CACHE_KEY);
    if (remoteCached) {
      cachedSettings = withFeeDefaults(remoteCached);
      settingsCachedAt = Date.now();
      return { ...cachedSettings, hostels: [...(cachedSettings.hostels || [])] };
    }
    if (usingMongo) {
      let doc = await SettingsModel.findOne({ key: 'platform' }).lean();
      if (!doc) {
        doc = await SettingsModel.create({
          key: 'platform',
          serviceActive: true,
          serviceMessage: 'Service has stopped. Will come back soon.',
          hostels: [...LPU_HOSTELS],
          ...DEFAULT_FEE_SETTINGS,
        });
      }
      cachedSettings = withFeeDefaults(clonePlain(doc));
      settingsCachedAt = Date.now();
      await cacheSet(SETTINGS_CACHE_KEY, cachedSettings, 30);
      return { ...cachedSettings, hostels: [...(cachedSettings.hostels || [])] };
    }
    cachedSettings = withFeeDefaults({ ...memSettings, hostels: [...memSettings.hostels] });
    settingsCachedAt = Date.now();
    await cacheSet(SETTINGS_CACHE_KEY, cachedSettings, 30);
    return { ...cachedSettings, hostels: [...cachedSettings.hostels] };
  },

  async updateSettings(patch) {
    cachedSettings = null;
    settingsCachedAt = 0;
    let result;
    if (usingMongo) {
      let doc = await SettingsModel.findOne({ key: 'platform' });
      if (!doc) {
        doc = await SettingsModel.create({
          key: 'platform',
          serviceActive: true,
          serviceMessage: 'Service has stopped. Will come back soon.',
          hostels: [...LPU_HOSTELS],
          ...DEFAULT_FEE_SETTINGS,
          ...patch,
        });
      } else {
        doc = await SettingsModel.findOneAndUpdate(
          { key: 'platform' },
          { $set: patch },
          { new: true }
        ).lean();
      }
      cachedSettings = withFeeDefaults(clonePlain(doc));
      settingsCachedAt = Date.now();
      result = { ...cachedSettings, hostels: [...(cachedSettings.hostels || [])] };
    } else {
      memSettings = { ...memSettings, ...patch };
      cachedSettings = withFeeDefaults({ ...memSettings, hostels: [...memSettings.hostels] });
      settingsCachedAt = Date.now();
      result = { ...cachedSettings, hostels: [...cachedSettings.hostels] };
    }
    await Promise.all([
      cacheSet(SETTINGS_CACHE_KEY, cachedSettings, 30),
      cacheInvalidatePrefix('auth:config'),
      cacheInvalidatePrefix('referrals:'),
    ]);
    return result;
  },

  async findUserByEmail(email, projection = DEFAULT_USER_PROJECTION) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;
    if (usingMongo) {
      const exactQ = UserModel.findOne({ email: normalized });
      if (projection) exactQ.select(projection);
      const exactDoc = await exactQ.lean();
      if (exactDoc) return clonePlain(exactDoc);

      const canonicalRegex = buildCanonicalEmailRegex(normalized);
      if (canonicalRegex) {
        try {
          const fuzzyQ = UserModel.findOne({ email: { $regex: canonicalRegex } });
          if (projection) fuzzyQ.select(projection);
          const fuzzyDoc = await fuzzyQ.lean();
          if (fuzzyDoc) {
            console.log(`[AUTH/EMAIL] Canonical match: input=${normalized} stored=${fuzzyDoc.email}`);
            return clonePlain(fuzzyDoc);
          }
        } catch (err) {
          console.error('[AUTH/EMAIL] Canonical regex lookup failed:', err?.message || err);
        }
      }
      return null;
    }
    const exactMem = memUsers.find((u) => normalizeEmail(u.email) === normalized);
    if (exactMem) return clonePlain(exactMem);
    const canonical = getCanonicalEmail(normalized);
    return clonePlain(memUsers.find((u) => getCanonicalEmail(u.email) === canonical) || null);
  },

  async findUserByFirebaseUid(firebaseUid, projection = DEFAULT_USER_PROJECTION) {
    const uid = String(firebaseUid || '').trim();
    if (!uid) return null;
    if (usingMongo) {
      const q = UserModel.findOne({ firebaseUid: uid });
      if (projection) q.select(projection);
      const doc = await q.lean();
      return clonePlain(doc);
    }
    return clonePlain(memUsers.find((u) => String(u.firebaseUid || '') === uid) || null);
  },

  async findUserById(id, projection = DEFAULT_USER_PROJECTION) {
    const sid = String(id || '');
    if (!sid) return null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const q = UserModel.findById(sid);
      if (projection) q.select(projection);
      const doc = await q.lean();
      return clonePlain(doc);
    }
    return clonePlain(memUsers.find((u) => u._id === sid) || null);
  },

  async findUserWithPhotoById(id) {
    return this.findUserById(id, null);
  },

  async findUsersByIds(ids, projection = null) {
    const uniqueIds = Array.from(new Set((ids || []).map((x) => String(x || '')).filter(Boolean)));
    if (uniqueIds.length === 0) return [];
    if (usingMongo) {
      const validIds = uniqueIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
      if (validIds.length === 0) return [];
      const query = UserModel.find({ _id: { $in: validIds } });
      if (projection) query.select(projection);
      const docs = await query.lean();
      return docs.map(clonePlain);
    }
    const idSet = new Set(uniqueIds);
    return memUsers.filter((u) => idSet.has(u._id)).map(clonePlain);
  },

  async listUsers(filter = {}, projection = null) {
    if (usingMongo) {
      const query = UserModel.find(filter).sort({ createdAt: -1 });
      if (projection) query.select(projection);
      const docs = await query.lean();
      return docs.map(clonePlain);
    }
    const matchesCond = (doc, condObj) =>
      Object.entries(condObj || {}).every(([k, v]) => {
        if (k === '$or' && Array.isArray(v)) {
          return v.some((sub) => matchesCond(doc, sub));
        }
        if (typeof v === 'object' && v !== null && '$ne' in v) return doc[k] !== v.$ne;
        return doc[k] === v;
      });
    return memUsers
      .filter((u) => matchesCond(u, filter))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(clonePlain);
  },

  async findUserConflict({ email, mobileNumber, registrationNumber, excludeUserId } = {}) {
    const cleanEmail = normalizeEmail(email);
    const canonicalEmail = getCanonicalEmail(cleanEmail);
    const cleanMobile = normalizeMobileNumber(mobileNumber);
    const cleanReg = normalizeRegistrationNumber(registrationNumber);
    const exId = excludeUserId ? String(excludeUserId) : '';

    let candidates = [];
    if (usingMongo) {
      const orConds = [];
      if (cleanEmail) {
        orConds.push({ email: cleanEmail });
        const canonicalRegex = buildCanonicalEmailRegex(cleanEmail);
        if (canonicalRegex) orConds.push({ email: { $regex: canonicalRegex } });
      }
      if (cleanMobile) {
        orConds.push({
          mobileNumber: {
            $in: [cleanMobile, `+91${cleanMobile}`, `91${cleanMobile}`, `0${cleanMobile}`],
          },
        });
        if (/^\d{10}$/.test(cleanMobile)) {
          orConds.push({ mobileNumber: { $regex: new RegExp(`(?:^|\\D)${cleanMobile}$`) } });
        }
      }
      if (cleanReg) {
        const escapedReg = cleanReg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        orConds.push({
          registrationNumber: { $regex: new RegExp(`^\\s*${escapedReg}\\s*$`, 'i') },
        });
      }
      if (orConds.length === 0) return null;
      candidates = await UserModel.find({ $or: orConds }, 'email mobileNumber registrationNumber').lean();
    } else {
      candidates = memUsers;
    }

    for (const u of candidates) {
      if (exId && String(u._id) === exId) continue;
      if (canonicalEmail && getCanonicalEmail(u.email) === canonicalEmail) {
        return { field: 'email', message: 'An account with this email already exists.' };
      }
      if (cleanMobile && normalizeMobileNumber(u.mobileNumber) === cleanMobile) {
        return { field: 'mobileNumber', message: 'An account with this mobile number already exists.' };
      }
      if (cleanReg && normalizeRegistrationNumber(u.registrationNumber) === cleanReg) {
        return { field: 'registrationNumber', message: 'An account with this registration number already exists.' };
      }
    }
    return null;
  },

  async createUser(data) {
    const normalizedEmail = normalizeEmail(data.email);
    const normalizedMobile = normalizeMobileNumber(data.mobileNumber);
    const normalizedReg = normalizeRegistrationNumber(data.registrationNumber);

    const conflict = await this.findUserConflict({
      email: normalizedEmail,
      mobileNumber: normalizedMobile,
      registrationNumber: normalizedReg,
    });
    if (conflict) {
      const err = new Error(conflict.message);
      err.status = 409;
      err.field = conflict.field;
      throw err;
    }

    if (usingMongo) {
      const doc = await UserModel.create({
        ...data,
        email: normalizedEmail,
        mobileNumber: normalizedMobile || String(data.mobileNumber || '').trim(),
        registrationNumber: normalizedReg || String(data.registrationNumber || '').trim(),
      });
      return clonePlain(doc);
    }

    const now = new Date().toISOString();
    const record = {
      _id: newId('u'),
      passwordHash: '',
      firebaseUid: '',
      isCardHolder: false,
      isAdmin: false,
      isBanned: false,
      isVerified: false,
      verificationStatus: 'approved',
      rejectionReason: '',
      selfieSubmittedAt: null,
      isAvailable: false,
      depositDays: [],
      depositDaysLocked: false,
      laundryCardNumber: '',
      upiId: '',
      cashfreeVendorId: '',
      selfClothesToday: 0,
      selfClothesDate: '',
      selfClothesLockedDate: '',
      needsAnnualUpdate: false,
      reportCount: 0,
      idCardPhoto: '',
      referralCode: '',
      referredBy: '',
      referredByCode: '',
      referralQualified: false,
      referralQualifiedAt: null,
      referralQualifiedBookingId: '',
      freeLaundryDayCredits: 0,
      referralDiscount50Credits: 0,
      referralDiscount25Credits: 0,
      freeLaundryWinsCount: 0,
      ...data,
      email: normalizedEmail,
      mobileNumber: normalizedMobile || String(data.mobileNumber || '').trim(),
      registrationNumber: normalizedReg || String(data.registrationNumber || '').trim(),
      createdAt: now,
      updatedAt: now,
    };
    memUsers.unshift(record);
    return clonePlain(record);
  },

  async updateUserById(id, patch) {
    const sid = String(id || '');
    let updated = null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await UserModel.findByIdAndUpdate(sid, { $set: patch }, { new: true, runValidators: true })
        .select(DEFAULT_USER_PROJECTION)
        .lean();
      updated = clonePlain(doc);
    } else {
      const idx = memUsers.findIndex((u) => u._id === sid);
      if (idx === -1) return null;
      memUsers[idx] = { ...memUsers[idx], ...patch, updatedAt: new Date().toISOString() };
      updated = clonePlain(memUsers[idx]);
    }
    if (updated) await cacheInvalidatePrefix('card_holders:');
    return updated;
  },

  async bulkUpdateNonAdminUsers(patch) {
    let count = 0;
    if (usingMongo) {
      const res = await UserModel.updateMany({ isAdmin: { $ne: true } }, { $set: patch });
      count = res.modifiedCount || 0;
    } else {
      const now = new Date().toISOString();
      for (let i = 0; i < memUsers.length; i++) {
        if (!memUsers[i].isAdmin) {
          memUsers[i] = { ...memUsers[i], ...patch, updatedAt: now };
          count++;
        }
      }
    }
    await cacheInvalidatePrefix('card_holders:');
    return count;
  },

  async deleteUserById(id) {
    const sid = String(id || '');
    let ok = false;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return false;
      const res = await UserModel.findByIdAndDelete(sid);
      ok = Boolean(res);
    } else {
      const idx = memUsers.findIndex((u) => u._id === sid);
      if (idx === -1) return false;
      memUsers.splice(idx, 1);
      ok = true;
    }
    if (ok) await cacheInvalidatePrefix('card_holders:');
    return ok;
  },

  async listUsersPaginated(filter = {}, { page = 1, limit = 25, projection = '-idCardPhoto -passwordHash' } = {}) {
    const safePage = Math.max(1, Number(page || 1));
    const safeLimit = Math.min(100, Math.max(1, Number(limit || 25)));
    if (usingMongo) {
      const q = UserModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit);
      if (projection) q.select(projection);
      const [docs, total] = await Promise.all([q.lean(), UserModel.countDocuments(filter)]);
      return {
        items: docs.map(clonePlain),
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        hasMore: safePage * safeLimit < total,
      };
    }
    const all = await this.listUsers(filter, projection);
    const total = all.length;
    const start = (safePage - 1) * safeLimit;
    return {
      items: all.slice(start, start + safeLimit),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      hasMore: start + safeLimit < total,
    };
  },

  async createBooking(data) {
    let created;
    if (usingMongo) {
      const doc = await BookingModel.create(data);
      created = clonePlain(doc);
    } else {
      if (memBookings.some((b) => b.paymentOrderId === data.paymentOrderId)) {
        const err = new Error('Booking already exists for this payment order.');
        err.status = 409;
        throw err;
      }
      const now = new Date().toISOString();
      const record = {
        _id: newId('bk'),
        depositDate: null,
        expectedReturnDate: null,
        extendCount: 0,
        depositPhoto: '',
        returnPhoto: '',
        reportReason: '',
        reportedBy: '',
        paymentId: '',
        refundId: '',
        payoutStatus: 'PENDING',
        payoutReference: '',
        payoutPaidAt: null,
        ...data,
        createdAt: data.createdAt || now,
        updatedAt: now,
      };
      memBookings.unshift(record);
      created = clonePlain(record);
    }
    await cacheInvalidatePrefix('card_holders:');
    return created;
  },

  async findBookingById(id) {
    const sid = String(id || '');
    if (!sid) return null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await BookingModel.findById(sid).lean();
      return clonePlain(doc);
    }
    return clonePlain(memBookings.find((b) => b._id === sid) || null);
  },

  async findBookingByOrderId(orderId) {
    const oid = String(orderId || '').trim();
    if (!oid) return null;
    if (usingMongo) {
      const doc = await BookingModel.findOne({ paymentOrderId: oid }).lean();
      return clonePlain(doc);
    }
    return clonePlain(memBookings.find((b) => b.paymentOrderId === oid) || null);
  },

  async listBookingsForHoldersOnDate(holderIds, bookingDateIST) {
    const ids = Array.from(new Set((holderIds || []).map((x) => String(x || '')).filter(Boolean)));
    if (ids.length === 0) return [];
    if (usingMongo) {
      const docs = await BookingModel.find({
        cardHolderId: { $in: ids },
        bookingDateIST,
        status: { $ne: 'cancelled' },
      })
        .select('cardHolderId clothCount status')
        .lean();
      return docs.map(clonePlain);
    }
    const idSet = new Set(ids);
    return memBookings
      .filter((b) => idSet.has(String(b.cardHolderId)) && b.bookingDateIST === bookingDateIST && b.status !== 'cancelled')
      .map(clonePlain);
  },

  async listBookings(filter = {}, projection = null) {
    if (usingMongo) {
      const q = BookingModel.find(filter).sort({ createdAt: -1 });
      if (projection) q.select(projection);
      const docs = await q.lean();
      return docs.map(clonePlain);
    }
    return memBookings
      .filter((b) =>
        Object.entries(filter).every(([k, v]) => {
          if (k === '$or' && Array.isArray(v)) {
            return v.some((cond) => Object.entries(cond).every(([ck, cv]) => b[ck] === cv));
          }
          if (typeof v === 'object' && v !== null && '$ne' in v) return b[k] !== v.$ne;
          return b[k] === v;
        })
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(clonePlain);
  },

  async listBookingsPaginated(filter = {}, { page = 1, limit = 25, projection = null } = {}) {
    const safePage = Math.max(1, Number(page || 1));
    const safeLimit = Math.min(100, Math.max(1, Number(limit || 25)));
    if (usingMongo) {
      const q = BookingModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit);
      if (projection) q.select(projection);
      const [docs, total] = await Promise.all([q.lean(), BookingModel.countDocuments(filter)]);
      return {
        items: docs.map(clonePlain),
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        hasMore: safePage * safeLimit < total,
      };
    }
    const all = await this.listBookings(filter, projection);
    const total = all.length;
    const start = (safePage - 1) * safeLimit;
    return {
      items: all.slice(start, start + safeLimit),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      hasMore: start + safeLimit < total,
    };
  },

  async updateBookingById(id, patch) {
    const sid = String(id || '');
    let updated = null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await BookingModel.findByIdAndUpdate(sid, { $set: patch }, { new: true, runValidators: true }).lean();
      updated = clonePlain(doc);
    } else {
      const idx = memBookings.findIndex((b) => b._id === sid);
      if (idx === -1) return null;
      memBookings[idx] = { ...memBookings[idx], ...patch, updatedAt: new Date().toISOString() };
      updated = clonePlain(memBookings[idx]);
    }
    if (updated) await cacheInvalidatePrefix('card_holders:');
    return updated;
  },

  async hasActivePaidBookingForRequester(requesterId) {
    const rid = String(requesterId || '');
    if (!rid) return false;
    if (usingMongo) {
      return Boolean(
        await BookingModel.exists({
          requesterId: rid,
          status: { $ne: 'cancelled' },
          paymentStatus: 'PAID',
        })
      );
    }
    return memBookings.some(
      (b) => String(b.requesterId) === rid && b.status !== 'cancelled' && b.paymentStatus === 'PAID'
    );
  },

  async countBookings() {
    if (usingMongo) {
      return BookingModel.countDocuments();
    }
    return memBookings.length;
  },

  async createTicket(data) {
    if (usingMongo) {
      const doc = await TicketModel.create(data);
      return clonePlain(doc);
    }
    const now = new Date().toISOString();
    const record = {
      _id: newId('tkt'),
      adminReply: '',
      resolvedBy: '',
      resolvedAt: null,
      status: 'open',
      ...data,
      createdAt: now,
      updatedAt: now,
    };
    memTickets.unshift(record);
    return clonePlain(record);
  },

  async findTicketById(id) {
    const sid = String(id || '');
    if (!sid) return null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await TicketModel.findById(sid).lean();
      return clonePlain(doc);
    }
    return clonePlain(memTickets.find((t) => t._id === sid) || null);
  },

  async listTickets(filter = {}) {
    if (usingMongo) {
      const docs = await TicketModel.find(filter).sort({ createdAt: -1 }).lean();
      return docs.map(clonePlain);
    }
    return memTickets
      .filter((t) => Object.entries(filter).every(([k, v]) => t[k] === v))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(clonePlain);
  },

  async updateTicketById(id, patch) {
    const sid = String(id || '');
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await TicketModel.findByIdAndUpdate(sid, { $set: patch }, { new: true, runValidators: true }).lean();
      return clonePlain(doc);
    }
    const idx = memTickets.findIndex((t) => t._id === sid);
    if (idx === -1) return null;
    memTickets[idx] = { ...memTickets[idx], ...patch, updatedAt: new Date().toISOString() };
    return clonePlain(memTickets[idx]);
  },

  async createPaymentOrder(data) {
    if (usingMongo) {
      const doc = await PaymentOrderModel.create(data);
      return clonePlain(doc);
    }
    const now = new Date().toISOString();
    const record = { _id: newId('po'), ...data, createdAt: now, updatedAt: now };
    memPaymentOrders.unshift(record);
    return clonePlain(record);
  },

  async findPaymentOrderByOrderId(orderId) {
    const oid = String(orderId || '').trim();
    if (!oid) return null;
    if (usingMongo) {
      const doc = await PaymentOrderModel.findOne({ orderId: oid }).lean();
      return clonePlain(doc);
    }
    return clonePlain(memPaymentOrders.find((p) => p.orderId === oid) || null);
  },

  async updatePaymentOrderByOrderId(orderId, patch) {
    const oid = String(orderId || '').trim();
    if (!oid) return null;
    if (usingMongo) {
      const doc = await PaymentOrderModel.findOneAndUpdate(
        { orderId: oid },
        { $set: patch },
        { new: true }
      ).lean();
      return clonePlain(doc);
    }
    const idx = memPaymentOrders.findIndex((p) => p.orderId === oid);
    if (idx === -1) return null;
    memPaymentOrders[idx] = { ...memPaymentOrders[idx], ...patch, updatedAt: new Date().toISOString() };
    return clonePlain(memPaymentOrders[idx]);
  },

  async createFeedback(data) {
    if (usingMongo) {
      const doc = await FeedbackModel.create(data);
      return clonePlain(doc);
    }
    const now = new Date().toISOString();
    const record = { _id: newId('fb'), ...data, createdAt: now, updatedAt: now };
    memFeedbacks.unshift(record);
    return clonePlain(record);
  },

  async findFeedbackByUserId(userId) {
    const uid = String(userId || '');
    if (!uid) return null;
    if (usingMongo) {
      const doc = await FeedbackModel.findOne({ userId: uid }).lean();
      return clonePlain(doc);
    }
    return clonePlain(memFeedbacks.find((f) => f.userId === uid) || null);
  },

  async listFeedbacks() {
    if (usingMongo) {
      const docs = await FeedbackModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map(clonePlain);
    }
    return [...memFeedbacks]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(clonePlain);
  },

  async findUserByReferralCode(rawCode, projection = DEFAULT_USER_PROJECTION) {
    const clean = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) return null;
    if (usingMongo) {
      const q = UserModel.findOne({ referralCode: clean });
      if (projection) q.select(projection);
      const doc = await q.lean();
      return clonePlain(doc);
    }
    return clonePlain(
      memUsers.find((u) => String(u.referralCode || '').trim().toUpperCase() === clean) || null
    );
  },

  async generateUniqueReferralCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const bytes = crypto.randomBytes(6);
      let code = 'LS';
      for (let i = 0; i < 6; i += 1) {
        code += alphabet[bytes[i] % alphabet.length];
      }
      const existing = await this.findUserByReferralCode(code, '_id');
      if (!existing) return code;
    }
    return `LS${Date.now().toString(36).toUpperCase().slice(-6)}`;
  },

  async ensureUserReferralCode(user) {
    if (!user) return user;
    if (user.referralCode && String(user.referralCode).trim().length >= 4) {
      return user;
    }
    const code = await this.generateUniqueReferralCode();
    try {
      const updated = await this.updateUserById(user._id, { referralCode: code });
      return updated || { ...user, referralCode: code };
    } catch {
      const fresh = await this.findUserById(user._id);
      if (fresh?.referralCode) return fresh;
      const fallback = `LS${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const updated2 = await this.updateUserById(user._id, { referralCode: fallback });
      return updated2 || { ...user, referralCode: fallback };
    }
  },

  async syncUserRewardCreditCounts(userId) {
    const sid = String(userId || '');
    if (!sid) return null;
    const now = new Date();
    let activeCoupons = [];
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      activeCoupons = await ReferralWinnerModel.find({
        userId: sid,
        status: 'active',
        expiresAt: { $gt: now },
      })
        .select('discountPercent')
        .lean();
      const counts = {
        freeLaundryDayCredits: 0,
        referralDiscount50Credits: 0,
        referralDiscount25Credits: 0,
      };
      for (const c of activeCoupons) {
        const pct = Number(c.discountPercent || 0);
        if (pct === 100) counts.freeLaundryDayCredits += 1;
        else if (pct === 50) counts.referralDiscount50Credits += 1;
        else if (pct === 25) counts.referralDiscount25Credits += 1;
      }
      const doc = await UserModel.findByIdAndUpdate(sid, { $set: counts }, { new: true })
        .select(DEFAULT_USER_PROJECTION)
        .lean();
      return clonePlain(doc);
    }
    const idx = memUsers.findIndex((u) => u._id === sid);
    if (idx === -1) return null;
    activeCoupons = memReferralWinners.filter(
      (w) =>
        String(w.userId) === sid &&
        w.status === 'active' &&
        w.expiresAt &&
        new Date(w.expiresAt).getTime() > now.getTime()
    );
    const counts = {
      freeLaundryDayCredits: 0,
      referralDiscount50Credits: 0,
      referralDiscount25Credits: 0,
    };
    for (const c of activeCoupons) {
      const pct = Number(c.discountPercent || 0);
      if (pct === 100) counts.freeLaundryDayCredits += 1;
      else if (pct === 50) counts.referralDiscount50Credits += 1;
      else if (pct === 25) counts.referralDiscount25Credits += 1;
    }
    memUsers[idx] = { ...memUsers[idx], ...counts, updatedAt: new Date().toISOString() };
    return clonePlain(memUsers[idx]);
  },

  async expireOverdueRewardCoupons(onlyUserId = '') {
    const now = new Date();
    const nowMs = now.getTime();
    const targetUid = String(onlyUserId || '');
    const affectedUserIds = new Set();
    let expiredCount = 0;

    if (usingMongo) {
      // Backfill legacy ReferralWinner docs that were created before expiresAt/status existed
      const legacyFilter = {
        $or: [{ status: { $exists: false } }, { expiresAt: null }, { expiresAt: { $exists: false } }],
      };
      if (targetUid) legacyFilter.userId = targetUid;
      const legacyDocs = await ReferralWinnerModel.find(legacyFilter).sort({ awardedAt: -1 }).lean();
      if (legacyDocs.length > 0) {
        const legacyUserIds = [...new Set(legacyDocs.map((d) => String(d.userId || '')).filter(Boolean))];
        const users = await UserModel.find({ _id: { $in: legacyUserIds.filter((id) => mongoose.Types.ObjectId.isValid(id)) } })
          .select('_id freeLaundryDayCredits referralDiscount50Credits referralDiscount25Credits')
          .lean();
        const remainingMap = new Map(
          users.map((u) => [
            String(u._id),
            {
              100: Number(u.freeLaundryDayCredits || 0),
              50: Number(u.referralDiscount50Credits || 0),
              25: Number(u.referralDiscount25Credits || 0),
            },
          ])
        );
        for (const doc of legacyDocs) {
          const uid = String(doc.userId || '');
          const pct = Number(doc.discountPercent || (Number(doc.rank || 1) === 2 ? 50 : Number(doc.rank || 1) === 3 ? 25 : 100));
          const awardedAtDate = doc.awardedAt ? new Date(doc.awardedAt) : now;
          const expiresAt = doc.expiresAt
            ? new Date(doc.expiresAt)
            : new Date(awardedAtDate.getTime() + REWARD_COUPON_TTL_MS);
          const bucket = remainingMap.get(uid);
          let nextStatus = 'claimed';
          if (bucket && bucket[pct] > 0) {
            bucket[pct] -= 1;
            nextStatus = expiresAt.getTime() > nowMs ? 'active' : 'expired';
            if (nextStatus === 'expired') expiredCount += 1;
          }
          await ReferralWinnerModel.updateOne(
            { _id: doc._id },
            {
              $set: {
                expiresAt,
                status: doc.status || nextStatus,
                discountPercent: pct,
              },
            }
          );
          if (uid) affectedUserIds.add(uid);
        }
      }

      const expFilter = { status: 'active', expiresAt: { $lte: now } };
      if (targetUid) expFilter.userId = targetUid;
      const toExpire = await ReferralWinnerModel.find(expFilter).select('_id userId').lean();
      if (toExpire.length > 0) {
        const ids = toExpire.map((d) => d._id);
        await ReferralWinnerModel.updateMany({ _id: { $in: ids } }, { $set: { status: 'expired' } });
        expiredCount += toExpire.length;
        for (const d of toExpire) {
          if (d.userId) affectedUserIds.add(String(d.userId));
        }
      }
    } else {
      for (let i = 0; i < memReferralWinners.length; i++) {
        const w = memReferralWinners[i];
        if (targetUid && String(w.userId) !== targetUid) continue;
        if (!w.expiresAt) {
          const awMs = new Date(w.awardedAt || now).getTime();
          w.expiresAt = new Date(awMs + REWARD_COUPON_TTL_MS).toISOString();
        }
        if (!w.status) {
          w.status = new Date(w.expiresAt).getTime() > nowMs ? 'active' : 'expired';
          affectedUserIds.add(String(w.userId));
        }
        if (w.status === 'active' && new Date(w.expiresAt).getTime() <= nowMs) {
          memReferralWinners[i] = { ...w, status: 'expired' };
          expiredCount += 1;
          affectedUserIds.add(String(w.userId));
        }
      }
    }

    for (const uid of affectedUserIds) {
      await this.syncUserRewardCreditCounts(uid);
    }
    if (expiredCount > 0) {
      await cacheInvalidatePrefix('referrals:');
    }
    return { expiredCount, affectedUsers: [...affectedUserIds] };
  },

  async getActiveRewardCouponsForUser(userId) {
    const sid = String(userId || '');
    if (!sid) return [];
    await this.expireOverdueRewardCoupons(sid);
    const now = new Date();
    if (usingMongo) {
      const docs = await ReferralWinnerModel.find({
        userId: sid,
        status: 'active',
        expiresAt: { $gt: now },
      })
        .sort({ expiresAt: 1 })
        .lean();
      return docs.map(clonePlain);
    }
    return memReferralWinners
      .filter(
        (w) =>
          String(w.userId) === sid &&
          w.status === 'active' &&
          w.expiresAt &&
          new Date(w.expiresAt).getTime() > now.getTime()
      )
      .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime())
      .map(clonePlain);
  },

  async getAllActiveRewardCoupons() {
    await this.expireOverdueRewardCoupons();
    const now = new Date();
    if (usingMongo) {
      const docs = await ReferralWinnerModel.find({
        status: 'active',
        expiresAt: { $gt: now },
      })
        .sort({ expiresAt: 1 })
        .lean();
      return docs.map(clonePlain);
    }
    return memReferralWinners
      .filter(
        (w) =>
          w.status === 'active' &&
          w.expiresAt &&
          new Date(w.expiresAt).getTime() > now.getTime()
      )
      .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime())
      .map(clonePlain);
  },

  async markWinnerCouponReminded(couponId, dateIST = getTodayIST()) {
    const cid = String(couponId || '');
    if (!cid) return null;
    const now = new Date();
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(cid)) return null;
      const doc = await ReferralWinnerModel.findByIdAndUpdate(
        cid,
        {
          $set: { lastReminderSentAt: now, lastReminderDateIST: String(dateIST) },
          $inc: { reminderCount: 1 },
        },
        { new: true }
      ).lean();
      return clonePlain(doc);
    }
    const idx = memReferralWinners.findIndex((w) => String(w._id) === cid);
    if (idx === -1) return null;
    memReferralWinners[idx] = {
      ...memReferralWinners[idx],
      lastReminderSentAt: now.toISOString(),
      lastReminderDateIST: String(dateIST),
      reminderCount: Number(memReferralWinners[idx].reminderCount || 0) + 1,
    };
    return clonePlain(memReferralWinners[idx]);
  },

  async tryConsumeWinnerCouponByPercent(userId, discountPercent, bookingRef = '') {
    const sid = String(userId || '');
    const pct = Number(discountPercent || 0);
    if (!sid || ![100, 50, 25].includes(pct)) return null;
    await this.expireOverdueRewardCoupons(sid);
    const now = new Date();
    let claimedCoupon = null;

    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await ReferralWinnerModel.findOneAndUpdate(
        {
          userId: sid,
          discountPercent: pct,
          status: 'active',
          expiresAt: { $gt: now },
        },
        {
          $set: {
            status: 'claimed',
            claimedAt: now,
            claimedBookingId: String(bookingRef || ''),
          },
        },
        { new: true, sort: { expiresAt: 1 } }
      ).lean();
      claimedCoupon = clonePlain(doc);
    } else {
      const candidates = memReferralWinners
        .map((w, idx) => ({ w, idx }))
        .filter(
          ({ w }) =>
            String(w.userId) === sid &&
            Number(w.discountPercent || 0) === pct &&
            w.status === 'active' &&
            w.expiresAt &&
            new Date(w.expiresAt).getTime() > now.getTime()
        )
        .sort((a, b) => new Date(a.w.expiresAt).getTime() - new Date(b.w.expiresAt).getTime());
      if (candidates.length > 0) {
        const { idx } = candidates[0];
        memReferralWinners[idx] = {
          ...memReferralWinners[idx],
          status: 'claimed',
          claimedAt: now.toISOString(),
          claimedBookingId: String(bookingRef || ''),
        };
        claimedCoupon = clonePlain(memReferralWinners[idx]);
      }
    }

    if (!claimedCoupon) {
      // Ensure user credit counts are cleanly synced even if exhausted/expired
      await this.syncUserRewardCreditCounts(sid);
      return null;
    }

    const updatedUser = await this.syncUserRewardCreditCounts(sid);
    await cacheInvalidatePrefix('referrals:');
    if (updatedUser) {
      updatedUser._consumedCouponId = String(claimedCoupon._id);
    }
    return updatedUser;
  },

  async refundWinnerCouponByIdOrPercent(userId, discountPercent, couponId = '') {
    const sid = String(userId || '');
    const pct = Number(discountPercent || 0);
    const cid = String(couponId || '');
    if (!sid || ![100, 50, 25].includes(pct)) return null;
    const now = new Date();

    if (usingMongo) {
      if (cid && mongoose.Types.ObjectId.isValid(cid)) {
        const existing = await ReferralWinnerModel.findById(cid).lean();
        if (existing) {
          const stillValid = existing.expiresAt && new Date(existing.expiresAt).getTime() > now.getTime();
          await ReferralWinnerModel.updateOne(
            { _id: cid },
            {
              $set: {
                status: stillValid ? 'active' : 'expired',
                claimedAt: null,
                claimedBookingId: '',
              },
            }
          );
        }
      } else {
        const latestClaimed = await ReferralWinnerModel.findOne({
          userId: sid,
          discountPercent: pct,
          status: 'claimed',
          expiresAt: { $gt: now },
        })
          .sort({ claimedAt: -1 })
          .lean();
        if (latestClaimed) {
          await ReferralWinnerModel.updateOne(
            { _id: latestClaimed._id },
            { $set: { status: 'active', claimedAt: null, claimedBookingId: '' } }
          );
        }
      }
    } else {
      let targetIdx = -1;
      if (cid) {
        targetIdx = memReferralWinners.findIndex((w) => String(w._id) === cid);
      } else {
        const claimed = memReferralWinners
          .map((w, idx) => ({ w, idx }))
          .filter(
            ({ w }) =>
              String(w.userId) === sid &&
              Number(w.discountPercent || 0) === pct &&
              w.status === 'claimed' &&
              w.expiresAt &&
              new Date(w.expiresAt).getTime() > now.getTime()
          )
          .sort((a, b) => new Date(b.w.claimedAt || 0).getTime() - new Date(a.w.claimedAt || 0).getTime());
        if (claimed.length > 0) targetIdx = claimed[0].idx;
      }
      if (targetIdx !== -1) {
        const w = memReferralWinners[targetIdx];
        const stillValid = w.expiresAt && new Date(w.expiresAt).getTime() > now.getTime();
        memReferralWinners[targetIdx] = {
          ...w,
          status: stillValid ? 'active' : 'expired',
          claimedAt: null,
          claimedBookingId: '',
        };
      }
    }
    const updatedUser = await this.syncUserRewardCreditCounts(sid);
    await cacheInvalidatePrefix('referrals:');
    return updatedUser;
  },

  async tryConsumeFreeLaundryDayCredit(userId, bookingRef = '') {
    return this.tryConsumeWinnerCouponByPercent(userId, 100, bookingRef);
  },

  async refundFreeLaundryDayCredit(userId, couponId = '') {
    return this.refundWinnerCouponByIdOrPercent(userId, 100, couponId);
  },

  async tryConsumeReferralDiscountCredit(userId, discountPercent, bookingRef = '') {
    return this.tryConsumeWinnerCouponByPercent(userId, discountPercent, bookingRef);
  },

  async refundReferralDiscountCredit(userId, discountPercent, couponId = '') {
    return this.refundWinnerCouponByIdOrPercent(userId, discountPercent, couponId);
  },

  async grantReferralPodiumReward({ userId, round, rank = 1, qualifiedCount = 0, awardedBy = '' }) {
    const sid = String(userId || '');
    const user = await this.findUserById(sid);
    if (!user) return null;

    const cleanRank = [1, 2, 3].includes(Number(rank)) ? Number(rank) : 1;
    const creditField =
      cleanRank === 1
        ? 'freeLaundryDayCredits'
        : cleanRank === 2
        ? 'referralDiscount50Credits'
        : 'referralDiscount25Credits';
    const discountPercent = cleanRank === 1 ? 100 : cleanRank === 2 ? 50 : 25;
    const rewardLabel =
      cleanRank === 1 ? '1 Day FREE Laundry' : cleanRank === 2 ? '50% Discount' : '25% Discount';
    const awardedAt = new Date();
    const expiresAt = new Date(awardedAt.getTime() + REWARD_COUPON_TTL_MS);

    let updatedUser = null;
    if (usingMongo) {
      await ReferralWinnerModel.create({
        round: Number(round || 1),
        rank: cleanRank,
        discountPercent,
        rewardLabel,
        userId: sid,
        userName: user.name,
        userEmail: user.email,
        registrationNumber: user.registrationNumber || '',
        hostel: user.hostel || '',
        qualifiedCount: Number(qualifiedCount || 0),
        awardedBy: String(awardedBy || ''),
        awardedAt,
        expiresAt,
        status: 'active',
        claimedAt: null,
        claimedBookingId: '',
        lastReminderSentAt: null,
        lastReminderDateIST: '',
        reminderCount: 0,
      });
      await UserModel.findByIdAndUpdate(sid, { $inc: { freeLaundryWinsCount: 1, [creditField]: 1 } });
      updatedUser = await this.syncUserRewardCreditCounts(sid);
    } else {
      memReferralWinners.unshift({
        _id: newId('rw'),
        round: Number(round || 1),
        rank: cleanRank,
        discountPercent,
        rewardLabel,
        userId: sid,
        userName: user.name,
        userEmail: user.email,
        registrationNumber: user.registrationNumber || '',
        hostel: user.hostel || '',
        qualifiedCount: Number(qualifiedCount || 0),
        awardedBy: String(awardedBy || ''),
        awardedAt: awardedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        status: 'active',
        claimedAt: null,
        claimedBookingId: '',
        lastReminderSentAt: null,
        lastReminderDateIST: '',
        reminderCount: 0,
        createdAt: awardedAt.toISOString(),
      });
      const idx = memUsers.findIndex((u) => u._id === sid);
      if (idx !== -1) {
        memUsers[idx] = {
          ...memUsers[idx],
          freeLaundryWinsCount: Number(memUsers[idx].freeLaundryWinsCount || 0) + 1,
          updatedAt: new Date().toISOString(),
        };
      }
      updatedUser = await this.syncUserRewardCreditCounts(sid);
    }
    if (updatedUser) {
      updatedUser._grantedCouponExpiresAt = expiresAt.toISOString();
    }
    await cacheInvalidatePrefix('referrals:');
    return updatedUser;
  },

  async grantFreeLaundryDayReward({ userId, round, rank = 1, qualifiedCount = 0, awardedBy = '' }) {
    return this.grantReferralPodiumReward({ userId, round, rank, qualifiedCount, awardedBy });
  },

  async countFirstBookingOfferUses() {
    if (usingMongo) {
      return BookingModel.countDocuments({
        status: { $ne: 'cancelled' },
        paymentStatus: 'PAID',
        freeClothes: { $gt: 0 },
        isFreeDayReward: { $ne: true },
        $or: [{ couponCode: '' }, { couponCode: { $exists: false } }],
      });
    }
    return memBookings.filter(
      (b) =>
        b.status !== 'cancelled' &&
        b.paymentStatus === 'PAID' &&
        Number(b.freeClothes || 0) > 0 &&
        !b.isFreeDayReward &&
        !b.couponCode
    ).length;
  },

  async getFirstBookingOfferStatus(settings = null) {
    const cfg = settings || (await this.getSettings());
    const active = cfg.firstBookingOfferActive !== false;
    const limit = Math.max(0, Math.floor(Number(cfg.firstBookingOfferLimit || 0)));
    const usedCount = await this.countFirstBookingOfferUses();
    const limitReached = limit > 0 && usedCount >= limit;
    const remaining = limit > 0 ? Math.max(0, limit - usedCount) : null;
    return {
      active,
      limit,
      usedCount,
      remaining,
      limitReached,
      available: active && !limitReached,
    };
  },

  async listDiscountCoupons() {
    if (usingMongo) {
      const docs = await DiscountCouponModel.find({}).sort({ createdAt: -1 }).lean();
      return docs.map(clonePlain);
    }
    return [...memDiscountCoupons]
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      .map(clonePlain);
  },

  async findDiscountCouponById(id) {
    const sid = String(id || '');
    if (!sid) return null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await DiscountCouponModel.findById(sid).lean();
      return clonePlain(doc);
    }
    const found = memDiscountCoupons.find((c) => String(c._id) === sid);
    return found ? clonePlain(found) : null;
  },

  async findDiscountCouponByCode(code) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) return null;
    if (usingMongo) {
      const doc = await DiscountCouponModel.findOne({ code: cleanCode }).lean();
      return clonePlain(doc);
    }
    const found = memDiscountCoupons.find((c) => String(c.code).toUpperCase() === cleanCode);
    return found ? clonePlain(found) : null;
  },

  async createDiscountCoupon(data) {
    const cleanCode = String(data.code || '').trim().toUpperCase();
    const docData = {
      code: cleanCode,
      label: String(data.label || '').trim(),
      discountType: data.discountType,
      discountValue: Number(data.discountValue),
      minClothes: Math.max(1, Math.min(9, Math.floor(Number(data.minClothes || 1)))),
      minAmount: Math.max(0, Number(data.minAmount || 0)),
      maxUses: Math.max(1, Math.floor(Number(data.maxUses))),
      usedCount: 0,
      usedByUserIds: [],
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      active: data.active !== false,
      createdBy: String(data.createdBy || ''),
    };
    if (usingMongo) {
      const doc = await DiscountCouponModel.create(docData);
      return clonePlain(doc);
    }
    if (memDiscountCoupons.some((c) => String(c.code).toUpperCase() === cleanCode)) {
      const err = new Error(`Coupon code "${cleanCode}" already exists.`);
      err.code = 11000;
      throw err;
    }
    const item = {
      _id: newId('cpn'),
      ...docData,
      expiresAt: docData.expiresAt ? docData.expiresAt.toISOString() : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    memDiscountCoupons.unshift(item);
    return clonePlain(item);
  },

  async updateDiscountCouponById(id, patch) {
    const sid = String(id || '');
    if (!sid) return null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await DiscountCouponModel.findByIdAndUpdate(sid, { $set: patch }, { new: true }).lean();
      return clonePlain(doc);
    }
    const idx = memDiscountCoupons.findIndex((c) => String(c._id) === sid);
    if (idx === -1) return null;
    memDiscountCoupons[idx] = {
      ...memDiscountCoupons[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return clonePlain(memDiscountCoupons[idx]);
  },

  async deleteDiscountCouponById(id) {
    const sid = String(id || '');
    if (!sid) return false;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return false;
      const res = await DiscountCouponModel.deleteOne({ _id: sid });
      return res.deletedCount > 0;
    }
    const idx = memDiscountCoupons.findIndex((c) => String(c._id) === sid);
    if (idx === -1) return false;
    memDiscountCoupons.splice(idx, 1);
    return true;
  },

  async validateDiscountCoupon({ code, userId, clothCount }) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) return { ok: false, status: 400, error: 'Please enter a coupon code.' };
    const coupon = await this.findDiscountCouponByCode(cleanCode);
    if (!coupon) return { ok: false, status: 404, error: `Coupon "${cleanCode}" not found.` };
    if (!coupon.active) {
      return { ok: false, status: 400, error: `Coupon "${cleanCode}" is currently paused.` };
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= Date.now()) {
      return { ok: false, status: 400, error: `Coupon "${cleanCode}" has expired.` };
    }
    const maxUses = Math.max(1, Number(coupon.maxUses || 1));
    const usedCount = Number(coupon.usedCount || 0);
    if (usedCount >= maxUses) {
      return {
        ok: false,
        status: 409,
        error: `Coupon "${cleanCode}" has reached its limit (${usedCount}/${maxUses} members) and no longer works.`,
      };
    }
    const uid = String(userId || '');
    if (uid && Array.isArray(coupon.usedByUserIds) && coupon.usedByUserIds.includes(uid)) {
      return { ok: false, status: 409, error: `You have already used coupon "${cleanCode}".` };
    }
    const minClothes = Math.max(1, Number(coupon.minClothes || 1));
    if (clothCount !== undefined && Number(clothCount) < minClothes) {
      return {
        ok: false,
        status: 400,
        error: `Coupon "${cleanCode}" requires at least ${minClothes} cloth(es).`,
      };
    }
    const minAmount = Math.max(0, Number(coupon.minAmount || 0));
    if (clothCount !== undefined && minAmount > 0) {
      const subtotal = Number(clothCount) * 10;
      if (subtotal + 0.001 < minAmount) {
        return {
          ok: false,
          status: 400,
          error: `Coupon "${cleanCode}" requires a minimum order price of ₹${minAmount} (currently ₹${subtotal}).`,
        };
      }
    }
    return {
      ok: true,
      coupon: {
        ...coupon,
        remainingUses: Math.max(0, maxUses - usedCount),
      },
    };
  },

  async tryConsumeDiscountCoupon(code, userId) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const uid = String(userId || '');
    if (!cleanCode || !uid) return null;
    const now = new Date();
    if (usingMongo) {
      const doc = await DiscountCouponModel.findOneAndUpdate(
        {
          code: cleanCode,
          active: true,
          $expr: { $lt: ['$usedCount', '$maxUses'] },
          usedByUserIds: { $ne: uid },
          $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        },
        {
          $inc: { usedCount: 1 },
          $addToSet: { usedByUserIds: uid },
        },
        { new: true }
      ).lean();
      return clonePlain(doc);
    }
    const idx = memDiscountCoupons.findIndex((c) => {
      if (String(c.code).toUpperCase() !== cleanCode) return false;
      if (!c.active) return false;
      if (c.expiresAt && new Date(c.expiresAt).getTime() <= now.getTime()) return false;
      if (Number(c.usedCount || 0) >= Number(c.maxUses || 1)) return false;
      if (Array.isArray(c.usedByUserIds) && c.usedByUserIds.includes(uid)) return false;
      return true;
    });
    if (idx === -1) return null;
    const current = memDiscountCoupons[idx];
    memDiscountCoupons[idx] = {
      ...current,
      usedCount: Number(current.usedCount || 0) + 1,
      usedByUserIds: [...(current.usedByUserIds || []), uid],
      updatedAt: new Date().toISOString(),
    };
    return clonePlain(memDiscountCoupons[idx]);
  },

  async refundDiscountCoupon(code, userId) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const uid = String(userId || '');
    if (!cleanCode || !uid) return null;
    if (usingMongo) {
      const existing = await DiscountCouponModel.findOne({ code: cleanCode, usedByUserIds: uid }).lean();
      if (!existing) return null;
      const doc = await DiscountCouponModel.findOneAndUpdate(
        { _id: existing._id, usedCount: { $gt: 0 } },
        {
          $inc: { usedCount: -1 },
          $pull: { usedByUserIds: uid },
        },
        { new: true }
      ).lean();
      return clonePlain(doc);
    }
    const idx = memDiscountCoupons.findIndex(
      (c) => String(c.code).toUpperCase() === cleanCode && Array.isArray(c.usedByUserIds) && c.usedByUserIds.includes(uid)
    );
    if (idx === -1) return null;
    const current = memDiscountCoupons[idx];
    memDiscountCoupons[idx] = {
      ...current,
      usedCount: Math.max(0, Number(current.usedCount || 0) - 1),
      usedByUserIds: current.usedByUserIds.filter((x) => x !== uid),
      updatedAt: new Date().toISOString(),
    };
    return clonePlain(memDiscountCoupons[idx]);
  },

  async recordQualifiedReferral({ referrerId, referredUserId, bookingId, round = 1 }) {
    const refId = String(referrerId || '');
    const childId = String(referredUserId || '');
    const bkId = String(bookingId || '');
    if (!refId || !childId || !bkId || refId === childId) return null;

    if (usingMongo) {
      const existing = await ReferralEventModel.findOne({
        referredUserId: childId,
        status: 'qualified',
      }).lean();
      if (existing) return null;

      const ev = await ReferralEventModel.create({
        referrerId: refId,
        referredUserId: childId,
        bookingId: bkId,
        round: Number(round || 1),
        status: 'qualified',
      });
      await UserModel.findByIdAndUpdate(childId, {
        $set: {
          referralQualified: true,
          referralQualifiedAt: new Date(),
          referralQualifiedBookingId: bkId,
        },
      });
      await cacheInvalidatePrefix('referrals:');
      return clonePlain(ev);
    }

    if (memReferralEvents.some((e) => e.referredUserId === childId && e.status === 'qualified')) {
      return null;
    }
    const now = new Date().toISOString();
    const record = {
      _id: newId('ref'),
      referrerId: refId,
      referredUserId: childId,
      bookingId: bkId,
      round: Number(round || 1),
      status: 'qualified',
      createdAt: now,
      updatedAt: now,
    };
    memReferralEvents.unshift(record);
    const childIdx = memUsers.findIndex((u) => u._id === childId);
    if (childIdx !== -1) {
      memUsers[childIdx] = {
        ...memUsers[childIdx],
        referralQualified: true,
        referralQualifiedAt: now,
        referralQualifiedBookingId: bkId,
      };
    }
    await cacheInvalidatePrefix('referrals:');
    return clonePlain(record);
  },

  async cancelQualifiedReferralByBookingId(bookingId) {
    const bkId = String(bookingId || '');
    if (!bkId) return false;
    let changed = false;
    if (usingMongo) {
      const ev = await ReferralEventModel.findOneAndUpdate(
        { bookingId: bkId, status: 'qualified' },
        { $set: { status: 'cancelled' } },
        { new: true }
      ).lean();
      if (ev) {
        changed = true;
        await UserModel.findByIdAndUpdate(ev.referredUserId, {
          $set: { referralQualified: false, referralQualifiedAt: null, referralQualifiedBookingId: '' },
        });
      }
    } else {
      for (let i = 0; i < memReferralEvents.length; i += 1) {
        if (memReferralEvents[i].bookingId === bkId && memReferralEvents[i].status === 'qualified') {
          memReferralEvents[i] = { ...memReferralEvents[i], status: 'cancelled', updatedAt: new Date().toISOString() };
          changed = true;
          const childIdx = memUsers.findIndex((u) => u._id === memReferralEvents[i].referredUserId);
          if (childIdx !== -1) {
            memUsers[childIdx] = {
              ...memUsers[childIdx],
              referralQualified: false,
              referralQualifiedAt: null,
              referralQualifiedBookingId: '',
            };
          }
        }
      }
    }
    if (changed) await cacheInvalidatePrefix('referrals:');
    return changed;
  },

  async getReferralRoundSnapshot(round) {
    const targetRound = Number(round || 1);
    await this.expireOverdueRewardCoupons();
    let events = [];
    let allReferredUsers = [];
    let winners = [];
    let allNonAdminUsers = [];

    if (usingMongo) {
      [events, allReferredUsers, winners, allNonAdminUsers] = await Promise.all([
        ReferralEventModel.find({ round: targetRound, status: 'qualified' }).lean(),
        UserModel.find({
          referredBy: { $ne: '' },
          isBanned: { $ne: true },
        })
          .select('_id name email registrationNumber hostel isCardHolder referredBy referralQualified referralQualifiedAt referralQualifiedBookingId createdAt')
          .lean(),
        ReferralWinnerModel.find({}).sort({ round: -1, rank: 1, awardedAt: -1 }).limit(30).lean(),
        UserModel.find({ isAdmin: { $ne: true }, isBanned: { $ne: true } })
          .select('_id name email registrationNumber hostel isCardHolder referralCode referredBy referralQualifiedBookingId freeLaundryDayCredits referralDiscount50Credits referralDiscount25Credits freeLaundryWinsCount')
          .lean(),
      ]);
    } else {
      events = memReferralEvents.filter((e) => Number(e.round) === targetRound && e.status === 'qualified');
      allReferredUsers = memUsers.filter((u) => u.referredBy && !u.isBanned);
      winners = [...memReferralWinners].sort(
        (a, b) => Number(b.round) - Number(a.round) || Number(a.rank || 1) - Number(b.rank || 1)
      );
      allNonAdminUsers = memUsers.filter((u) => !u.isAdmin && !u.isBanned);
    }

    const userMap = new Map(allNonAdminUsers.map((u) => [String(u._id), clonePlain(u)]));
    const qualifiedInRoundByChild = new Set(events.map((e) => String(e.referredUserId || '')));
    const statsByReferrer = new Map();
    const allReferralsByReferrer = new Map();

    const ensureEntry = (uid) => {
      if (!statsByReferrer.has(uid)) {
        statsByReferrer.set(uid, {
          userId: uid,
          qualifiedCount: 0,
          pendingCount: 0,
          lastQualifiedAt: null,
          referrals: [],
        });
      }
      return statsByReferrer.get(uid);
    };

    for (const ev of events) {
      const uid = String(ev.referrerId || '');
      if (!uid || !userMap.has(uid)) continue;
      const entry = ensureEntry(uid);
      entry.qualifiedCount += 1;
      const evTime = new Date(ev.createdAt || 0).getTime();
      if (!entry.lastQualifiedAt || evTime > entry.lastQualifiedAt) {
        entry.lastQualifiedAt = evTime;
      }
      const child = userMap.get(String(ev.referredUserId || ''));
      if (child) {
        const qualType = String(ev.bookingId || child.referralQualifiedBookingId || '').startsWith('card_holder_upload:')
          ? 'first_slot_upload'
          : 'first_booking';
        entry.referrals.push({
          userId: String(child._id),
          name: child.name,
          email: child.email || '',
          registrationNumber: child.registrationNumber || '',
          hostel: child.hostel || '',
          isCardHolder: Boolean(child.isCardHolder),
          qualified: true,
          qualificationType: qualType,
          qualifiedAt: child.referralQualifiedAt || ev.createdAt || null,
          joinedAt: child.createdAt || null,
        });
      }
    }

    for (const ru of allReferredUsers) {
      const uid = String(ru.referredBy || '');
      if (!uid || !userMap.has(uid)) continue;
      const childId = String(ru._id);
      const qualType = ru.referralQualified
        ? String(ru.referralQualifiedBookingId || '').startsWith('card_holder_upload:')
          ? 'first_slot_upload'
          : 'first_booking'
        : '';
      if (!allReferralsByReferrer.has(uid)) {
        allReferralsByReferrer.set(uid, []);
      }
      allReferralsByReferrer.get(uid).push({
        userId: childId,
        name: ru.name,
        email: ru.email || '',
        registrationNumber: ru.registrationNumber || '',
        hostel: ru.hostel || '',
        isCardHolder: Boolean(ru.isCardHolder),
        qualified: Boolean(ru.referralQualified),
        qualificationType: qualType,
        qualifiedAt: ru.referralQualifiedAt || null,
        joinedAt: ru.createdAt || null,
      });

      if (!ru.referralQualified && !qualifiedInRoundByChild.has(childId)) {
        const entry = ensureEntry(uid);
        entry.pendingCount += 1;
        entry.referrals.push({
          userId: childId,
          name: ru.name,
          email: ru.email || '',
          registrationNumber: ru.registrationNumber || '',
          hostel: ru.hostel || '',
          isCardHolder: Boolean(ru.isCardHolder),
          qualified: false,
          qualificationType: '',
          qualifiedAt: null,
          joinedAt: ru.createdAt || null,
        });
      }
    }

    const rows = [];
    for (const [uid, st] of statsByReferrer.entries()) {
      const u = userMap.get(uid);
      if (!u) continue;
      if (st.qualifiedCount === 0 && st.pendingCount === 0) continue;
      rows.push({
        userId: uid,
        name: u.name,
        email: u.email,
        registrationNumber: u.registrationNumber || '',
        hostel: u.hostel,
        isCardHolder: Boolean(u.isCardHolder),
        referralCode: u.referralCode || '',
        freeLaundryDayCredits: Number(u.freeLaundryDayCredits || 0),
        referralDiscount50Credits: Number(u.referralDiscount50Credits || 0),
        referralDiscount25Credits: Number(u.referralDiscount25Credits || 0),
        freeLaundryWinsCount: Number(u.freeLaundryWinsCount || 0),
        qualifiedCount: st.qualifiedCount,
        pendingCount: st.pendingCount,
        lastQualifiedAt: st.lastQualifiedAt,
        referrals: st.referrals,
      });
    }

    rows.sort((a, b) => {
      if (b.qualifiedCount !== a.qualifiedCount) return b.qualifiedCount - a.qualifiedCount;
      if (a.lastQualifiedAt && b.lastQualifiedAt && a.lastQualifiedAt !== b.lastQualifiedAt) {
        return a.lastQualifiedAt - b.lastQualifiedAt;
      }
      if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount;
      return String(a.name).localeCompare(String(b.name));
    });

    const ranked = rows.map((row, index) => ({
      ...row,
      rank: index + 1,
    }));

    const allTimeReferrers = [];
    for (const [uid, refs] of allReferralsByReferrer.entries()) {
      const u = userMap.get(uid);
      if (!u || refs.length === 0) continue;
      allTimeReferrers.push({
        userId: uid,
        name: u.name,
        email: u.email,
        registrationNumber: u.registrationNumber || '',
        hostel: u.hostel,
        referralCode: u.referralCode || '',
        qualifiedCount: refs.filter((r) => r.qualified).length,
        pendingCount: refs.filter((r) => !r.qualified).length,
        referrals: refs,
      });
    }
    allTimeReferrers.sort((a, b) => b.qualifiedCount - a.qualifiedCount || b.pendingCount - a.pendingCount);

    const creditHolders = allNonAdminUsers
      .filter(
        (u) =>
          Number(u.freeLaundryDayCredits || 0) > 0 ||
          Number(u.referralDiscount50Credits || 0) > 0 ||
          Number(u.referralDiscount25Credits || 0) > 0
      )
      .map((u) => ({
        userId: String(u._id),
        name: u.name,
        email: u.email,
        registrationNumber: u.registrationNumber || '',
        hostel: u.hostel,
        freeLaundryDayCredits: Number(u.freeLaundryDayCredits || 0),
        referralDiscount50Credits: Number(u.referralDiscount50Credits || 0),
        referralDiscount25Credits: Number(u.referralDiscount25Credits || 0),
        freeLaundryWinsCount: Number(u.freeLaundryWinsCount || 0),
      }));

    const nowMs = Date.now();
    const normalizedWinners = winners.map((w) => {
      const p = clonePlain(w);
      return {
        ...p,
        status: p.status || (p.expiresAt && new Date(p.expiresAt).getTime() <= nowMs ? 'expired' : 'active'),
        expiresAt: p.expiresAt || null,
        reminderCount: Number(p.reminderCount || 0),
        lastReminderDateIST: p.lastReminderDateIST || '',
        lastReminderSentAt: p.lastReminderSentAt || null,
        claimedAt: p.claimedAt || null,
      };
    });
    const activeCoupons = normalizedWinners
      .filter((w) => w.status === 'active' && w.expiresAt && new Date(w.expiresAt).getTime() > nowMs)
      .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime());

    return {
      round: targetRound,
      totalQualifiedThisRound: events.length,
      leaderboard: ranked,
      allTimeReferrers,
      winners: normalizedWinners,
      activeCoupons,
      creditHolders,
    };
  },

  async getUserReferralDetails(userId, round = 1) {
    const uid = String(userId || '');
    if (!uid) {
      return {
        referredByName: '',
        qualifiedCount: 0,
        allTimeQualifiedCount: 0,
        pendingReferrals: [],
        qualifiedReferrals: [],
      };
    }
    const targetRound = Number(round || 1);

    let selfUser = null;
    let allEvents = [];
    let pendingUsers = [];
    let qualifiedUsers = [];
    if (usingMongo) {
      [selfUser, allEvents, pendingUsers, qualifiedUsers] = await Promise.all([
        UserModel.findById(uid).select('referredBy').lean(),
        ReferralEventModel.find({ referrerId: uid, status: 'qualified' }).sort({ createdAt: -1 }).lean(),
        UserModel.find({ referredBy: uid, referralQualified: { $ne: true }, isBanned: { $ne: true } })
          .select('_id name hostel createdAt')
          .sort({ createdAt: -1 })
          .lean(),
        UserModel.find({ referredBy: uid, referralQualified: true, isBanned: { $ne: true } })
          .select('_id name hostel referralQualifiedAt')
          .sort({ referralQualifiedAt: -1 })
          .lean(),
      ]);
    } else {
      selfUser = memUsers.find((u) => u._id === uid) || null;
      allEvents = memReferralEvents
        .filter((e) => e.referrerId === uid && e.status === 'qualified')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      pendingUsers = memUsers
        .filter((u) => u.referredBy === uid && !u.referralQualified && !u.isBanned)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      qualifiedUsers = memUsers
        .filter((u) => u.referredBy === uid && u.referralQualified && !u.isBanned)
        .sort((a, b) => new Date(b.referralQualifiedAt || 0) - new Date(a.referralQualifiedAt || 0));
    }

    let referredByName = '';
    if (selfUser?.referredBy) {
      const parentUser = await this.findUserById(selfUser.referredBy, 'name');
      referredByName = parentUser?.name || '';
    }

    const roundEvents = allEvents.filter((e) => Number(e.round) === targetRound);
    return {
      referredByName,
      qualifiedCount: roundEvents.length,
      allTimeQualifiedCount: allEvents.length,
      pendingReferrals: pendingUsers.map((u) => ({
        name: u.name,
        hostel: u.hostel,
        joinedAt: u.createdAt,
      })),
      qualifiedReferrals: qualifiedUsers.map((u) => ({
        name: u.name,
        hostel: u.hostel,
        qualifiedAt: u.referralQualifiedAt || u.createdAt,
      })),
    };
  },
};

export async function seedInitialUsers() {
  // Never overwrite or reset existing DB settings or users! Check-first only.
  await db.getSettings();

  const todayIST = getTodayIST();
  const demoPassHash = await bcrypt.hash('demo123', 10);

  const testRequester = {
    email: 'demo.requester@test.com',
    passwordHash: demoPassHash,
    name: 'Test Requester',
    registrationNumber: '12200001',
    roomNumber: 'B-204',
    mobileNumber: '9876543210',
    hostel: 'BH-1',
    isCardHolder: false,
    isAdmin: false,
    isBanned: false,
    isVerified: true,
    isAvailable: false,
    depositDays: [],
    depositDaysLocked: false,
    laundryCardNumber: '',
    selfClothesToday: 0,
    selfClothesDate: todayIST,
    selfClothesLockedDate: '',
    needsAnnualUpdate: false,
    idCardPhoto: SAMPLE_ID_PHOTO,
  };

  // Check-first write: never use upsert or drop collections
  const existing = await db.findUserByEmail(testRequester.email);
  if (!existing) {
    await db.createUser(testRequester);
  }
}

export async function initDatabase() {
  await initCache(env.redisUrl);

  if (env.mongodbUri) {
    try {
      await mongoose.connect(env.mongodbUri, {
        maxPoolSize: 20,
        minPoolSize: 2,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 20000,
        heartbeatFrequencyMS: 10000,
      });
      usingMongo = true;
      console.log('Connected to MongoDB Atlas (pooled connections, persistent mode).');
    } catch (err) {
      console.warn('MongoDB connection failed; falling back to in-memory store:', err.message);
      usingMongo = false;
    }
  } else {
    usingMongo = false;
    console.log('MONGODB_URI not set — running with automatic in-memory fallback store.');
  }

  await seedInitialUsers();
  await db.expireOverdueRewardCoupons().catch((err) => {
    console.warn('[COUPONS] Startup expiry sync warning:', err?.message || err);
  });
}
