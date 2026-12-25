import express from 'express';
import { db } from '../db/store.js';
import { optionalAuth, requireAuth, requirePasswordSet } from '../middleware/auth.js';

const router = express.Router();

export const VALID_TICKET_CATEGORIES = new Set([
  'Payment / Refund',
  'Payout / UPI Settlement',
  'Referral & Leaderboard Reward',
  'Laundry Quality / Damage',
  'Slot / Delay Issue',
  'Account / Role / Hostel',
  'Login / Verification / Selfie Help',
  'General / Contact Query',
  'Other',
]);

const VALID_SOURCES = new Set(['dashboard', 'contact', 'leaderboard', 'login_help']);

router.get('/mine', requireAuth, requirePasswordSet, async (req, res) => {
  try {
    const tickets = await db.listTickets({ userId: String(req.user._id) });
    return res.json({ tickets });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load tickets.' });
  }
});

router.post('/public', optionalAuth, async (req, res) => {
  try {
    const { name, email, hostel, registrationNumber, mobileNumber, category, subject, description, source } =
      req.body || {};

    const cleanName = req.user ? req.user.name : String(name || '').trim();
    const cleanEmail = req.user ? req.user.email : String(email || '').trim().toLowerCase();
    const cleanHostel = req.user ? req.user.hostel || String(hostel || '').trim() : String(hostel || '').trim();
    const cleanReg = req.user
      ? req.user.registrationNumber || String(registrationNumber || '').trim()
      : String(registrationNumber || '').trim();
    const cleanMobile = req.user
      ? req.user.mobileNumber || String(mobileNumber || '').trim()
      : String(mobileNumber || '').trim();
    const cleanCategory = VALID_TICKET_CATEGORIES.has(category) ? category : 'General / Contact Query';
    const cleanSubject = String(subject || '').trim();
    const cleanDescription = String(description || '').trim();
    const cleanSource = VALID_SOURCES.has(source) ? source : 'contact';

    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address so Admin can reply.' });
    }
    if (cleanSubject.length < 3 || cleanSubject.length > 140) {
      return res.status(400).json({ error: 'Query subject must be between 3 and 140 characters.' });
    }
    if (cleanDescription.length < 5 || cleanDescription.length > 2000) {
      return res.status(400).json({ error: 'Please describe your query in 5–2000 characters.' });
    }

    const ticket = await db.createTicket({
      userId: req.user ? String(req.user._id) : 'guest',
      userRole: req.user ? (req.user.isAdmin ? 'admin' : req.user.isCardHolder ? 'cardHolder' : 'requester') : 'guest',
      userName: cleanName,
      userEmail: cleanEmail,
      registrationNumber: cleanReg,
      mobileNumber: cleanMobile,
      hostel: cleanHostel,
      bookingId: '',
      source: cleanSource,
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
    return res.status(500).json({ error: err.message || 'Failed to submit query to tickets.' });
  }
});

router.post('/', requireAuth, requirePasswordSet, async (req, res) => {
  try {
    const { category, subject, description, bookingId, source } = req.body || {};
    const cleanCategory = VALID_TICKET_CATEGORIES.has(category) ? category : 'Other';
    const cleanSubject = String(subject || '').trim();
    const cleanDescription = String(description || '').trim();
    const cleanBookingId = String(bookingId || '').trim();
    const cleanSource = VALID_SOURCES.has(source) ? source : 'dashboard';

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
      registrationNumber: req.user.registrationNumber || '',
      mobileNumber: req.user.mobileNumber || '',
      hostel: req.user.hostel || '',
      bookingId: cleanBookingId,
      source: cleanSource,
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
