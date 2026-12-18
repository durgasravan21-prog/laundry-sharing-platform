# Security Guide - LaundryShare Platform

## Firebase API Key Security

### Understanding Firebase API Keys

Firebase API keys visible in client code are **designed to be public**. Unlike traditional API keys, Firebase's security model works differently:

1. **API keys are identifiers, not secrets** - They identify your Firebase project
2. **Real security comes from Firebase Rules** - These control database and storage access
3. **API restrictions in Google Cloud Console** - Add extra layers (HTTP referrers, app IDs)

### Current Configuration

**Location:** `client/src/firebase.js`

```javascript
const firebaseConfig = {
  apiKey: "AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY",
  authDomain: "lpu-laundry-share.firebaseapp.com",
  projectId: "lpu-laundry-share",
  // ... other config
};
```

This is **acceptable** because:
- Firebase Auth rules control who can sign in
- Only Google accounts can authenticate
- Database access is controlled server-side (we use MongoDB, not Firestore)

---

## API Key Restrictions (Google Cloud Console)

### Current Issue
Your API key has restrictions preventing it from working on Vercel.

### How to Fix

1. **Go to Google Cloud Console:**
   - https://console.cloud.google.com/
   - **Switch to project:** `lpu-laundry-share` (not gangaya-finance-lending)

2. **Navigate to Credentials:**
   - Menu → APIs & Services → Credentials

3. **Find your API key** (starts with AIzaSy...)

4. **Click Edit → Application restrictions:**
   - Select: **HTTP referrers (web sites)**
   - Add these referrers:
     ```
     http://localhost:5173/*
     http://localhost:4173/*
     https://laundry-sharing-platform-*.vercel.app/*
     https://*.vercel.app/*
     ```

5. **API restrictions:**
   - Recommended: Select "Restrict key"
   - Only enable:
     - Firebase Authentication API
     - Identity Toolkit API
   
   OR for quick fix:
   - Select: **Don't restrict key** (less secure but works immediately)

6. **Save changes** - Wait 5 minutes for propagation

---

## Firebase Authorized Domains

Your Vercel deployment URL must be added to Firebase:

1. **Firebase Console:** https://console.firebase.google.com/
2. Select: **lpu-laundry-share**
3. **Authentication → Settings → Authorized domains**
4. Click **Add domain**
5. Add your Vercel URL:
   ```
   laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app
   ```

6. **Also add your custom domain** when you set one up

---

## Environment Variables (Optional Enhancement)

While not strictly necessary for Firebase, you can move config to environment variables for cleaner code:

### Option 1: Vercel Environment Variables

1. **Vercel Dashboard → Settings → Environment Variables**
2. Add these variables:
   ```
   VITE_FIREBASE_API_KEY=AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY
   VITE_FIREBASE_AUTH_DOMAIN=lpu-laundry-share.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=lpu-laundry-share
   VITE_FIREBASE_STORAGE_BUCKET=lpu-laundry-share.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=812717172437
   VITE_FIREBASE_APP_ID=1:812717172437:web:a19d6fdd89ab39bfa9a45c
   VITE_FIREBASE_MEASUREMENT_ID=G-DN6WSLCJNR
   ```

3. **Update `firebase.js`:**
   ```javascript
   const firebaseConfig = {
     apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
     authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
     projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
     storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
     messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
     appId: import.meta.env.VITE_FIREBASE_APP_ID,
     measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
   };
   ```

4. **For local development**, create `.env` file:
   ```
   VITE_FIREBASE_API_KEY=AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY
   VITE_FIREBASE_AUTH_DOMAIN=lpu-laundry-share.firebaseapp.com
   # ... rest of config
   ```

**Note:** This doesn't hide the keys from browser dev tools (they're still bundled in the app), but it's cleaner for configuration management.

---

## Backend API Security

### Current Status: ✅ Secure

Your backend API (`laundry-sharing-platform.onrender.com`) is properly secured:

1. **CORS protection** - Only your frontend domains can call it
2. **No exposed database credentials** - MongoDB URI is in environment variables
3. **Input validation** - Request bodies are validated
4. **Admin checks** - Sensitive endpoints verify user roles

### Backend Environment Variables (Render)

Already configured on Render:
```
MONGODB_URI=mongodb+srv://...  (secret)
CLIENT_URL=https://...vercel.app
PORT=5000
```

**Never commit** `.env` files to Git. Add to `.gitignore`:
```
.env
.env.local
.env.production
```

---

## Security Checklist

- [ ] Remove API key restrictions in Google Cloud Console (or add HTTP referrers)
- [ ] Add Vercel domain to Firebase authorized domains
- [ ] Verify Firebase Auth rules only allow Google sign-in
- [ ] Keep MongoDB URI in Render environment variables (never commit)
- [ ] Ensure `.env` is in `.gitignore`
- [ ] Enable 2FA on your Google account (admin access)
- [ ] Enable 2FA on Firebase Console account
- [ ] Enable 2FA on Vercel account
- [ ] Enable 2FA on Render account
- [ ] Regular backups of MongoDB Atlas database
- [ ] Monitor Firebase usage (Authentication tab)

---

## What's Safe to Commit to Git ✅

- Firebase API key (public by design)
- Firebase project ID, auth domain, storage bucket
- Frontend code with hardcoded config
- Backend API endpoints (they have CORS protection)

## What Must NEVER Be Committed ❌

- MongoDB connection string
- Backend environment variables
- Private keys or certificates
- User passwords or personal data
- OAuth client secrets (if any)
- .env files

---

## Common Misconceptions

### "My Firebase key is exposed in browser dev tools"
✅ **This is normal.** Firebase keys are meant to be public. Security is enforced by Firebase Auth rules and API restrictions.

### "I need to hide my API key with environment variables"
⚠️ **Partial truth.** Env vars help with configuration management, but the key is still visible in the bundled JavaScript. Real security comes from Firebase Rules and API restrictions.

### "Someone can steal my key and use my Firebase project"
✅ **Protected.** API restrictions (HTTP referrers) prevent use from unauthorized domains. Firebase Auth rules control who can authenticate.

---

## Production Deployment Security

### Before Going Live

1. **Enable Firebase API restrictions** (HTTP referrers for your domain)
2. **Review Firebase Auth settings** - Ensure only Google sign-in is enabled
3. **Add custom domain to Firebase authorized domains**
4. **Set up MongoDB Atlas IP allowlist** (Render's IPs)
5. **Enable rate limiting** on backend if needed
6. **Review CORS settings** - Only allow production domains
7. **Set up monitoring** - Firebase Console and MongoDB Atlas alerts

### After Going Live

1. **Monitor Firebase Authentication** logs for suspicious activity
2. **Check MongoDB Atlas logs** weekly
3. **Review Render logs** for errors or attacks
4. **Keep dependencies updated** - Run `npm audit` monthly
5. **Backup MongoDB** data weekly (Atlas has automated backups)

---

## Need Help?

- **Firebase Docs:** https://firebase.google.com/docs/projects/api-keys
- **Google Cloud Console:** https://console.cloud.google.com/
- **Firebase Console:** https://console.firebase.google.com/
- **Vercel Docs:** https://vercel.com/docs/environment-variables

## Admin Contact

**Platform Admin:** durgasravan21@gmail.com

---

**Last Updated:** January 2025
