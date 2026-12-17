# 🔑 API Key Fix - Step by Step

## Current Status:
✅ Vercel domain is already in Firebase authorized domains  
⚠️ Need to check/fix API key restrictions

---

## 📍 You Are Here:
Google Cloud Console → APIs & Services → Credentials

You can see: **"Browser key (auto created by Firebase)"**

---

## 🎯 What to Do:

### Step 1: Click on the API Key
Click on **"Browser key (auto created by Firebase)"** in your credentials list

### Step 2: Check the Restrictions
You'll see a page with these sections:

#### API restrictions:
Currently might show:
- ✅ **"Don't restrict key"** → This is GOOD, leave it
- ❌ **"Restrict key"** with specific APIs → This is BAD, needs to be changed

**If you see "Restrict key":**
1. Click the **"Don't restrict key"** radio button
2. This allows the key to work with all Firebase services

#### Application restrictions:
Currently might show:
- ✅ **"None"** → This is GOOD, leave it
- ❌ **"HTTP referrers (web sites)"** with specific domains → This is BAD, needs to be changed
- ❌ **"IP addresses"** → This is BAD, needs to be changed

**If you see anything other than "None":**
1. Click the **"None"** radio button
2. This allows the key to work from any website

### Step 3: Save
1. Scroll to the bottom
2. Click **"Save"** button
3. Wait for confirmation message

---

## 🔍 What Each Setting Means:

### API Restrictions:
- **"Don't restrict key"** = Key works with ALL Google APIs (Firebase Auth, Firestore, etc.)
- **"Restrict key"** = Key only works with specific APIs you select

For Firebase to work properly, we need "Don't restrict key" because Firebase uses multiple APIs behind the scenes.

### Application Restrictions:
- **"None"** = Key works from ANY website/app
- **"HTTP referrers"** = Key only works from specific domains you list
- **"IP addresses"** = Key only works from specific IP addresses

For Vercel deployment, we need "None" because:
1. Vercel uses dynamic IPs
2. Your app domain is already protected by Firebase's authorized domains

---

## ⚡ Quick Fix (If Restricted):

**Current Settings (BAD):**
```
API restrictions: Restrict key
  ☑ Firebase Authentication API
  ☑ Cloud Firestore API
  
Application restrictions: HTTP referrers
  - localhost
  - lpu-laundry-share.web.app
```

**Change To (GOOD):**
```
API restrictions: ● Don't restrict key

Application restrictions: ● None
```

---

## 🧪 After Saving:

1. **Wait 1-2 minutes** for changes to propagate
2. **Clear your browser cache** (Ctrl+Shift+Delete)
3. **Open your app in incognito mode:**
   ```
   https://laundry-sharing-platform-ghvkkkof9-durgasravan21-5868s-projects.vercel.app
   ```
4. **Open browser console** (F12)
5. **Look for these logs:**
   ```
   [Firebase] Config loaded: {...}
   [Firebase] App initialized successfully
   [Firebase] Auth initialized
   ```

---

## ✅ Success Indicators:

**Before Fix:**
- ❌ Error: "invalid-api-key"
- ❌ Error: "Missing App configuration value"
- ❌ Blank screen
- ❌ No Firebase logs in console

**After Fix:**
- ✅ No Firebase errors
- ✅ Login page loads
- ✅ Console shows: "[Firebase] App initialized successfully"
- ✅ Google Sign-in button works

---

## 🐛 If Still Not Working:

### Check 1: API Key Actually Saved
- Go back to the API key settings
- Verify it shows "Don't restrict key" and "None"
- If not, it didn't save - try again

### Check 2: Browser Cache
- Clear ALL browsing data (Ctrl+Shift+Delete)
- Select "All time"
- Check "Cached images and files"
- Clear

### Check 3: Vercel Deployment
- Go to: https://vercel.com/dashboard
- Check if latest deployment succeeded
- Look for green checkmark ✓

### Check 4: Console Errors
- Open F12 → Console tab
- Share screenshot if you see errors

---

## 📸 Need Help?

**Take screenshots of:**
1. API key settings page (after clicking "Browser key")
2. Any error messages in browser console
3. Vercel deployment status

Then I can tell you exactly what's wrong!

---

## 🎯 Why This Matters:

Firebase API keys are **meant to be public** (they're in your client-side code), but they can have restrictions:

1. **API restrictions** limit which Google/Firebase services the key can access
2. **Application restrictions** limit which domains can use the key

For development and Vercel deployment, we need NO restrictions because:
- Firebase uses multiple APIs internally
- Vercel domains are dynamic
- Security is handled by Firebase Auth and authorized domains list

Your actual security comes from:
- ✅ Firebase Authentication (users must login)
- ✅ Authorized domains list (only your domains can use Firebase Auth)
- ✅ Firestore security rules (database access control)
- ✅ Firebase Auth rules (who can login)

**The API key restrictions are just an extra layer that's causing issues!**

---

**Next Step:** Click on "Browser key" in Google Cloud Console and share screenshot of the settings page! 🚀
