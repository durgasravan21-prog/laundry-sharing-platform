import express from 'express';
import cors    from 'cors';
import dotenv  from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

// Initialize Cashfree - lazy load to avoid startup errors
let Cashfree = null;
const initCashfree = async () => {
  if (process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY) {
    try {
      const { Cashfree: CF } = await import('cashfree-pg');
      Cashfree = CF;
      Cashfree.XClientId = process.env.CASHFREE_APP_ID;
      Cashfree.XClientSecret = process.env.CASHFREE_SECRET_KEY;
      Cashfree.XEnvironment = process.env.NODE_ENV === 'production' 
        ? Cashfree.Environment.PRODUCTION 
        : Cashfree.Environment.SANDBOX;
      console.log('✓ Cashfree initialized');
    } catch (e) {
      console.log('⚠ Cashfree not initialized:', e.message);
    }
  } else {
    console.log('⚠ Cashfree keys not found (payment gateway disabled)');
  }
};

// Initialize Cashfree after a delay
setTimeout(initCashfree, 1000);

const app = express();
app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:4173',
    process.env.CLIENT_URL,
    /\.vercel\.app$/,
  ].filter(Boolean),
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// ── MongoDB (optional) ──────────────────────────────────────────
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/laundry-sharing';
let useDB = false;

mongoose.connect(MONGODB_URI)
  .then(() => { useDB = true; console.log('✓ MongoDB Connected'); })
  .catch(() => console.log('✗ MongoDB not connected — using in-memory store'));

// ── Schemas ─────────────────────────────────────────────────────
const userSchema = new mongoose.Schema({
  email:              { type: String, required: true, unique: true },
  name:               { type: String, required: true },
  password:           { type: String, default: null }, // For email/password login (bcrypt hashed)
  registrationNumber: { type: String, default: '' },
  roomNumber:         { type: String, default: '' },
  mobileNumber:       { type: String, default: '' },
  hostel:             { type: String, default: '' },
  isCardHolder:       { type: Boolean, default: false },
  isAdmin:            { type: Boolean, default: false },
  depositDays:        [String],
  isAvailable:        { type: Boolean, default: false },
  isVerified:         { type: Boolean, default: false },
  reportCount:        { type: Number, default: 0 },
  laundryCardNumber:  { type: String, default: '' },      // NEW
  idCardPhoto:        { type: String, default: '' },       // NEW: base64 image
  createdAt:          { type: Date, default: Date.now },
});

