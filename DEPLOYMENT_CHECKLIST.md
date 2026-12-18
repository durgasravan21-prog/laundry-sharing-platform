# 🚀 Deployment Checklist - LaundryShare

## ✅ Completed Tasks

### Backend (Render)
- [x] Server deployed to Render
- [x] MongoDB Atlas connected
- [x] CORS configured for Vercel domain
- [x] Environment variables set (MONGODB_URI, CLIENT_URL)
- [x] Health endpoint working: https://laundry-sharing-platform.onrender.com/health
- [x] Admin user seeded (durgasravan21@gmail.com)

### Frontend (Vercel)
- [x] Code pushed to GitHub
- [x] Auto-deploy configured from main branch
- [x] Build succeeds on Vercel
- [x] _redirects file added for SPA routing
- [x] SEO tags, sitemap, robots.txt added
- [x] Privacy Policy & Terms of Service pages created

### Database (MongoDB Atlas)
- [x] Cluster created and running
- [x] Database user configured
- [x] Network access configured (allow all IPs for Render)
- [x] Connection string working

### Code Quality
- [x] All features implemented
- [x] ID card photo upload & viewing
- [x] Payment instructions added
- [x] Availability logic (remaining deposits)
- [x] Admin approval workflow
- [x] Documentation complete (README, SECURITY_GUIDE)

---

## ⚠️ CRITICAL: Action Required by You

### Firebase Configuration (BLOCKING DEPLOYMENT)

**The app won't work until you complete these steps:**

#### 1. Remove API Key Restrictions (Google Cloud Console)

**Current Issue:** Your Firebase API key has restrictions preventing Vercel domain access.

**Steps:**
1. Open: https://console.cloud.google.com/
2. **Switch project** in top dropdown to: **`lpu-laundry-share`**
   - ⚠️ You were in `gangaya-finance-lending` last time - make sure it's the correct project!
3. Click menu (☰) → **APIs & Services** → **Credentials**
4. Find your API key: `AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY`
5. Click **Edit** (pencil icon)
6. Under **Application restrictions:**
   - Select: **HTTP referrers (web sites)**
   - Click **ADD AN ITEM**
   - Add these referrers (one at a time):
     ```
     http://localhost:5173/*
     http://localhost:4173/*
     https://laundry-sharing-platform-*.vercel.app/*
     https://*.vercel.app/*
     ```
   
   **OR for quick fix (less secure):**
   - Select: **Don't restrict key**

7. Under **API restrictions:**
   - Recommended: **Restrict key** → Select:
     - Firebase Authentication API
     - Identity Toolkit API
   
   **OR for quick fix:**
   - Select: **Don't restrict key**

8. Click **SAVE**
9. **Wait 5 minutes** for changes to propagate

**Screenshot locations to verify:**
- Top-left corner should say "lpu-laundry-share"
- Credentials page should show your API key

---

#### 2. Add Authorized Domain (Firebase Console)

**Steps:**
1. Open: https://console.firebase.google.com/
2. Select project: **lpu-laundry-share**
3. Click **Authentication** (left sidebar)
4. Click **Settings** tab
5. Scroll to **Authorized domains**
6. Click **Add domain**
7. Enter: `laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app`
8. Click **Add**

**When you get a custom domain:**
- Add that domain too (e.g., `laundryshare.com`)

---

## 📋 Post-Firebase-Fix Testing

After completing Firebase configuration above, test these:

### 1. Test Login Flow
- [ ] Open: https://laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app
- [ ] Click "Sign in with Google"
- [ ] Should NOT see "invalid-api-key" error
- [ ] Google login popup should open
- [ ] After login, should redirect to registration (if new user) or dashboard

### 2. Test Registration
- [ ] Sign in with a test Gmail account (not durgasravan21@gmail.com)
- [ ] Fill registration form
- [ ] Upload ID card photo
- [ ] Submit → Should show "pending verification" message

### 3. Test Admin Approval
- [ ] Sign out
- [ ] Sign in with **durgasravan21@gmail.com**
- [ ] Should land on Admin Dashboard
- [ ] See pending user in list
- [ ] Click "View ID" → Should show uploaded ID card
- [ ] Click "Approve" → User should be verified

### 4. Test Card Holder Flow
- [ ] Sign in as the approved card holder
- [ ] Should land on Card Holder Dashboard
- [ ] Toggle "Go available" (must be on deposit day)
- [ ] Should see availability status change

### 5. Test Requester Flow
- [ ] Sign in as a requester (non-card-holder)
- [ ] Click "Find card holders"
- [ ] Should see available card holders
- [ ] Click "Book" → Enter cloth count → Confirm
- [ ] Should create booking

---

## 🔧 Optional Enhancements (After MVP Works)

