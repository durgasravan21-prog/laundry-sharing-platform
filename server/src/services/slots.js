import { CONTACT_VISIBLE_STATES, getTodayIST, getWeekdayIST } from '../config/env.js';
import { db } from '../db/store.js';
import { sanitizeUser } from '../middleware/auth.js';

export async function getCardHolderSlotStats(holder) {
  const todayIST = getTodayIST();
  const todayWeekdayIST = getWeekdayIST();
  const todayBookings = await db.listBookings({
    cardHolderId: String(holder._id),
    bookingDateIST: todayIST,
  });

  const bookedByOthersToday = todayBookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + Number(b.clothCount || 0), 0);

  const uploadedToday = holder.selfClothesDate === todayIST;
  const selfClothesToday = uploadedToday ? Number(holder.selfClothesToday || 0) : 0;
  const selfClothesLocked = holder.selfClothesLockedDate === todayIST;
  const remainingSlots = Math.max(0, 9 - selfClothesToday - bookedByOthersToday);
  const isDepositDayToday =
    Array.isArray(holder.depositDays) && holder.depositDays.includes(todayWeekdayIST);
  const effectiveAvailableToday = Boolean(
    holder.isCardHolder &&
      holder.isVerified &&
      !holder.isBanned &&
      holder.isAvailable &&
      isDepositDayToday &&
      uploadedToday &&
      remainingSlots > 0
  );

  return {
    todayIST,
    todayWeekdayIST,
    selfClothesToday,
    selfClothesLocked,
    uploadedToday,
    isDepositDayToday,
    effectiveAvailableToday,
    bookedByOthersToday,
    remainingSlots,
  };
}

export async function getCardHolderSlotStatsMap(holders) {
  const todayIST = getTodayIST();
  const todayWeekdayIST = getWeekdayIST();
  const holderIds = (holders || []).map((h) => String(h._id));
  const todayBookings = await db.listBookingsForHoldersOnDate(holderIds, todayIST);

  const bookedByHolder = new Map();
  for (const b of todayBookings) {
    const hid = String(b.cardHolderId);
    bookedByHolder.set(hid, (bookedByHolder.get(hid) || 0) + Number(b.clothCount || 0));
  }

  const statsMap = new Map();
  for (const holder of holders || []) {
    const hid = String(holder._id);
    const bookedByOthersToday = bookedByHolder.get(hid) || 0;
    const uploadedToday = holder.selfClothesDate === todayIST;
    const selfClothesToday = uploadedToday ? Number(holder.selfClothesToday || 0) : 0;
    const selfClothesLocked = holder.selfClothesLockedDate === todayIST;
    const remainingSlots = Math.max(0, 9 - selfClothesToday - bookedByOthersToday);
    const isDepositDayToday =
      Array.isArray(holder.depositDays) && holder.depositDays.includes(todayWeekdayIST);
    const effectiveAvailableToday = Boolean(
      holder.isCardHolder &&
        holder.isVerified &&
        !holder.isBanned &&
        holder.isAvailable &&
        isDepositDayToday &&
        uploadedToday &&
        remainingSlots > 0
    );
    statsMap.set(hid, {
      todayIST,
      todayWeekdayIST,
      selfClothesToday,
      selfClothesLocked,
      uploadedToday,
      isDepositDayToday,
      effectiveAvailableToday,
      bookedByOthersToday,
      remainingSlots,
    });
  }
  return statsMap;
}

function shapeBookingForViewer(booking, requester, cardHolder, viewer) {
  const isAdmin = viewer?.isAdmin === true;
  const canSeeContact = isAdmin || CONTACT_VISIBLE_STATES.has(booking.status);
  const isViewerRequester = String(viewer?._id) === String(booking.requesterId);
  const isViewerCardHolder = String(viewer?._id) === String(booking.cardHolderId);

  const isOverdue = Boolean(
    booking.expectedReturnDate &&
      booking.status !== 'confirmed' &&
      booking.status !== 'cancelled' &&
      Date.now() > new Date(booking.expectedReturnDate).getTime()
  );

  const shaped = {
    _id: String(booking._id),
    requesterId: String(booking.requesterId),
    cardHolderId: String(booking.cardHolderId),
    hostel: booking.hostel,
    clothCount: booking.clothCount,
    freeClothes: Number(booking.freeClothes || 0),
    discountAmount: Number(booking.discountAmount || 0),
    baseAmount: booking.baseAmount,
    customerFee: booking.customerFee,
    customerGst: booking.customerGst,
    totalAmount: booking.totalAmount,
    ...(isAdmin || isViewerCardHolder
      ? {
          grossCardHolderEarning: booking.grossCardHolderEarning,
          cardHolderFee: booking.cardHolderFee,
          cardHolderGst: booking.cardHolderGst,
          cardHolderEarning: booking.cardHolderEarning,
          payoutStatus: booking.payoutStatus,
        }
      : {}),
    ...(isAdmin
      ? {
          platformFee: booking.platformFee,
          payoutAmount: booking.payoutAmount,
          payoutReference: booking.payoutReference,
          payoutPaidAt: booking.payoutPaidAt,
          paymentId: booking.paymentId,
          refundId: booking.refundId,
        }
      : {}),
    status: booking.status,
    bookingDateIST: booking.bookingDateIST,
    depositDate: booking.depositDate,
    expectedReturnDate: booking.expectedReturnDate,
    extendCount: booking.extendCount,
    depositPhoto: booking.depositPhoto,
    returnPhoto: booking.returnPhoto,
    reportReason: booking.reportReason,
    reportedBy: booking.reportedBy,
    paymentOrderId: booking.paymentOrderId,
    paymentStatus: booking.paymentStatus,
    isFreeDayReward: Boolean(booking.isFreeDayReward),
    referralDiscountPercent: Number(booking.referralDiscountPercent || 0),
    couponCode: booking.couponCode || '',
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
    isOverdue,
    requester: requester
      ? sanitizeUser(requester, {
          includeIdentity: canSeeContact || isViewerRequester,
          includeMobile: canSeeContact || isViewerRequester,
          includeSensitiveProfile: isAdmin || isViewerRequester,
          includeUpi: false,
        })
      : null,
    cardHolder: cardHolder
      ? sanitizeUser(cardHolder, {
          includeIdentity: canSeeContact || isViewerCardHolder,
          includeMobile: canSeeContact || isViewerCardHolder,
          includeSensitiveProfile: isAdmin || isViewerCardHolder,
          includeUpi: isAdmin || isViewerCardHolder,
        })
      : null,
  };

  return shaped;
}

export async function formatBookingsForViewer(bookings, viewer) {
  if (!Array.isArray(bookings) || bookings.length === 0) return [];
  const userIds = new Set();
  for (const b of bookings) {
    if (b.requesterId) userIds.add(String(b.requesterId));
    if (b.cardHolderId) userIds.add(String(b.cardHolderId));
  }
  const users = await db.findUsersByIds(Array.from(userIds), '-idCardPhoto');
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return bookings.map((b) =>
    shapeBookingForViewer(
      b,
      userMap.get(String(b.requesterId)) || null,
      userMap.get(String(b.cardHolderId)) || null,
      viewer
    )
  );
}

export async function formatBookingForViewer(booking, viewer) {
  const [requester, cardHolder] = await Promise.all([
    db.findUserById(booking.requesterId),
    db.findUserById(booking.cardHolderId),
  ]);
  return shapeBookingForViewer(booking, requester, cardHolder, viewer);
}
