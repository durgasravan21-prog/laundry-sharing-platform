import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  DEFAULT_FEE_SETTINGS,
  LPU_HOSTELS,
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
  FeedbackModel,
  PaymentOrderModel,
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
    ...settingsObj,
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
}
