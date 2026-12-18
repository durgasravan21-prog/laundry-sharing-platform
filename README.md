# 🧺 LaundryShare - Student Laundry Sharing Platform

> A peer-to-peer laundry sharing platform connecting LPU students who have unused laundry card deposits with those who need them.

[![Live Demo](https://img.shields.io/badge/demo-live-success)](https://laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app)
[![Backend API](https://img.shields.io/badge/API-online-blue)](https://laundry-sharing-platform.onrender.com/health)
[![License](https://img.shields.io/badge/license-MIT-green)]()

---

## 🎯 Problem Statement

LPU students with laundry cards get **9 deposits per day** but rarely use all of them. Meanwhile, students without cards need laundry services. LaundryShare bridges this gap by creating a sharing economy where:

- **Card holders** monetize unused deposits (₹8 per cloth)
- **Requesters** get affordable laundry service (₹10 per cloth vs market rates)
- **Platform** sustains operations through a small fee (₹2 per cloth)

---

## ✨ Features

### For Card Holders
- ✅ Set availability on specific deposit days (choose 2 days/week)
- ✅ Accept/reject booking requests
- ✅ Upload deposit & return photos for transparency
- ✅ Track earnings and booking history
- ✅ Automatic return deadline (3 days + 2 extensions)
- ✅ Report system for disputes

### For Requesters
- ✅ Browse available card holders in real-time
- ✅ Book laundry slots (1-9 clothes per booking)
- ✅ See pricing breakdown before booking
- ✅ Track booking status with photo proof
- ✅ Extend return deadline (up to 2 times)
- ✅ Payment instructions (UPI/cash)
- ✅ Report issues to admin

### For Admins
- ✅ Approve/reject user registrations
- ✅ View ID card photos for verification
- ✅ Monitor all bookings and transactions
- ✅ Resolve disputes
- ✅ Track platform revenue (₹2 per cloth)

### Security & Compliance
- ✅ Google Sign-In only (Firebase Auth)
- ✅ Admin approval required for new users
- ✅ ID card photo upload mandatory
- ✅ Photo proof for deposits and returns
- ✅ Privacy Policy & Terms of Service
- ✅ SEO optimized with meta tags

---

## 🛠️ Tech Stack

### Frontend
- **Framework:** React 18 with Vite
- **Routing:** React Router v6
- **Styling:** Custom CSS-in-JS (no external libraries)
- **Auth:** Firebase Authentication (Google OAuth)
- **Deployment:** Vercel

### Backend
- **Runtime:** Node.js with Express
- **Database:** MongoDB Atlas
- **Auth:** Firebase Admin SDK (token verification)
- **Image Storage:** Base64 (embedded in documents)
- **Deployment:** Render

### Infrastructure
- **DNS & CDN:** Vercel Edge Network
- **Database Hosting:** MongoDB Atlas (Free tier)
- **API Hosting:** Render (Free tier)
- **Version Control:** GitHub

---

## 📁 Project Structure

```
laundry-sharing-platform/
├── client/                    # React frontend
│   ├── public/
│   │   ├── _redirects        # Vercel SPA routing
│   │   ├── sitemap.xml       # SEO sitemap
│   │   ├── robots.txt        # Search engine directives
│   │   └── favicon.ico       # Brand icon
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   ├── AdminDashboard.jsx
│   │   │   ├── CardHolderDashboard.jsx
│   │   │   ├── RequesterDashboard.jsx
│   │   │   ├── SearchCardHolders.jsx
│   │   │   ├── PrivacyPolicy.jsx
│   │   │   └── TermsOfService.jsx
│   │   ├── firebase.js       # Firebase config
│   │   ├── api.js            # API client
│   │   ├── design.js         # Design system
│   │   ├── App.jsx           # Main app component
│   │   └── main.jsx          # Entry point
│   └── package.json
│
├── server/                    # Express backend
│   ├── src/
│   │   └── index.js          # API routes & logic
│   └── package.json
│
├── SECURITY_GUIDE.md         # Security documentation
├── PAYMENT_ALTERNATIVES.md   # Payment integration guide
├── REVENUE_COLLECTION.md     # Revenue model explained
└── README.md                 # This file
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ and npm
- MongoDB Atlas account
- Firebase project (Google Auth enabled)
- Vercel account (frontend)
- Render account (backend)

### Local Development

#### 1. Clone the repository
```bash
git clone https://github.com/durgasravan21-prog/laundry-sharing-platform.git
cd laundry-sharing-platform
```

#### 2. Backend Setup
```bash
cd server
npm install

# Create .env file
echo "MONGODB_URI=your_mongodb_connection_string" > .env
echo "CLIENT_URL=http://localhost:5173" >> .env
echo "PORT=5000" >> .env

npm start
# Backend runs on http://localhost:5000
```

#### 3. Frontend Setup
```bash
cd ../client
npm install

# Create .env file (optional - config is hardcoded)
echo "VITE_API_URL=http://localhost:5000" > .env

npm run dev
# Frontend runs on http://localhost:5173
```

#### 4. Firebase Setup
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project or use existing: `lpu-laundry-share`
3. Enable Google Authentication
4. Add `localhost:5173` to authorized domains
5. Update `client/src/firebase.js` with your config (or use environment variables)

---

## 📦 Deployment

### Frontend (Vercel)

1. **Connect GitHub repository to Vercel**
2. **Set root directory:** `client`
3. **Build command:** `npm run build`
4. **Output directory:** `dist`
5. **Environment variables:** (optional)
   ```
   VITE_API_URL=https://laundry-sharing-platform.onrender.com
   ```

6. **Deploy** - Automatic on every push to `main`

### Backend (Render)

1. **Create new Web Service**
2. **Connect GitHub repository**
3. **Set root directory:** `server`
4. **Build command:** `npm install`
5. **Start command:** `npm start`
6. **Environment variables:**
   ```
   MONGODB_URI=mongodb+srv://...
   CLIENT_URL=https://your-vercel-domain.vercel.app
   PORT=10000
   ```

7. **Deploy** - Automatic on every push to `main`

### Post-Deployment Configuration

#### Firebase (Critical!)
1. **Google Cloud Console:**
   - Project: `lpu-laundry-share`
   - Credentials → API Key → Application restrictions
   - Add HTTP referrers: `https://*.vercel.app/*`

2. **Firebase Console:**
   - Authentication → Settings → Authorized domains
   - Add your Vercel domain

See [SECURITY_GUIDE.md](./SECURITY_GUIDE.md) for detailed instructions.

---

## 🎨 Design System

The app uses a custom design system with:
- **Color palette:** Indigo accent (#4F46E5) with semantic colors
- **Typography:** System fonts (-apple-system, Segoe UI)
- **Components:** Reusable button, badge, and input styles
- **Animations:** Fade-up and scale-in transitions
- **Responsive:** Mobile-first with grid layouts

**Design tokens in `client/src/design.js`:**
```javascript
export const C = {
  bg: '#0a0a0f',          // Background
  surface: '#16161f',     // Cards
  accent: '#4f46e5',      // Primary actions
  green: '#10b981',       // Success
  red: '#ef4444',         // Errors
  amber: '#f59e0b',       // Warnings
  // ... and more
};
```

---

## 💰 Revenue Model

**Pricing:**
- Card holder receives: **₹8 per cloth**
- Requester pays: **₹10 per cloth**
- Platform commission: **₹2 per cloth**

**Collection Methods:**
1. **Direct P2P payments** (UPI/cash between students)
2. **Admin collects ₹2 platform fee** separately
3. See [REVENUE_COLLECTION.md](./REVENUE_COLLECTION.md) for details

**Why not Razorpay/PayU?**
- Payment gateways reject student-run platforms
- UPI/cash is simpler and trusted in campus
- See [PAYMENT_ALTERNATIVES.md](./PAYMENT_ALTERNATIVES.md)

---

## 🔐 Security

### Authentication
- Google Sign-In only (no password storage)
- Firebase Auth handles tokens and sessions
- Admin approval required for new users

### Authorization
- Role-based access (admin, card holder, requester)
- Server-side checks for sensitive operations
- CORS protection on backend API

### Data Protection
- MongoDB connection string in environment variables
- ID card photos stored as base64 (not ideal for scale, but works for MVP)
- No PII exposed in client-side code
- HTTPS enforced on all deployments

### Best Practices
- Input validation on all forms
- Photo upload size limits (5MB max)
- Rate limiting on booking creation
- Dispute resolution system

**See [SECURITY_GUIDE.md](./SECURITY_GUIDE.md) for complete security documentation.**

---

## 📱 User Flows

### Registration Flow
1. Click "Sign in with Google" → Firebase OAuth
2. If new user → Redirect to registration form
3. Fill personal info + upload ID card photo
4. If card holder → Enter laundry card number + select 2 deposit days
5. Submit for admin approval
6. Wait for email notification (approval)
7. Login and access dashboard

### Booking Flow (Requester)
1. Browse available card holders
2. Select card holder → Choose cloth count (1-9)
3. See payment breakdown → Confirm booking
4. Card holder accepts → Contact info revealed
5. Drop clothes at laundry counter
6. Card holder uploads deposit photo → 3-day deadline starts
7. Card holder uploads return photo → Clothes ready
8. Requester confirms & pays (UPI/cash) → Booking completed

### Card Holder Flow
1. Set availability (only on deposit days)
2. Receive booking requests
3. Accept/reject requests
4. Coordinate with requester for drop-off
5. Go to laundry counter → Deposit clothes using card
6. Upload deposit photo → Marks "deposited"
7. When ready → Upload return photo
8. Receive payment from requester (₹8 per cloth)
9. Mark as confirmed → Earn ₹8 × cloth count

---

## 🐛 Known Issues & Limitations

1. **Firebase API key error on Vercel**
   - **Status:** Waiting for user to remove API restrictions in Google Cloud
   - **Workaround:** See [SECURITY_GUIDE.md](./SECURITY_GUIDE.md)

2. **Base64 image storage**
   - Stores photos directly in MongoDB documents
   - **Limitation:** 16MB document size limit (MongoDB)
   - **Future:** Migrate to Firebase Storage or Cloudinary

3. **In-memory mode fallback**
   - Backend supports in-memory storage if MongoDB fails
   - **Limitation:** Data resets on server restart
   - **Production:** Always use MongoDB Atlas

4. **No SMS notifications**
   - Users must manually check app for updates
   - **Future:** Add email/SMS alerts via SendGrid/Twilio

5. **Manual platform fee collection**
   - Admin collects ₹2 commission separately
   - **Future:** Integrate payment gateway when available

---

## 🔮 Future Enhancements

### Phase 1 (MVP+)
- [ ] Email notifications (booking status updates)
- [ ] SMS alerts for urgent actions
- [ ] Migrate to Firebase Storage for images
- [ ] Add user ratings and reviews
- [ ] Push notifications (PWA)

### Phase 2 (Growth)
- [ ] Mobile app (React Native)
- [ ] In-app chat between users
- [ ] Payment gateway integration (Instamojo/Cashfree)
- [ ] Multi-campus support (expand beyond LPU)
- [ ] Loyalty program for frequent users

### Phase 3 (Scale)
- [ ] Admin analytics dashboard
- [ ] Automated dispute resolution (AI)
- [ ] Dynamic pricing based on demand
- [ ] API for third-party integrations
- [ ] White-label solution for other universities

---

## 🤝 Contributing

This is a student project, but contributions are welcome!

### How to contribute:
1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

### Guidelines:
- Follow the existing code style
- Write meaningful commit messages
- Update documentation if needed
- Test locally before submitting PR

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](./LICENSE) file for details.

---

## 👥 Team

**Developer & Maintainer:**  
Durga Sravan - [durgasravan21@gmail.com](mailto:durgasravan21@gmail.com)

**Institution:**  
Lovely Professional University (LPU)

---

## 🙏 Acknowledgments

- LPU Hostel Management for inspiration
- Firebase for seamless authentication
- MongoDB Atlas for free database hosting
- Vercel & Render for free deployment tiers
- React community for excellent documentation
- All early testers and supporters

---

## 📞 Support

**Issues or questions?**
- 📧 Email: durgasravan21@gmail.com
- 🐛 Bug reports: [GitHub Issues](https://github.com/durgasravan21-prog/laundry-sharing-platform/issues)
- 💡 Feature requests: [GitHub Discussions](https://github.com/durgasravan21-prog/laundry-sharing-platform/discussions)

---

## 📊 Project Status

**Current Version:** 1.0.0 (MVP)  
**Status:** 🚧 Active Development  
**Last Updated:** January 2025

**Deployment Status:**
- ✅ Backend: Live on Render
- ⚠️ Frontend: Deployed but Firebase auth blocked (pending user action)
- ✅ Database: MongoDB Atlas connected

---

**Made with ❤️ by LPU students, for LPU students**
