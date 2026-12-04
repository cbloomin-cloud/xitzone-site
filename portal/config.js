// Xitzone client portal settings.
// FIREBASE: paste the web app config from Firebase console > Project settings > Your apps.
// Add ?demo=1 to the URL for demo mode (fake clients, data stays in this browser only).
// The apiKey is not a secret: it only identifies the project. Access is controlled by
// the Firestore security rules in tools/firestore.rules.
export const FIREBASE = {
  apiKey: "AIzaSyCZ1ug-XONmrL0sB3hbhAzyvatBjQ_4iOM",
  authDomain: "xitzone-portal.firebaseapp.com",
  projectId: "xitzone-portal",
  storageBucket: "xitzone-portal.firebasestorage.app",
  messagingSenderId: "506862630175",
  appId: "1:506862630175:web:c3137b5a103fe2e0976c2a"
};

// The one account that gets the coach dashboard. Must match tools/firestore.rules.
export const COACH_EMAIL = "caydrick@xitzone.com";

// Where check-in notices are emailed (via FormSubmit, same as the contact form).
export const NOTIFY_EMAIL = "caydrick@xitzone.com";

export const SITE_URL = "https://www.xitzone.com/portal/";
