import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

export const usingEmulators =
  (import.meta.env.DEV || import.meta.env.MODE === 'demo')
  && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

const liveConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
};

let auth = null;
let db = null;
let firebaseSetupError = '';

if (usingEmulators || [liveConfig.apiKey, liveConfig.authDomain, liveConfig.projectId, liveConfig.appId].every(value => value?.trim())) {
  try {
    const app = initializeApp(
      usingEmulators ? { projectId: 'demo-accessflow', apiKey: 'demo-accessflow', appId: 'demo-accessflow', authDomain: '127.0.0.1:9099' } : liveConfig,
    );
    auth = getAuth(app);
    db = getFirestore(app);
    if (usingEmulators) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
  } catch {
    firebaseSetupError = 'Firebase could not start. Verify the web app settings in .env.local and restart AccessFlow.';
  }
} else {
  firebaseSetupError = 'Firebase is not configured. Set the web app values in .env.local using the setup guide, then restart AccessFlow.';
}
export { auth, db, firebaseSetupError };
