# Troubleshooting Guide

## 🔍 Current Issue: App Not Loading / Firebase Errors

### Quick Diagnosis Steps

**After Vercel finishes deploying (wait 2-3 minutes):**

1. **Test Firebase directly first:**
   - Visit: `https://your-app.vercel.app/test.html`
   - This will show if Firebase can initialize
   - Check console for any errors

2. **Check Main App:**
   - Visit: `https://your-app.vercel.app`
   - Open DevTools (F12)
   - Look for console logs:
     - "App starting..."
     - "Initializing Firebase with config"
     - "Firebase initialized successfully"
     - "App rendered"

3. **Check Network Tab:**
   - Should see requests to Firebase APIs
   - Should see requests to your backend
   - Look for failed requests (red)

---

## 🔧 Common Fixes

### Issue: "invalid-api-key" Error

**Cause:** Firebase API key has restrictions in Google Cloud Console

**Fix:**
1. Go to: https://console.cloud.google.com
2. Select project: `lpu-laundry-share`
3. Go to: APIs & Services → Credentials
4. Find API key: `AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY`
5. Click "Edit"
6. Under "API restrictions": Select **"Don't restrict key"**
7. Under "Application restrictions": Select **"None"** (or add your Vercel domain)
8. Click "Save"

### Issue: "unauthorized-domain" Error

**Cause:** Vercel domain not added to Firebase

**Fix:**
1. Go to: https://console.firebase.google.com
2. Select: `lpu-laundry-share`
3. Authentication → Settings → Authorized domains
4. Click "Add domain"
5. Add your full Vercel URL without `https://`:
   - `laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app`
6. Click "Add"

### Issue: Blank Screen / No Content

**Causes:**
1. JavaScript error preventing render
2. Build files not deployed correctly
3. Vercel configuration issue

**Fix:**
1. Check browser console for errors
2. Hard refresh: Ctrl+Shift+F5
3. Clear cache: Ctrl+Shift+Delete
4. Try incognito/private window
5. Check Vercel deployment logs

### Issue: Backend API Not Responding

**Causes:**
1. Render service sleeping (cold start)
2. CORS blocking requests
3. MongoDB connection failed

**Fix:**
1. Test backend directly: `https://laundry-sharing-platform.onrender.com/api/cardholders`
2. First request after sleep takes 30-60 seconds
3. Check Render logs for errors
4. Verify environment variables are set

---

## 📋 Complete Checklist

### Firebase Configuration
- [ ] API key is valid and not restricted
- [ ] Vercel domain added to authorized domains
- [ ] All Firebase APIs are enabled in Google Cloud
- [ ] Authentication method (Google) is enabled in Firebase Console

### Vercel Deployment
- [ ] Latest code is pushed to GitHub
- [ ] Vercel shows successful deployment (no build errors)
- [ ] Root directory is set to `client`
- [ ] Build command: `npm run build`
- [ ] Output directory: `dist`
- [ ] Framework: Vite

### Render Backend
- [ ] Service is running (not sleeping)
- [ ] Environment variables are set:
  - `MONGODB_URI`
  - `FIREBASE_PROJECT_ID`
  - `CLIENT_URL`
  - `PORT` (5000)
  - `NODE_ENV` (production)
- [ ] No errors in logs

### MongoDB Atlas
- [ ] Cluster is running
- [ ] Database user has correct permissions
- [ ] IP whitelist includes `0.0.0.0/0` or Render IPs
- [ ] Connection string is correct

---

## 🐛 Debugging Commands

### Check if Firebase Config is in Bundle
```bash
# In client folder
Get-Content dist/assets/index-*.js | Select-String "lpu-laundry-share"
```

### Test Backend Locally
```bash
cd server
npm start
# Then visit: http://localhost:5000/api/cardholders
```

### Test Frontend Locally
```bash
cd client
npm run dev
# Then visit: http://localhost:5173
```

### View Vercel Logs
```bash
# Install Vercel CLI
npm i -g vercel

# Login and view logs
vercel login
vercel logs
```

### View Render Logs
- Go to: https://dashboard.render.com
- Click your service
- Click "Logs" tab
- Filter by "Error" or "Warning"

---

## 🔐 Security Settings to Check

### Google Cloud Console
- API key restrictions → "None" or specific APIs
- Application restrictions → "None" or add Vercel domain
- Referrer restrictions → Should be empty or include Vercel domain

### Firebase Console
- Authentication → Sign-in method → Google: **Enabled**
- Authentication → Settings → Authorized domains: **Vercel domain added**
- Project settings → General → Your apps: **Web app configured**

### Vercel
- Environment variables: **Not needed** (config is hardcoded)
- Deployment settings: **Framework: Vite, Root: client**

### Render
- Environment variables: **All set correctly**
- Branch: **main**
- Auto-deploy: **Enabled**

---

## 📞 Still Not Working?

### Step-by-Step Debug Process

1. **Visit test page:**
   ```
   https://your-app.vercel.app/test.html
   ```
   - If Firebase works here but not in main app → React/routing issue
   - If Firebase fails here too → Firebase configuration issue

2. **Check console logs:**
   ```
   Open DevTools → Console tab
   Look for:
   - "App starting..."
   - "Initializing Firebase..."
   - Any error messages
   ```

3. **Check network requests:**
   ```
   Open DevTools → Network tab
   Filter by:
   - XHR/Fetch
   Look for failed requests (red)
   Click on failed requests to see error details
   ```

4. **Test backend directly:**
   ```
   Visit: https://laundry-sharing-platform.onrender.com/api/cardholders
   Should see: [] or JSON array
   If error: Check Render logs
   ```

5. **Clear everything:**
   ```
   - Clear browser cache
   - Clear browser cookies
   - Hard refresh (Ctrl+Shift+F5)
   - Try different browser
   - Try incognito mode
   ```

---

## ✅ Expected Console Output (When Working)

```
App starting...
Initializing Firebase with config: {projectId: 'lpu-laundry-share', authDomain: 'lpu-laundry-share.firebaseapp.com'}
Firebase initialized successfully
App rendered
```

---

## 🎯 Final Solution Summary

### What Was Fixed:
1. ✅ Removed @lpu.in email restriction
2. ✅ Hardcoded Firebase config (no env vars needed)
3. ✅ Added comprehensive logging
4. ✅ Added error handlers
5. ✅ Created test page for Firebase
6. ✅ Removed domain hint from Google provider

### What You Need to Do:
1. **Remove API key restrictions in Google Cloud Console**
2. **Add Vercel domain to Firebase authorized domains**
3. **Wait for Vercel to finish deploying**
4. **Clear browser cache and test**

---

## 📱 Contact Information

- **GitHub Issues**: Create issue in your repo
- **Firebase Support**: https://firebase.google.com/support
- **Vercel Support**: https://vercel.com/support
- **Render Support**: https://render.com/docs/support

---

**Last Updated:** 2024-12-17
**Status:** Waiting for Firebase configuration fixes
