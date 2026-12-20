import express from 'express';
import { db } from '../db/store.js';
import { requireAuth, requirePasswordSet } from '../middleware/auth.js';

const router = express.Router();

router.post('/', requireAuth, requirePasswordSet, async (req, res) => {
  try {
    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment || '').trim();
    const bookingId = String(req.body?.bookingId || '').trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
    }
    if (comment.length < 3 || comment.length > 1500) {
      return res.status(400).json({ error: 'Please share feedback (3–1500 characters).' });
    }

    const userBookings = await db.listBookings({
      $or: [{ requesterId: String(req.user._id) }, { cardHolderId: String(req.user._id) }],
    });
    if (!req.user.isAdmin && userBookings.length === 0) {
      return res.status(400).json({ error: 'Place an order first before sharing feedback.' });
    }

    const existing = await db.findFeedbackByUserId(String(req.user._id));
    if (existing) {
      return res.json({ feedback: existing, alreadySubmitted: true });
    }

    const feedback = await db.createFeedback({
      userId: String(req.user._id),
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.isAdmin ? 'admin' : req.user.isCardHolder ? 'cardHolder' : 'requester',
      hostel: req.user.hostel || '',
      bookingId,
      rating,
      comment,
    });

    return res.status(201).json({ feedback });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save feedback.' });
  }
});

export default router;