const bookingSchema = new mongoose.Schema({
  requester:        { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cardHolder:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  clothCount:       { type: Number, required: true },
  totalAmount:      Number,
  depositDate:      Date,
  status:           { type: String, enum: ['pending','accepted','deposited','returned','confirmed','cancelled','disputed'], default: 'pending' },
  // Photos (base64 or URL)
  depositPhoto:     { type: String, default: null },
  returnPhoto:      { type: String, default: null },
  // Return deadline
  expectedReturnDate: { type: Date, default: null },
  extendCount:      { type: Number, default: 0 },
  // Report
  reportedBy:       { type: String, default: null },  // userId
  reportReason:     { type: String, default: null },
  // Payment tracking (Cashfree)
  paymentOrderId:   { type: String, default: null },  // Cashfree order ID
  paymentStatus:    { type: String, enum: ['pending','paid','failed','refunded'], default: 'pending' },
  paymentId:        { type: String, default: null },  // Cashfree payment ID
  paymentMethod:    { type: String, default: null },  // UPI/Card/NetBanking
  createdAt:        { type: Date, default: Date.now },
});

const UserModel    = mongoose.model('User',    userSchema);
const BookingModel = mongoose.model('Booking', bookingSchema);

// ── In-memory store ─────────────────────────────────────────────
let memUsers    = [];
let memBookings = [];
let memIdSeq    = 100;
const newId = () => String(memIdSeq++);
const memFindUser    = id => memUsers.find(u => String(u._id) === String(id));
const memFindBooking = id => memBookings.find(b => String(b._id) === String(id));

// Populate booking with user objects for in-memory mode
const memPopulate = b => ({
  ...b,
  requester:  memFindUser(b.requester)  || { _id: b.requester,  name: 'Unknown', mobileNumber: '', roomNumber: '', hostel: '' },
  cardHolder: memFindUser(b.cardHolder) || { _id: b.cardHolder, name: 'Unknown', mobileNumber: '', roomNumber: '', hostel: '', depositDays: [] },
});

// ── Seed admin ───────────────────────────────────────────────────
const seedAdmin = async () => {
  if (useDB) {
    try {
      // Set durgasravan21@gmail.com as admin
      await UserModel.findOneAndUpdate(
        { email: 'durgasravan21@gmail.com' },
        { 
          email: 'durgasravan21@gmail.com', 
          name: 'Admin', 
          registrationNumber: 'ADMIN001',
          roomNumber: 'ADMIN', 
          mobileNumber: '0000000000', 
          hostel: 'Admin',
          isAdmin: true, 
          isVerified: true 
        },
        { upsert: true, new: true }
      );
      console.log('✓ Admin (durgasravan21@gmail.com) ready in MongoDB');
    } catch(e) { console.log('Admin seed error:', e.message); }
  } else {
    if (!memUsers.find(u => u.email === 'durgasravan21@gmail.com')) {
      memUsers.push({
        _id:'admin-001', 
        email: 'durgasravan21@gmail.com', 
        name: 'Admin',
        registrationNumber: 'ADMIN001', 
        roomNumber: 'ADMIN',
        mobileNumber: '0000000000', 
        hostel: 'Admin',
        isCardHolder: false, 
        isAdmin: true, 
        isVerified: true,
        depositDays: [], 
        isAvailable: false, 
        reportCount: 0, 
        createdAt: new Date(),
      });
    }
    console.log('✓ Admin (durgasravan21@gmail.com) seeded in memory');
  }
};
// Seed demo accounts (ONLY FOR TESTING - remove in production)
const seedDemoAccounts = async () => {
  const bcrypt = require('bcryptjs');
  const hashedPassword = bcrypt.hashSync('demo123', 10);
  
  if (useDB) {
    try {
      // Check if demo accounts already exist - DON'T OVERWRITE
      const existingRequester = await UserModel.findOne({ email: 'demo.requester@test.com' });
      const existingCardHolder = await UserModel.findOne({ email: 'demo.cardholder@test.com' });
      
      // Only create if doesn't exist
      if (!existingRequester) {
        await UserModel.create({
          email: 'demo.requester@test.com',
          name: 'Demo Requester',
          password: hashedPassword,
          registrationNumber: 'REQ123456',
          roomNumber: 'A-101',
          mobileNumber: '9999999991',
          hostel: 'Boys Hostel 1',
          isCardHolder: false,
          isVerified: true,
          isAdmin: false,
          idCardPhoto: 'data:image/png;base64,demo'
        });
        console.log('✓ Demo requester created');
      } else {
        console.log('✓ Demo requester already exists (keeping existing)');
      }

      if (!existingCardHolder) {
        await UserModel.create({
          email: 'demo.cardholder@test.com',
          name: 'Demo Card Holder',
          password: hashedPassword,
          registrationNumber: 'CH123456',
          roomNumber: 'B-202',
          mobileNumber: '9999999992',
          hostel: 'Boys Hostel 2',
          isCardHolder: true,
          depositDays: ['Monday', 'Thursday'],
          isAvailable: true,
          isVerified: true,
          isAdmin: false,
          laundryCardNumber: 'LC987654',
          idCardPhoto: 'data:image/png;base64,demo'
        });
        console.log('✓ Demo card holder created');
      } else {
        console.log('✓ Demo card holder already exists (keeping existing)');
      }

      console.log('✓ Demo accounts check complete');
    } catch(e) { 
      console.log('Demo seed error:', e.message); 
    }
  } else {
    // In-memory demo accounts (only if not already added)
    if (!memUsers.find(u => u.email === 'demo.requester@test.com')) {
      memUsers.push({
        _id:'demo-req-001',
        email: 'demo.requester@test.com',
        name: 'Demo Requester',
        password: hashedPassword,
        registrationNumber: 'REQ123456',
        roomNumber: 'A-101',
        mobileNumber: '9999999991',
        hostel: 'Boys Hostel 1',
        isCardHolder: false,
        isVerified: true,
        isAdmin: false,
        reportCount: 0,
        createdAt: new Date()
      });
      console.log('✓ Demo requester added to memory');
    }

    if (!memUsers.find(u => u.email === 'demo.cardholder@test.com')) {
      memUsers.push({
        _id:'demo-ch-001',
        email: 'demo.cardholder@test.com',
        name: 'Demo Card Holder',
        password: hashedPassword,
        registrationNumber: 'CH123456',
        roomNumber: 'B-202',
        mobileNumber: '9999999992',
        hostel: 'Boys Hostel 2',
        isCardHolder: true,
        depositDays: ['Monday', 'Thursday'],
        isAvailable: true,
        isVerified: true,
        isAdmin: false,
        laundryCardNumber: 'LC987654',
        reportCount: 0,
        createdAt: new Date()
      });
      console.log('✓ Demo card holder added to memory');
    }
  }
};
setTimeout(seedDemoAccounts, 2000);

const toObj = doc => doc?.toObject ? doc.toObject() : doc;

// ── Helpers ──────────────────────────────────────────────────────
// Strip phone from card holders unless booking is accepted+
const maskPhone = (user, bookingStatus) => {
  if (!user) return user;
  const revealStatuses = ['accepted','deposited','returned','confirmed'];
  if (revealStatuses.includes(bookingStatus)) return user;
  return { ...user, mobileNumber: null };
};

// Add 3 days return deadline from deposit date
const calcReturnDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return d;
};

