import { CONTACT_VISIBLE_STATES, getTodayIST, getWeekdayIST } from '../config/env.js';
import { db } from '../db/store.js';
import { sanitizeUser } from '../middleware/auth.js';

export async function getCardHolderSlotStats(holder) {
  const todayIST = getTodayIST();
  const todayBookings = await db.listBookings({
    cardHolderId: String(holder._id),
    bookingDateIST: todayIST,
  });

  const bookedByOthersToday = todayBookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + Number(b.clothCount || 0), 0);

  const selfClothesToday =
    holder.selfClothesDate === todayIST ? Number(holder.selfClothesToday || 0) : 0;
  const selfClothesLocked = holder.selfClothesLockedDate === todayIST;
  const remainingSlots = Math.max(0, 9 - selfClothesToday - bookedByOthersToday);

  return {
    todayIST,
    todayWeekdayIST: getWeekdayIST(),
    selfClothesToday,
    selfClothesLocked,
    bookedByOthersToday,
    remainingSlots,
  };
}

export async function formatBookingForViewer(booking, viewer) {
  const [requester, cardHolder] = await Promise.all([
    db.findUserById(booking.requesterId),
    db.findUserById(booking.cardHolderId),
  ]);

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

  return {
    ...booking,
    isOverdue,
    requester: requester
      ? sanitizeUser(requester, {
          includeMobile: canSeeContact || isViewerRequester,
          includeUpi: isAdmin,
        })
      : null,
    cardHolder: cardHolder
      ? sanitizeUser(cardHolder, {
          includeMobile: canSeeContact || isViewerCardHolder,
          includeUpi: isAdmin || isViewerCardHolder,
        })
      : null,
  };
}
