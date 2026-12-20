import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  ADMIN_EMAIL,
  env,
  getSecondWeekdayIST,
  getTodayIST,
  getWeekdayIST,
} from '../config/env.js';
import { BookingModel, UserModel } from './models.js';

let usingMongo = false;

const memUsers = [];
const memBookings = [];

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
  'Rohan Verma • 12219842',
  'Hostel BH-3 • Room D-209',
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

export const db = {
  isMongo() {
    return usingMongo;
  },

  async findUserByEmail(email) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized) return null;
    if (usingMongo) {
      const doc = await UserModel.findOne({ email: normalized });
      return clonePlain(doc);
    }
    return clonePlain(memUsers.find((u) => u.email === normalized) || null);
  },

  async findUserById(id) {
    const sid = String(id || '');
    if (!sid) return null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await UserModel.findById(sid);
      return clonePlain(doc);
    }
    return clonePlain(memUsers.find((u) => u._id === sid) || null);
  },

  async listUsers(filter = {}) {
    if (usingMongo) {
      const docs = await UserModel.find(filter).sort({ createdAt: -1 });
      return docs.map(clonePlain);
    }
    return memUsers
      .filter((u) =>
        Object.entries(filter).every(([k, v]) => {
          if (typeof v === 'object' && v !== null && '$ne' in v) return u[k] !== v.$ne;
          return u[k] === v;
        })
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(clonePlain);
  },

  async createUser(data) {
    const normalizedEmail = String(data.email || '').trim().toLowerCase();
    const existing = await this.findUserByEmail(normalizedEmail);
    if (existing) {
      const err = new Error('An account with this email already exists.');
      err.status = 409;
      throw err;
    }

    if (usingMongo) {
      const doc = await UserModel.create({ ...data, email: normalizedEmail });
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
      isAvailable: false,
      depositDays: [],
      depositDaysLocked: false,
      laundryCardNumber: '',
      selfClothesToday: 0,
      selfClothesDate: '',
      selfClothesLockedDate: '',
      reportCount: 0,
      idCardPhoto: '',
      ...data,
      email: normalizedEmail,
      createdAt: now,
      updatedAt: now,
    };
    memUsers.unshift(record);
    return clonePlain(record);
  },

  async updateUserById(id, patch) {
    const sid = String(id || '');
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await UserModel.findByIdAndUpdate(sid, { $set: patch }, { new: true, runValidators: true });
      return clonePlain(doc);
    }
    const idx = memUsers.findIndex((u) => u._id === sid);
    if (idx === -1) return null;
    memUsers[idx] = { ...memUsers[idx], ...patch, updatedAt: new Date().toISOString() };
    return clonePlain(memUsers[idx]);
  },

  async deleteUserById(id) {
    const sid = String(id || '');
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return false;
      const res = await UserModel.findByIdAndDelete(sid);
      return Boolean(res);
    }
    const idx = memUsers.findIndex((u) => u._id === sid);
    if (idx === -1) return false;
    memUsers.splice(idx, 1);
    return true;
  },

  async createBooking(data) {
    if (usingMongo) {
      const doc = await BookingModel.create(data);
      return clonePlain(doc);
    }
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
      ...data,
      createdAt: data.createdAt || now,
      updatedAt: now,
    };
    memBookings.unshift(record);
    return clonePlain(record);
  },

  async findBookingById(id) {
    const sid = String(id || '');
    if (!sid) return null;
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await BookingModel.findById(sid);
      return clonePlain(doc);
    }
    return clonePlain(memBookings.find((b) => b._id === sid) || null);
  },

  async findBookingByOrderId(orderId) {
    const oid = String(orderId || '').trim();
    if (!oid) return null;
    if (usingMongo) {
      const doc = await BookingModel.findOne({ paymentOrderId: oid });
      return clonePlain(doc);
    }
    return clonePlain(memBookings.find((b) => b.paymentOrderId === oid) || null);
  },

  async listBookings(filter = {}) {
    if (usingMongo) {
      const docs = await BookingModel.find(filter).sort({ createdAt: -1 });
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

  async updateBookingById(id, patch) {
    const sid = String(id || '');
    if (usingMongo) {
      if (!mongoose.Types.ObjectId.isValid(sid)) return null;
      const doc = await BookingModel.findByIdAndUpdate(sid, { $set: patch }, { new: true, runValidators: true });
      return clonePlain(doc);
    }
    const idx = memBookings.findIndex((b) => b._id === sid);
    if (idx === -1) return null;
    memBookings[idx] = { ...memBookings[idx], ...patch, updatedAt: new Date().toISOString() };
    return clonePlain(memBookings[idx]);
  },

  async countBookings() {
    if (usingMongo) {
      return BookingModel.countDocuments();
    }
    return memBookings.length;
  },
};

export async function seedInitialUsers() {
  const todayIST = getTodayIST();
  const todayDay = getWeekdayIST();
  const secondDay = getSecondWeekdayIST(3);
  const thirdDay = getSecondWeekdayIST(2);
  const otherDayA = getSecondWeekdayIST(1);
  const otherDayB = getSecondWeekdayIST(4);

  const demoPassHash = await bcrypt.hash('demo123', 10);

  const seeds = [
    {
      email: 'demo.requester@test.com',
      passwordHash: demoPassHash,
      name: 'Demo Requester',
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
      idCardPhoto: SAMPLE_ID_PHOTO,
    },
    {
      email: 'demo.cardholder@test.com',
      passwordHash: demoPassHash,
      name: 'Demo Card Holder',
      registrationNumber: '12200002',
      roomNumber: 'B-310',
      mobileNumber: '9876543211',
      hostel: 'BH-1',
      isCardHolder: true,
      isAdmin: false,
      isBanned: false,
      isVerified: true,
      isAvailable: true,
      depositDays: [todayDay, secondDay],
      depositDaysLocked: true,
      laundryCardNumber: 'LPU-LC-90210',
      selfClothesToday: 3,
      selfClothesDate: todayIST,
      selfClothesLockedDate: '',
      idCardPhoto: SAMPLE_ID_PHOTO,
    },
    {
      email: 'kabir.verma@lpu.in',
      passwordHash: demoPassHash,
      name: 'Kabir Verma',
      registrationNumber: '12209112',
      roomNumber: 'A-405',
      mobileNumber: '9815500789',
      hostel: 'BH-1',
      isCardHolder: true,
      isAdmin: false,
      isBanned: false,
      isVerified: true,
      isAvailable: true,
      depositDays: [todayDay, thirdDay],
      depositDaysLocked: true,
      laundryCardNumber: 'LPU-LC-55209',
      selfClothesToday: 2,
      selfClothesDate: todayIST,
      selfClothesLockedDate: todayIST,
      idCardPhoto: SAMPLE_ID_PHOTO,
    },
    {
      email: 'aarav.mehta@lpu.in',
      passwordHash: demoPassHash,
      name: 'Aarav Mehta',
      registrationNumber: '12208415',
      roomNumber: 'C-512',
      mobileNumber: '9815500123',
      hostel: 'BH-4',
      isCardHolder: true,
      isAdmin: false,
      isBanned: false,
      isVerified: true,
      isAvailable: true,
      depositDays: [todayDay, thirdDay],
      depositDaysLocked: true,
      laundryCardNumber: 'LPU-LC-44108',
      selfClothesToday: 2,
      selfClothesDate: todayIST,
      selfClothesLockedDate: todayIST,
      idCardPhoto: SAMPLE_ID_PHOTO,
    },
    {
      email: 'priya.sharma@lpu.in',
      passwordHash: demoPassHash,
      name: 'Priya Sharma',
      registrationNumber: '12211044',
      roomNumber: 'A-118',
      mobileNumber: '9815500456',
      hostel: 'GH-2',
      isCardHolder: true,
      isAdmin: false,
      isBanned: false,
      isVerified: true,
      isAvailable: true,
      depositDays: [otherDayA, otherDayB],
      depositDaysLocked: true,
      laundryCardNumber: 'LPU-LC-77301',
      selfClothesToday: 0,
      selfClothesDate: todayIST,
      selfClothesLockedDate: '',
      idCardPhoto: SAMPLE_ID_PHOTO,
    },
    {
      email: 'rohan.verma@lpu.in',
      passwordHash: demoPassHash,
      name: 'Rohan Verma',
      registrationNumber: '12219842',
      roomNumber: 'D-209',
      mobileNumber: '9872211099',
      hostel: 'BH-3',
      isCardHolder: true,
      isAdmin: false,
      isBanned: false,
      isVerified: false,
      isAvailable: true,
      depositDays: [todayDay, secondDay],
      depositDaysLocked: true,
      laundryCardNumber: 'LPU-LC-61920',
      selfClothesToday: 0,
      selfClothesDate: todayIST,
      selfClothesLockedDate: '',
      idCardPhoto: SAMPLE_ID_PHOTO,
    },
    {
      email: ADMIN_EMAIL,
      passwordHash: demoPassHash,
      name: 'Durga Sravan (Admin)',
      registrationNumber: 'ADMIN-LPU',
      roomNumber: 'HQ-01',
      mobileNumber: '9000000001',
      hostel: 'BH-1',
      isCardHolder: false,
      isAdmin: true,
      isBanned: false,
      isVerified: true,
      isAvailable: false,
      depositDays: [],
      depositDaysLocked: false,
      laundryCardNumber: '',
      selfClothesToday: 0,
      selfClothesDate: todayIST,
      selfClothesLockedDate: '',
      idCardPhoto: '',
    },
  ];

  // Check-first writes: never use upsert or drop collections
  for (const seed of seeds) {
    const existing = await db.findUserByEmail(seed.email);
    if (!existing) {
      await db.createUser(seed);
    }
  }
}

export async function initDatabase() {
  if (env.mongodbUri) {
    try {
      await mongoose.connect(env.mongodbUri);
      usingMongo = true;
      console.log('Connected to MongoDB Atlas.');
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