// ── Auth: Email/Password login (for demo accounts) ──────────────
app.post('/api/auth/email-login', async (req, res) => {
  try {
    const bcrypt = require('bcryptjs');
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }
    
    let user = null;
    if (useDB) {
      user = toObj(await UserModel.findOne({ email }));
    } else {
      user = memUsers.find(u => u.email === email) || null;
    }
    
    if (!user) {
      return res.status(404).json({ error: 'Invalid email or password' });
    }
    
    // Verify password
    if (!user.password) {
      return res.status(400).json({ error: 'This account uses Google Sign-In only' });
    }
    
    const passwordMatch = bcrypt.compareSync(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    
    if (!user.isVerified) {
      return res.json({ success: false, pendingVerification: true, user });
    }
    
    // Remove password from response
    const { password: _, ...userWithoutPassword } = user;
    return res.json({ success: true, user: userWithoutPassword });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Auth: Google login ───────────────────────────────────────────
app.post('/api/auth/google', async (req, res) => {
  try {
    const { email, name } = req.body;
    let user = null;
    if (useDB) user = toObj(await UserModel.findOne({ email }));
    else       user = memUsers.find(u => u.email === email) || null;

    if (!user)             return res.json({ newUser: true, email, name });
    if (!user.isVerified)  return res.json({ success: false, pendingVerification: true, user });
    return res.json({ success: true, user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Auth: Register ───────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, name, registrationNumber, roomNumber,
            mobileNumber, hostel, isCardHolder, depositDays } = req.body;
    if (useDB) {
      const user = await UserModel.create({
        email, name, registrationNumber, roomNumber, mobileNumber, hostel,
        isCardHolder, depositDays: isCardHolder ? depositDays : [], isVerified: false,
      });
      return res.json({ success: true, user: toObj(user) });
    }
    if (memUsers.find(u => u.email === email))
      return res.status(400).json({ error: 'Email already registered' });
    const user = {
      _id: newId(), email, name, registrationNumber, roomNumber,
      mobileNumber, hostel, isCardHolder,
      depositDays: isCardHolder ? depositDays : [],
      isAvailable:false, isVerified:false, isAdmin:false,
      reportCount:0, createdAt:new Date(),
    };
    memUsers.push(user);
    return res.json({ success: true, user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Card Holders: get available ──────────────────────────────────
app.get('/api/cardholders', async (req, res) => {
  try {
    let list = [];
    if (useDB) {
      list = (await UserModel.find({ isCardHolder:true, isAvailable:true, isVerified:true })).map(toObj);
    } else {
      list = memUsers.filter(u => u.isCardHolder && u.isAvailable && u.isVerified);
    }
    
    // Filter by remaining deposits (must have < 9 clothes deposited today)
    const today = new Date(); today.setHours(0,0,0,0);
    const availableList = [];
    
    for (const holder of list) {
      // Count clothes deposited today
      let todayCount = 0;
      if (useDB) {
        const todayBookings = await BookingModel.find({
          cardHolder: holder._id,
          status: { $in: ['deposited','returned','confirmed'] },
          createdAt: { $gte: today }
        });
        todayCount = todayBookings.reduce((s,b) => s + b.clothCount, 0);
      } else {
        const todayBookings = memBookings.filter(b => {
          if (String(b.cardHolder) !== String(holder._id)) return false;
          if (!['deposited','returned','confirmed'].includes(b.status)) return false;
          const d = new Date(b.createdAt); d.setHours(0,0,0,0);
          return d.getTime() === today.getTime();
        });
        todayCount = todayBookings.reduce((s,b) => s + b.clothCount, 0);
      }
      
      // Only show if remaining slots available
      if (todayCount < 9) {
        availableList.push({ ...holder, mobileNumber: null, remainingSlots: 9 - todayCount });
      }
    }
    
    res.json(availableList);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Card Holders: toggle availability ───────────────────────────
app.patch('/api/cardholders/:id/toggle', async (req, res) => {
  try {
    const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const today = dayNames[new Date().getDay()];

    if (useDB) {
      const user = await UserModel.findById(req.params.id);
      if (!user) return res.status(404).json({ error: 'User not found' });
      if (!user.isAvailable && !user.depositDays.includes(today))
        return res.status(400).json({ error: `Today is ${today}. Deposit days: ${user.depositDays.join(', ')}` });
      user.isAvailable = !user.isAvailable;
      await user.save();
      return res.json({ success: true, isAvailable: user.isAvailable });
    }
    const user = memFindUser(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!user.isAvailable && !user.depositDays.includes(today))
      return res.status(400).json({ error: `Today is ${today}. Deposit days: ${user.depositDays.join(', ')}` });
    user.isAvailable = !user.isAvailable;
    return res.json({ success: true, isAvailable: user.isAvailable });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Bookings: create ─────────────────────────────────────────────
app.post('/api/bookings', async (req, res) => {
  try {
    const { requesterId, cardHolderId, clothCount, depositDate } = req.body;
    const totalAmount = clothCount * 10;
    if (useDB) {
      const b = await BookingModel.create({
        requester:requesterId, cardHolder:cardHolderId,
        clothCount, totalAmount, depositDate, status:'pending',
      });
      return res.json({ success:true, booking:toObj(b) });
    }
    const booking = {
      _id: newId(), requester:requesterId, cardHolder:cardHolderId,
      clothCount, totalAmount, depositDate:new Date(depositDate),
      status:'pending', depositPhoto:null, returnPhoto:null,
      expectedReturnDate:null, extendCount:0,
      reportedBy:null, reportReason:null, createdAt:new Date(),
    };
    memBookings.push(booking);
    return res.json({ success:true, booking });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Bookings: get for user ───────────────────────────────────────
app.get('/api/bookings/user/:userId', async (req, res) => {
  try {
    const id = req.params.userId;
    if (useDB) {
      const list = await BookingModel.find({ $or:[{requester:id},{cardHolder:id}] })
        .populate('requester cardHolder').sort({ createdAt:-1 });
      // mask phone based on status
      const result = list.map(b => {
        const obj = toObj(b);
        obj.cardHolder = maskPhone(obj.cardHolder, obj.status);
        obj.requester  = maskPhone(obj.requester,  obj.status);
        return obj;
      });
      return res.json(result);
    }
    const list = memBookings
      .filter(b => String(b.requester)===String(id) || String(b.cardHolder)===String(id))
      .sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(b => {
        const pop = memPopulate(b);
        pop.cardHolder = maskPhone(pop.cardHolder, pop.status);
        pop.requester  = maskPhone(pop.requester,  pop.status);
        return pop;
      });
    return res.json(list);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Booking: accept ──────────────────────────────────────────────
app.patch('/api/bookings/:id/accept', async (req, res) => {
  try {
    if (useDB) {
      const b = await BookingModel.findByIdAndUpdate(
        req.params.id, { status:'accepted' }, { new:true }
      ).populate('requester cardHolder');
      if (!b) return res.status(404).json({ error:'Not found' });
      return res.json({ success:true, booking:toObj(b) });
    }
    const b = memFindBooking(req.params.id);
    if (!b) return res.status(404).json({ error:'Not found' });
    b.status = 'accepted';
    return res.json({ success:true, booking: memPopulate(b) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Booking: mark deposited (with photo + return date) ───────────
app.patch('/api/bookings/:id/deposited', async (req, res) => {
  try {
    const { depositPhoto } = req.body;
    const expectedReturnDate = calcReturnDate();

    if (useDB) {
      const b = await BookingModel.findByIdAndUpdate(
        req.params.id,
        { status:'deposited', depositPhoto: depositPhoto||null, expectedReturnDate },
        { new:true }
      ).populate('requester cardHolder');
      if (!b) return res.status(404).json({ error:'Not found' });
      return res.json({ success:true, booking:toObj(b) });
    }
    const b = memFindBooking(req.params.id);
    if (!b) return res.status(404).json({ error:'Not found' });
    b.status = 'deposited';
    b.depositPhoto = depositPhoto || null;
    b.expectedReturnDate = expectedReturnDate;
    return res.json({ success:true, booking: memPopulate(b) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Booking: mark returned (with photo) ─────────────────────────
app.patch('/api/bookings/:id/returned', async (req, res) => {
  try {
    const { returnPhoto } = req.body;
    if (useDB) {
      const b = await BookingModel.findByIdAndUpdate(
        req.params.id,
        { status:'returned', returnPhoto: returnPhoto||null },
        { new:true }
      ).populate('requester cardHolder');
      if (!b) return res.status(404).json({ error:'Not found' });
      return res.json({ success:true, booking:toObj(b) });
    }
    const b = memFindBooking(req.params.id);
    if (!b) return res.status(404).json({ error:'Not found' });
    b.status = 'returned';
    b.returnPhoto = returnPhoto || null;
    return res.json({ success:true, booking: memPopulate(b) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Booking: confirm return ──────────────────────────────────────
app.patch('/api/bookings/:id/confirm', async (req, res) => {
  try {
    if (useDB) {
      const b = await BookingModel.findByIdAndUpdate(
        req.params.id, { status:'confirmed' }, { new:true }
      ).populate('requester cardHolder');
      if (!b) return res.status(404).json({ error:'Not found' });
      return res.json({ success:true, booking:toObj(b) });
    }
    const b = memFindBooking(req.params.id);
    if (!b) return res.status(404).json({ error:'Not found' });
    b.status = 'confirmed';
    return res.json({ success:true, booking: memPopulate(b) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Booking: extend return date (max 2 extensions) ───────────────
app.patch('/api/bookings/:id/extend', async (req, res) => {
  try {
    if (useDB) {
      const b = await BookingModel.findById(req.params.id);
      if (!b) return res.status(404).json({ error:'Not found' });
      if (b.extendCount >= 2) return res.status(400).json({ error:'Max 2 extensions allowed' });
      const newDate = new Date(b.expectedReturnDate);
      newDate.setDate(newDate.getDate() + 2);
      b.expectedReturnDate = newDate;
      b.extendCount += 1;
      await b.save();
      return res.json({ success:true, booking:toObj(b) });
    }
    const b = memFindBooking(req.params.id);
    if (!b) return res.status(404).json({ error:'Not found' });
    if (b.extendCount >= 2) return res.status(400).json({ error:'Max 2 extensions allowed' });
    const newDate = new Date(b.expectedReturnDate || new Date());
    newDate.setDate(newDate.getDate() + 2);
    b.expectedReturnDate = newDate;
    b.extendCount = (b.extendCount || 0) + 1;
    return res.json({ success:true, booking: memPopulate(b) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Booking: report / mark as disputed ───────────────────────────
app.patch('/api/bookings/:id/report', async (req, res) => {
  try {
    const { reportedBy, reportReason } = req.body;
    if (useDB) {
      const b = await BookingModel.findByIdAndUpdate(
        req.params.id,
        { status:'disputed', reportedBy, reportReason },
        { new:true }
      );
      if (!b) return res.status(404).json({ error:'Not found' });
      return res.json({ success:true, booking:toObj(b) });
    }
    const b = memFindBooking(req.params.id);
    if (!b) return res.status(404).json({ error:'Not found' });
    b.status = 'disputed';
    b.reportedBy   = reportedBy;
    b.reportReason = reportReason;
    return res.json({ success:true, booking: memPopulate(b) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Booking: cancel ──────────────────────────────────────────────
app.patch('/api/bookings/:id/cancel', async (req, res) => {
  try {
    if (useDB) {
      const b = await BookingModel.findByIdAndUpdate(
        req.params.id, { status:'cancelled' }, { new:true }
      );
      if (!b) return res.status(404).json({ error:'Not found' });
      return res.json({ success:true, booking:toObj(b) });
    }
    const b = memFindBooking(req.params.id);
    if (!b) return res.status(404).json({ error:'Not found' });
    b.status = 'cancelled';
    return res.json({ success:true, booking: memPopulate(b) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Cashfree: Create payment order ───────────────────────────────
app.post('/api/payment/cashfree/create-order', async (req, res) => {
  try {
    if (!Cashfree) {
      return res.status(503).json({ error: 'Payment gateway not initialized. Please contact admin.' });
    }
    
    const { bookingId } = req.body;
    
    // Get booking details
    let booking = null;
    if (useDB) {
      booking = toObj(await BookingModel.findById(bookingId).populate('requester cardHolder'));
    } else {
      booking = memPopulate(memFindBooking(bookingId));
    }
    
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    
    // Create Cashfree order
    const request = {
      order_amount: booking.totalAmount,
      order_currency: 'INR',
      order_id: `booking_${bookingId}_${Date.now()}`,
      customer_details: {
        customer_id: booking.requester._id || booking.requester,
        customer_name: booking.requester.name || 'User',
        customer_email: booking.requester.email || 'user@test.com',
        customer_phone: booking.requester.mobileNumber || '9999999999',
      },
      order_meta: {
        return_url: `${process.env.CLIENT_URL}/payment/success?order_id={order_id}`,
        notify_url: `${process.env.API_URL || 'https://laundry-sharing-platform.onrender.com'}/api/payment/cashfree/webhook`,
      },
      order_note: `${booking.clothCount} clothes laundry - ${booking.cardHolder.name || 'Card Holder'}`,
      order_splits: [
        {
          vendor_id: booking.cardHolder._id || booking.cardHolder,
          amount: booking.clothCount * 8, // ₹8 to card holder
          percentage: null,
        }
      ]
    };
    
    const response = await Cashfree.PGCreateOrder('2023-08-01', request);
    
    // Save order ID to booking
    if (useDB) {
      await BookingModel.findByIdAndUpdate(bookingId, {
        paymentOrderId: response.data.order_id,
        paymentStatus: 'pending'
      });
    } else {
      const b = memFindBooking(bookingId);
      if (b) {
        b.paymentOrderId = response.data.order_id;
        b.paymentStatus = 'pending';
      }
    }
    
    res.json({
      success: true,
      orderId: response.data.order_id,
      paymentSessionId: response.data.payment_session_id,
    });
  } catch (e) {
    console.error('Cashfree create order error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── Cashfree: Verify payment ─────────────────────────────────────
app.post('/api/payment/cashfree/verify', async (req, res) => {
  try {
    if (!Cashfree) {
      return res.status(503).json({ error: 'Payment gateway not initialized' });
    }
    
    const { orderId, bookingId } = req.body;
    
    // Fetch payment details from Cashfree
    const response = await Cashfree.PGOrderFetchPayments('2023-08-01', orderId);
    
    if (response.data && response.data.length > 0) {
      const payment = response.data[0];
      
      if (payment.payment_status === 'SUCCESS') {
        // Update booking status
        if (useDB) {
          await BookingModel.findByIdAndUpdate(bookingId, {
            status: 'confirmed',
            paymentStatus: 'paid',
            paymentId: payment.cf_payment_id,
            paymentMethod: payment.payment_group,
          });
        } else {
          const b = memFindBooking(bookingId);
          if (b) {
            b.status = 'confirmed';
            b.paymentStatus = 'paid';
            b.paymentId = payment.cf_payment_id;
            b.paymentMethod = payment.payment_group;
          }
        }
        
        return res.json({ success: true, payment });
      } else {
        return res.status(400).json({ error: 'Payment not successful' });
      }
    } else {
      return res.status(404).json({ error: 'Payment not found' });
    }
  } catch (e) {
    console.error('Cashfree verify error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── Cashfree: Webhook (payment notifications) ────────────────────
app.post('/api/payment/cashfree/webhook', async (req, res) => {
  try {
    const { type, data } = req.body;
    
    if (type === 'PAYMENT_SUCCESS_WEBHOOK') {
      const orderId = data.order.order_id;
      const paymentId = data.payment.cf_payment_id;
      
      // Extract booking ID from order ID (format: booking_<id>_<timestamp>)
      const bookingId = orderId.split('_')[1];
      
      // Update booking
      if (useDB) {
        await BookingModel.findByIdAndUpdate(bookingId, {
          status: 'confirmed',
          paymentStatus: 'paid',
          paymentId: paymentId,
          paymentMethod: data.payment.payment_group,
        });
      } else {
        const b = memFindBooking(bookingId);
        if (b) {
          b.status = 'confirmed';
          b.paymentStatus = 'paid';
          b.paymentId = paymentId;
          b.paymentMethod = data.payment.payment_group;
        }
      }
      
      console.log(`✓ Payment successful for booking ${bookingId}`);
    }
    
    res.json({ success: true });
  } catch (e) {
    console.error('Cashfree webhook error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── Admin: pending users ─────────────────────────────────────────
app.get('/api/admin/pending-users', async (req, res) => {
  try {
    if (useDB) {
      const list = await UserModel.find({ isVerified:false, isAdmin:{ $ne:true } });
      return res.json(list.map(toObj));
    }
    return res.json(memUsers.filter(u => !u.isVerified && !u.isAdmin));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Admin: verify user ───────────────────────────────────────────
app.patch('/api/admin/verify-user/:id', async (req, res) => {
  try {
    const id = req.params.id;
    if (useDB) {
      const user = await UserModel.findByIdAndUpdate(id, { isVerified:true }, { new:true });
      if (!user) return res.status(404).json({ error:'User not found' });
      return res.json({ success:true, user:toObj(user) });
    }
    const user = memFindUser(id);
    if (!user) {
      console.log('Verify: not found id=', id, 'available ids=', memUsers.map(u=>u._id));
      return res.status(404).json({ error:'User not found' });
    }
    user.isVerified = true;
    console.log(`✓ Verified ${user.name}`);
    return res.json({ success:true, user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Admin: reject user ───────────────────────────────────────────
app.patch('/api/admin/reject-user/:id', async (req, res) => {
  try {
    const id = req.params.id;
    if (useDB) { await UserModel.findByIdAndDelete(id); return res.json({ success:true }); }
    memUsers = memUsers.filter(u => String(u._id) !== String(id));
    return res.json({ success:true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Admin: all bookings ──────────────────────────────────────────
app.get('/api/admin/all-bookings', async (req, res) => {
  try {
    if (useDB) {
      const list = await BookingModel.find().populate('requester cardHolder').sort({ createdAt:-1 });
      return res.json(list.map(toObj));
    }
    return res.json(memBookings.map(memPopulate).sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt)));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Admin: resolve dispute ───────────────────────────────────────
app.patch('/api/admin/resolve-dispute/:id', async (req, res) => {
  try {
    const { resolution } = req.body; // 'refund' | 'dismiss'
    const newStatus = resolution === 'refund' ? 'cancelled' : 'confirmed';
    if (useDB) {
      const b = await BookingModel.findByIdAndUpdate(req.params.id, { status:newStatus }, { new:true });
      if (!b) return res.status(404).json({ error:'Not found' });
      return res.json({ success:true, booking:toObj(b) });
    }
    const b = memFindBooking(req.params.id);
    if (!b) return res.status(404).json({ error:'Not found' });
    b.status = newStatus;
    return res.json({ success:true, booking:b });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Health ───────────────────────────────────────────────────────
app.get('/health', (_req, res) =>
  res.json({ status:'OK', db: useDB ? 'mongodb' : 'in-memory', users: memUsers.length, bookings: memBookings.length })
);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🚀  http://localhost:${PORT}`);
  console.log(`💾  Store: in-memory (data resets on server restart — connect MongoDB for persistence)\n`);
});
