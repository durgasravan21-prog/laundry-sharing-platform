import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';

// Direct Firebase configuration - no imports, no env vars
const firebaseConfig = {
  apiKey: "AIzaSyDUxk83E5xdFdbUrVVA3qj539F6eZaouwY",
  authDomain: "lpu-laundry-share.firebaseapp.com",
  projectId: "lpu-laundry-share",
  storageBucket: "lpu-laundry-share.firebasestorage.app",
  messagingSenderId: "812717172437",
  appId: "1:812717172437:web:a19d6fdd89ab39bfa9a45c",
  measurementId: "G-DN6WSLCJNR"
};

// Validate config before using
if (!firebaseConfig.projectId || !firebaseConfig.apiKey) {
  throw new Error('Firebase configuration is invalid');
}

console.log('[Firebase] Config loaded:', firebaseConfig);

let app;
let auth;

try {
  app = initializeApp(firebaseConfig);
  console.log('[Firebase] App initialized successfully');
  auth = getAuth(app);
  console.log('[Firebase] Auth initialized');
  
  // Try analytics with error handling
  isSupported()
    .then(supported => {
      if (supported) {
        getAnalytics(app);
        console.log('[Firebase] Analytics enabled');
      }
    })
    .catch(e => console.log('[Firebase] Analytics not available:', e.message));
} catch (error) {
  console.error('[Firebase] Initialization error:', error);
  throw error;
}

export { auth };

const provider = new GoogleAuthProvider();

export const signInWithGoogle = async () => {
  console.log('[Firebase] Starting Google sign-in...');
  try {
    const result = await signInWithPopup(auth, provider);
    console.log('[Firebase] Sign-in successful');
    return {
      email: result.user.email,
      name: result.user.displayName || result.user.email.split('@')[0],
      photo: result.user.photoURL,
      uid: result.user.uid,
    };
  } catch (error) {
    console.error('[Firebase] Sign-in error:', error);
    throw error;
  }
};

export const firebaseSignOut = () => {
  console.log('[Firebase] Signing out...');
  return signOut(auth);
};
