import {firebaseConfig} from "./firebase-config.js";
import {initializeApp,getApps} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
const app=getApps()[0]||initializeApp(firebaseConfig);
const stop=onAuthStateChanged(getAuth(app),u=>{stop();if(u)location.replace("dashboard.html")});
