/* ==========================================================================
   FIREBASE PUBLIC WEB CONFIGURATION (Centralized)
   Replace placeholder strings below with your real Firebase Web App config from:
   Firebase Console → Project Settings → General → Your apps → Web app (</>)

   SECURITY NOTE:
   - Public Web App config below identifies your Firebase project (safe in frontend).
   - Data protection is enforced by firestore.rules and database.rules.json.
   - Private Admin SDK credentials NEVER belong here — set them ONLY as server
     environment variables in Netlify for netlify/functions/admin-users.js.
   ========================================================================== */

window.ABPortfolio = window.ABPortfolio || {};

window.ABPortfolio.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCQtMUNe9rSKpqoYFDSNxfjPPzAh4xxq04',
  authDomain: 'abhi-portfolio-4147e.firebaseapp.com',
  databaseURL: 'https://abhi-portfolio-4147e-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'abhi-portfolio-4147e',
  storageBucket: 'abhi-portfolio-4147e.firebasestorage.app',
  messagingSenderId: '10737411807',
  appId: '1:10737411807:web:636f187b74c61e0ee02b6a',
  measurementId: 'G-P4YP32ES03'
};

window.ABPortfolio.isFirebaseConfigured = function () {
  const c = window.ABPortfolio.FIREBASE_CONFIG;
  if (!c || !c.apiKey || !c.projectId || !c.authDomain) return false;
  if (String(c.apiKey).startsWith('YOUR_') || String(c.projectId).startsWith('YOUR_')) return false;
  return true;
};

/* Exact Cloud Firestore Database ID (Enterprise / Native named DB: 'default') */
window.ABPortfolio.FIRESTORE_DATABASE_ID = 'default';

/* Auto-route serverless endpoints for Vercel (/api/*) vs Netlify (/.netlify/functions/*) */
const isNetlifyHost = typeof window !== 'undefined' && /netlify\.app$/i.test(window.location.hostname);
window.ABPortfolio.ADMIN_USERS_ENDPOINT = isNetlifyHost ? '/.netlify/functions/admin-users' : '/api/admin-users';
window.ABPortfolio.HEALTH_ENDPOINT = isNetlifyHost ? '/.netlify/functions/system-health' : '/api/system-health';
