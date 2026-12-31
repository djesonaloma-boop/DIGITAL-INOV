import {initializeApp,getApps} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
// Configuration WEB du projet Firebase digital-inov (publique par conception).
// La sécurité vient de firestore.rules.
// Ne mets JAMAIS la clé privée (compte de service) dans ce fichier.
export const firebaseConfig = {
  apiKey: "AIzaSyA7yDGji6TFLQ_vlhmFbA7vILIJnIlN_K4",
  authDomain: "digital-inov.firebaseapp.com",
  projectId: "digital-inov",
  storageBucket: "digital-inov.firebasestorage.app",
  messagingSenderId: "268303954097",
  appId: "1:268303954097:web:ac2811385f864cc521b290",
  measurementId: "G-SYQM2R5WLJ"
};
export const app = getApps()[0] || initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
