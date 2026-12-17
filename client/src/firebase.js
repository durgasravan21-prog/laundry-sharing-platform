import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY",
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "lpu-laundry-share.firebaseapp.com",
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID || "lpu-laundry-share",
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "lpu-laundry-share.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "812717172437",
  appId:             import.meta.env.VITE_FIREBASE_APP_ID || "1:812717172437:web:a19d6fdd89ab39bfa9a45c",
  measurementId:     import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-DN6WSLCJNR",
};

const app = initializeApp(firebaseConfig);

// Analytics only in browser
isSupported().then(yes => yes && getAnalytics(app));

export const auth     = getAuth(app);
const provider        = new GoogleAuthProvider();
// Hint Google to show only @lpu.in accounts
provider.setCustomParameters({ hd: 'lpu.in' });

export const signInWithGoogle = async () => {
  const result = await signInWithPopup(auth, provider);
  return {
    email: result.user.email,
    name:  result.user.displayName || result.user.email.split('@')[0],
    photo: result.user.photoURL,
    uid:   result.user.uid,
  };
};

export const firebaseSignOut = () => signOut(auth);
