import express from 'express';
import { db } from '../db/store.js';
import { requireAuth, requirePasswordSet } from '../middleware/auth.js';

const router = express.Router();

const VALID_CATEGORIES = new Set([
  'Payment / Refund',
  'Laundry Quality / Damage',
  'Slot / Delay Issue',
  'Account / Role / Hostel',
  'Other',
]);

router.get('/mine', requireAuth, requirePasswordSet, async (req, res) => {
  try {
    const tickets = await db.listTickets({ userId: String(req.user._id) });
    return res.json({ tickets });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load tickets.' });
  }
});

router.post('/', requireAuth, requirePasswordSet, async (req, res) => {
  try {
    const { category, subject, description, bookingId } = req.body || {};
    const cleanCategory = VALID_CATEGORIES.has(category) ? category : 'Other';
    const cleanSubject = String(subject || '').trim();
    const cleanDescription = String(description || '').trim();
    const cleanBookingId = String(bookingId || '').trim();

    if (cleanSubject.length < 3 || cleanSubject.length > 140) {
      return res.status(400).json({ error: 'Ticket subject must be between 3 and 140 characters.' });
    }
    if (cleanDescription.length < 5 || cleanDescription.length > 2000) {
      return res.status(400).json({ error: 'Please describe your issue in 5–2000 characters.' });
    }

    if (cleanBookingId) {
      const bk = await db.findBookingById(cleanBookingId);
      if (
        !bk ||
        (String(bk.requesterId) !== String(req.user._id) &&
          String(bk.cardHolderId) !== String(req.user._id) &&
          req.user.isAdmin !== true)
      ) {
        return res.status(403).json({ error: 'Invalid booking reference for this ticket.' });
      }
    }

    const ticket = await db.createTicket({
      userId: String(req.user._id),
      userRole: req.user.isAdmin ? 'admin' : req.user.isCardHolder ? 'cardHolder' : 'requester',
      userName: req.user.name,
      userEmail: req.user.email,
      hostel: req.user.hostel || '',
      bookingId: cleanBookingId,
      category: cleanCategory,
      subject: cleanSubject,
      description: cleanDescription,
      status: 'open',
      adminReply: '',
      resolvedBy: '',
      resolvedAt: null,
    });

    return res.status(201).json({ ticket });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to submit support ticket.' });
  }
});

export default router;
