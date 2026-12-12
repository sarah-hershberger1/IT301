// Shared Firebase connection for the library and song-details pages.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyBUHP0udhFJcpB9Aj4QiI692HMBhorVf6Q",
    authDomain: "rhythmikitty-605d4.firebaseapp.com",
    projectId: "rhythmikitty-605d4",
    storageBucket: "rhythmikitty-605d4.firebasestorage.app",
    messagingSenderId: "1074013590746",
    appId: "1:1074013590746:web:f7a126ddf869d6ee3201e3"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
