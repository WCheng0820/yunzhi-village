// Paste your Firebase web app config here (Firebase console → Project settings → Your apps → Web app).
// These values are not secrets: Firebase web config is meant to ship to the browser.
// Access is protected by Firestore rules (firestore.rules) and Authentication's authorised domains.
// While apiKey still starts with "YOUR_", the game runs with on-device saves only.
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  appId: 'YOUR_APP_ID',
};
