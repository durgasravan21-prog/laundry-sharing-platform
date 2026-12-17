import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey:            "AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY",
  authDomain:        "lpu-laundry-share.firebaseapp.com",
  projectId:         "lpu-laundry-share",
  storageBucket:     "lpu-laundry-share.firebasestorage.app",
  messagingSenderId: "812717172437",
  appId:             "1:812717172437:web:a19d6fdd89ab39bfa9a45c",
  measurementId:     "G-DN6WSLCJNR",
};

console.log('Initializing Firebase with config:', { projectId: firebaseConfig.projectId, authDomain: firebaseConfig.authDomain });

const app = initializeApp(firebaseConfig);
console.log('Firebase initialized successfully');

// Analytics only in browser
isSupported().then(yes => yes && getAnalytics(app)).catch((e) => console.log('Analytics not supported:', e));

export const auth = getAuth(app);
const provider = new GoogleAuthProvider();
// Remove domain hint to allow all Gmail accounts
// provider.setCustomParameters({ hd: 'lpu.in' });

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