### Custom Domain (Recommended)
1. Buy domain (e.g., from Namecheap, GoDaddy)
2. Add to Vercel: Settings → Domains → Add
3. Update DNS records as instructed by Vercel
4. Add custom domain to Firebase authorized domains
5. Update CORS in backend if needed

### Environment Variables (Cleaner Config)
1. Move Firebase config to Vercel env vars:
   ```
   VITE_FIREBASE_API_KEY=AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY
   VITE_FIREBASE_AUTH_DOMAIN=lpu-laundry-share.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=lpu-laundry-share
   # ... etc
   ```
2. Update `client/src/firebase.js` to use env vars
3. Redeploy

### Firebase Storage (Image Optimization)
1. Enable Firebase Storage in console
2. Update backend to upload to Storage instead of base64
3. Store URLs in MongoDB instead of full images
4. Reduces database size, faster loading

### Email Notifications
1. Use SendGrid or Mailgun
2. Send email on:
   - Admin approval
   - Booking accepted
   - Clothes deposited
   - Clothes ready for pickup
   - Booking completed

---

## 🐛 Troubleshooting

### "Invalid API key" error
- ✅ Completed Firebase configuration above?
- ✅ Waited 5 minutes after saving?
- ✅ Correct project (lpu-laundry-share)?
- ✅ Vercel domain added to authorized domains?

### "Missing App configuration" error
- Check browser console for exact error
- Verify firebase.js has all config values
- Try hard refresh (Ctrl+Shift+R)

### CORS error when calling backend
- Backend CLIENT_URL set correctly?
- Vercel domain matches exactly?
- Try adding wildcard: `https://*.vercel.app`

### MongoDB connection error
- MONGODB_URI set in Render env vars?
- Network access allows all IPs (0.0.0.0/0)?
- Database user has read/write permissions?

### Photos not uploading
- Check file size < 5MB
- Check browser console for errors
- Base64 conversion might fail on large images

---

## 📊 Monitoring & Maintenance

### Daily
- [ ] Check Render logs for errors
- [ ] Check Firebase Auth usage (quota limits)
- [ ] Check MongoDB Atlas storage usage

### Weekly
- [ ] Review pending user approvals
- [ ] Check for disputed bookings
- [ ] Monitor platform revenue (₹2 per booking)

### Monthly
- [ ] Run `npm audit` for security updates
- [ ] Review Firebase costs (should be free tier)
- [ ] Backup MongoDB database (Atlas auto-backs up)
- [ ] Check Vercel/Render usage (free tier limits)

---

## 📱 URLs & Access

### Production URLs
- **Frontend:** https://laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app
- **Backend API:** https://laundry-sharing-platform.onrender.com
- **Health Check:** https://laundry-sharing-platform.onrender.com/health

### Admin Access
- **Email:** durgasravan21@gmail.com
- **Role:** Admin (hardcoded in backend)
- **Dashboard:** Shows pending users, all bookings, revenue stats

### Development URLs
- **Local Frontend:** http://localhost:5173
- **Local Backend:** http://localhost:5000

### Console Access
- **Firebase Console:** https://console.firebase.google.com/project/lpu-laundry-share
- **Google Cloud Console:** https://console.cloud.google.com/ (select lpu-laundry-share)
- **MongoDB Atlas:** https://cloud.mongodb.com/
- **Vercel Dashboard:** https://vercel.com/dashboard
- **Render Dashboard:** https://dashboard.render.com/
- **GitHub Repo:** https://github.com/durgasravan21-prog/laundry-sharing-platform

---

## 🎓 Next Steps After MVP Launch

1. **Promote on campus**
   - Share link in LPU WhatsApp groups
   - Create Instagram page (@laundryshare_lpu)
   - Put up posters in hostels

2. **Gather feedback**
   - Ask early users what they like/dislike
   - Track common pain points
   - Monitor which features are used most

3. **Iterate based on data**
   - If photo upload is slow → Migrate to Firebase Storage
   - If users forget payments → Add reminders
   - If disputes are common → Improve UI/UX

4. **Scale when ready**
   - Upgrade to paid tiers (Render Pro: $7/mo)
   - Add custom domain
   - Consider mobile app

---

## ✅ Final Verification

Before marking as "production ready":

- [ ] Firebase API restrictions removed/configured
- [ ] Vercel domain added to Firebase authorized domains
- [ ] Admin can sign in (durgasravan21@gmail.com)
- [ ] New user can register and get approved
- [ ] Card holder can go available and accept bookings
- [ ] Requester can book and see payment instructions
- [ ] Photos upload successfully
- [ ] All pages load without errors
- [ ] Mobile responsive (test on phone)
- [ ] Privacy Policy and Terms accessible

---

**Current Status:** ⚠️ **Waiting for Firebase configuration** (you must complete steps above)

Once Firebase is fixed: ✅ **Ready for launch!**

---

**Questions?** Email: durgasravan21@gmail.com
