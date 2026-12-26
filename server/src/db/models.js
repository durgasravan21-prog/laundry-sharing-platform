import mongoose from 'mongoose';
import { VALID_DAYS } from '../config/env.js';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: '' },
    firebaseUid: { type: String, default: '', index: true },
    name: { type: String, required: true, trim: true },
    registrationNumber: { type: String, required: true, trim: true, uppercase: true, index: true },
    roomNumber: { type: String, required: true, trim: true },
    mobileNumber: { type: String, required: true, trim: true, index: true },
    // Dynamic hostel string (validated against Settings.hostels in routes so Admin-added hostels work)
    hostel: { type: String, required: true, trim: true },
    isCardHolder: { type: Boolean, default: false },
    isAdmin: { type: Boolean, default: false },
    isBanned: { type: Boolean, default: false },
    isVerified: { type: Boolean, default: false },
    verificationStatus: {
      type: String,
      enum: ['pending_review', 'approved', 'rejected'],
      default: 'approved',
      index: true,
    },
    rejectionReason: { type: String, default: '', trim: true },
    selfieSubmittedAt: { type: Date, default: null },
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
    referralCode: { type: String, trim: true, uppercase: true },
    referredBy: { type: String, default: '', index: true },
    referredByCode: { type: String, default: '', trim: true, uppercase: true },
    referralQualified: { type: Boolean, default: false },
    referralQualifiedAt: { type: Date, default: null },
    referralQualifiedBookingId: { type: String, default: '' },
    freeLaundryDayCredits: { type: Number, default: 0, min: 0 },
    referralDiscount50Credits: { type: Number, default: 0, min: 0 },
    referralDiscount25Credits: { type: Number, default: 0, min: 0 },
    freeLaundryWinsCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, strict: false }
);

userSchema.index({ hostel: 1, isCardHolder: 1, isVerified: 1, isBanned: 1, isAvailable: 1 });
userSchema.index({ isAdmin: 1, verificationStatus: 1, isVerified: 1 });
userSchema.index({ createdAt: -1 });
userSchema.index(
  { referralCode: 1 },
  { unique: true, partialFilterExpression: { referralCode: { $type: 'string', $gt: '' } } }
);

const bookingSchema = new mongoose.Schema(
  {
    requesterId: { type: String, required: true, index: true },
    cardHolderId: { type: String, required: true, index: true },
    hostel: { type: String, required: true, trim: true },
    clothCount: { type: Number, required: true, min: 1, max: 9 },
    freeClothes: { type: Number, default: 0 },
    referralDiscountPercent: { type: Number, default: 0, min: 0, max: 100 },
    discountAmount: { type: Number, default: 0 },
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
      default: 'accepted',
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
    payoutAmount: { type: Number, default: 0 },
    payoutReference: { type: String, default: '' },
    payoutPaidAt: { type: Date, default: null },
    isFreeDayReward: { type: Boolean, default: false },
    rewardCouponId: { type: String, default: '' },
    couponCode: { type: String, default: '', trim: true, uppercase: true },
  },
  { timestamps: true, strict: false }
);

bookingSchema.index({ cardHolderId: 1, bookingDateIST: 1, status: 1 });
bookingSchema.index({ requesterId: 1, paymentStatus: 1, status: 1 });
bookingSchema.index({ requesterId: 1, createdAt: -1 });
bookingSchema.index({ cardHolderId: 1, createdAt: -1 });
bookingSchema.index({ status: 1, createdAt: -1 });
bookingSchema.index({ createdAt: -1 });

const paymentOrderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true },
    requesterId: { type: String, required: true, index: true },
    cardHolderId: { type: String, required: true },
    hostel: { type: String, required: true },
    clothCount: { type: Number, required: true, min: 1, max: 9 },
    freeClothes: { type: Number, default: 0 },
    referralDiscountPercent: { type: Number, default: 0, min: 0, max: 100 },
    couponCode: { type: String, default: '', trim: true, uppercase: true },
    couponDiscountType: { type: String, default: '' },
    couponDiscountValue: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    baseAmount: { type: Number, required: true },
    customerFee: { type: Number, default: 0 },
    customerGst: { type: Number, default: 0 },
    expectedAmount: { type: Number, required: true },
    grossCardHolderEarning: { type: Number, required: true },
    cardHolderFee: { type: Number, default: 0 },
    cardHolderGst: { type: Number, default: 0 },
    cardHolderEarning: { type: Number, required: true },
    platformFee: { type: Number, required: true },
    status: { type: String, enum: ['CREATED', 'PAID', 'FAILED'], default: 'CREATED' },
  },
  { timestamps: true }
);

paymentOrderSchema.index({ requesterId: 1, createdAt: -1 });

const feedbackSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    userName: { type: String, required: true, trim: true },
    userEmail: { type: String, required: true, lowercase: true, trim: true },
    userRole: { type: String, enum: ['requester', 'cardHolder', 'admin'], default: 'requester' },
    hostel: { type: String, default: '', trim: true },
    bookingId: { type: String, default: '', trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

feedbackSchema.index({ createdAt: -1 });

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
    lastApprovalDigestSlot: { type: String, default: '' },
    referralProgramActive: { type: Boolean, default: true },
    referralRound: { type: Number, default: 1, min: 1 },
    referralRoundStartedAt: { type: Date, default: Date.now },
    firstBookingOfferActive: { type: Boolean, default: true },
    firstBookingOfferLimit: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

const ticketSchema = new mongoose.Schema(
  {
    userId: { type: String, default: '', index: true },
    userRole: { type: String, enum: ['requester', 'cardHolder', 'admin', 'guest'], default: 'requester' },
    userName: { type: String, required: true, trim: true },
    userEmail: { type: String, required: true, lowercase: true, trim: true },
    registrationNumber: { type: String, default: '', trim: true },
    mobileNumber: { type: String, default: '', trim: true },
    hostel: { type: String, default: '', trim: true },
    bookingId: { type: String, default: '', trim: true },
    source: {
      type: String,
      enum: ['dashboard', 'contact', 'leaderboard', 'login_help'],
      default: 'dashboard',
    },
    category: {
      type: String,
      required: true,
      enum: [
        'Payment / Refund',
        'Payout / UPI Settlement',
        'Referral & Leaderboard Reward',
        'Laundry Quality / Damage',
        'Slot / Delay Issue',
        'Account / Role / Hostel',
        'Login / Verification / Selfie Help',
        'General / Contact Query',
        'Other',
      ],
      default: 'Other',
    },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    status: {
      type: String,
      required: true,
      enum: ['open', 'in_progress', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    adminReply: { type: String, default: '', trim: true },
    resolvedBy: { type: String, default: '' },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

ticketSchema.index({ userId: 1, createdAt: -1 });
ticketSchema.index({ status: 1, createdAt: -1 });

const referralEventSchema = new mongoose.Schema(
  {
    referrerId: { type: String, required: true, index: true },
    referredUserId: { type: String, required: true, index: true },
    bookingId: { type: String, required: true, index: true },
    round: { type: Number, required: true, default: 1, index: true },
    status: { type: String, enum: ['qualified', 'cancelled'], default: 'qualified', index: true },
  },
  { timestamps: true }
);

referralEventSchema.index({ round: 1, status: 1, referrerId: 1 });
referralEventSchema.index({ referredUserId: 1, status: 1 });

const referralWinnerSchema = new mongoose.Schema(
  {
    round: { type: Number, required: true, index: true },
    rank: { type: Number, default: 1, min: 1, max: 3 },
    discountPercent: { type: Number, default: 100 },
    rewardLabel: { type: String, default: '1 Day FREE Laundry' },
    userId: { type: String, required: true, index: true },
    userName: { type: String, required: true, trim: true },
    userEmail: { type: String, default: '', trim: true, lowercase: true },
    registrationNumber: { type: String, default: '', trim: true },
    hostel: { type: String, default: '', trim: true },
    qualifiedCount: { type: Number, default: 0 },
    awardedBy: { type: String, default: '' },
    awardedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null, index: true },
    status: {
      type: String,
      enum: ['active', 'claimed', 'expired'],
      default: 'active',
      index: true,
    },
    claimedAt: { type: Date, default: null },
    claimedBookingId: { type: String, default: '' },
    lastReminderSentAt: { type: Date, default: null },
    lastReminderDateIST: { type: String, default: '' },
    reminderCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

referralWinnerSchema.index({ round: -1, rank: 1, awardedAt: -1 });
referralWinnerSchema.index({ status: 1, expiresAt: 1 });
referralWinnerSchema.index({ userId: 1, status: 1, discountPercent: 1, expiresAt: 1 });

const discountCouponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    label: { type: String, default: '', trim: true },
    discountType: {
      type: String,
      required: true,
      enum: ['percent', 'flat', 'free_clothes'],
      default: 'percent',
    },
    discountValue: { type: Number, required: true, min: 1 },
    minClothes: { type: Number, default: 1, min: 1, max: 9 },
    minAmount: { type: Number, default: 0, min: 0 },
    maxUses: { type: Number, required: true, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    usedByUserIds: { type: [String], default: [] },
    expiresAt: { type: Date, default: null },
    active: { type: Boolean, default: true, index: true },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);

discountCouponSchema.index({ active: 1, createdAt: -1 });

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
export const BookingModel = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
export const PaymentOrderModel =
  mongoose.models.PaymentOrder || mongoose.model('PaymentOrder', paymentOrderSchema);
export const FeedbackModel = mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema);
export const SettingsModel = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
export const TicketModel = mongoose.models.Ticket || mongoose.model('Ticket', ticketSchema);
export const ReferralEventModel =
  mongoose.models.ReferralEvent || mongoose.model('ReferralEvent', referralEventSchema);
export const ReferralWinnerModel =
  mongoose.models.ReferralWinner || mongoose.model('ReferralWinner', referralWinnerSchema);
export const DiscountCouponModel =
  mongoose.models.DiscountCoupon || mongoose.model('DiscountCoupon', discountCouponSchema);

