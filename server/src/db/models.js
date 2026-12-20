import mongoose from 'mongoose';
import { VALID_DAYS } from '../config/env.js';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: '' },
    firebaseUid: { type: String, default: '' },
    name: { type: String, required: true, trim: true },
    registrationNumber: { type: String, required: true, trim: true },
    roomNumber: { type: String, required: true, trim: true },
    mobileNumber: { type: String, required: true, trim: true },
    // Dynamic hostel string (validated against Settings.hostels in routes so Admin-added hostels work)
    hostel: { type: String, required: true, trim: true },
    isCardHolder: { type: Boolean, default: false },
    isAdmin: { type: Boolean, default: false },
    isBanned: { type: Boolean, default: false },
    isVerified: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: false },
    depositDays: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => arr.every((d) => VALID_DAYS.includes(d)),
        message: 'Invalid weekday in depositDays',
      },
    },
    depositDaysLocked: { type: Boolean, default: false },
    laundryCardNumber: { type: String, default: '', trim: true },
    upiId: { type: String, default: '', trim: true },
    cashfreeVendorId: { type: String, default: '', trim: true },
    selfClothesToday: { type: Number, default: 0, min: 0, max: 9 },
    selfClothesDate: { type: String, default: '' },
    selfClothesLockedDate: { type: String, default: '' },
    needsAnnualUpdate: { type: Boolean, default: false },
    reportCount: { type: Number, default: 0 },
    idCardPhoto: { type: String, default: '' },
  },
  { timestamps: true, strict: false }
);

const bookingSchema = new mongoose.Schema(
  {
    requesterId: { type: String, required: true, index: true },
    cardHolderId: { type: String, required: true, index: true },
    hostel: { type: String, required: true, trim: true },
    clothCount: { type: Number, required: true, min: 1, max: 9 },
    baseAmount: { type: Number, default: 0 },
    customerFee: { type: Number, default: 0 },
    customerGst: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    grossCardHolderEarning: { type: Number, default: 0 },
    cardHolderFee: { type: Number, default: 0 },
    cardHolderGst: { type: Number, default: 0 },
    cardHolderEarning: { type: Number, required: true },
    platformFee: { type: Number, required: true },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'accepted', 'deposited', 'returned', 'confirmed', 'cancelled', 'disputed'],
      default: 'pending',
    },
    bookingDateIST: { type: String, required: true, index: true },
    depositDate: { type: Date, default: null },
    expectedReturnDate: { type: Date, default: null },
    extendCount: { type: Number, default: 0, min: 0, max: 2 },
    depositPhoto: { type: String, default: '' },
    returnPhoto: { type: String, default: '' },
    reportReason: { type: String, default: '' },
    reportedBy: { type: String, default: '' },
    paymentOrderId: { type: String, required: true, unique: true },
    paymentStatus: { type: String, required: true, enum: ['PAID', 'REFUNDED'], default: 'PAID' },
    paymentId: { type: String, default: '' },
    refundId: { type: String, default: '' },
    payoutStatus: {
      type: String,
      enum: ['PENDING', 'PAID_OUT', 'REFUNDED'],
      default: 'PENDING',
    },
    payoutReference: { type: String, default: '' },
    payoutPaidAt: { type: Date, default: null },
  },
  { timestamps: true, strict: false }
);

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'platform' },
    serviceActive: { type: Boolean, default: true },
    serviceMessage: {
      type: String,
      default: 'Service has stopped. Will come back soon.',
    },
    hostels: { type: [String], default: [] },
    customerGatewayFeePercent: { type: Number, default: 2.5 },
    cardHolderFeePercent: { type: Number, default: 2.0 },
    gstPercent: { type: Number, default: 18 },
  },
  { timestamps: true }
);

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
export const BookingModel = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
export const SettingsModel = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
