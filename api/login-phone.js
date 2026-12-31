// POST /api/auth/login-phone  { phone, password } -> { customToken }
// Fonctionne seulement pour un numéro déjà vérifié par SMS et lié au compte Firebase.
import { createHash } from "node:crypto";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const MAX_ESSAIS = 5;
const FENETRE_MS = 15 * 60 * 1000;
const REFUS = "Numéro ou mot de passe incorrect.";

function admin() {
  if (!getApps().length) {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
      })
    });
  }
  return { auth: getAuth(), db: getFirestore() };
}

// Compte les essais pour bloquer les attaques par devinette.
async function autorise(db, cle) {
  const id = createHash("sha256").update(cle).digest("hex");
  const ref = db.collection("inov_loginAttempts").doc(id);
  return db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    const now = Date.now();
    let { count = 0, debut = now } = doc.data() || {};
    if (now - debut > FENETRE_MS) { count = 0; debut = now; }
    if (count >= MAX_ESSAIS) return false;
    t.set(ref, { count: count + 1, debut });
    return true;
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ message: "Méthode non autorisée." });
  }

  try {
    const { phone, password } = req.body || {};
    if (typeof phone !== "string" || typeof password !== "string" || password.length > 128) {
      return res.status(400).json({ message: "Données invalides." });
    }
    const numero = phone.replace(/[\s().-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(numero)) {
      return res.status(400).json({ message: "Écrivez le numéro avec l'indicatif, ex : +243..." });
    }

    const { auth, db } = admin();
    const ip = String(req.headers["x-forwarded-for"] || "inconnu").split(",")[0].trim();
    if (!(await autorise(db, "ip:" + ip)) || !(await autorise(db, "tel:" + numero))) {
      return res.status(429).json({ message: "Trop de tentatives. Réessayez dans 15 minutes." });
    }

    let user;
    try {
      user = await auth.getUserByPhoneNumber(numero);
    } catch (e) {
      if (e.code === "auth/user-not-found") return res.status(401).json({ message: REFUS });
      throw e;
    }
    if (!user.email || user.disabled) return res.status(401).json({ message: REFUS });

    const r = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + process.env.FIREBASE_API_KEY,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password, returnSecureToken: true })
      }
    );
    if (!r.ok) return res.status(401).json({ message: REFUS });

    return res.status(200).json({ customToken: await auth.createCustomToken(user.uid) });
  } catch (error) {
    console.error("login-phone :", error.code || error.message);
    return res.status(500).json({ message: "Erreur du serveur. Réessayez plus tard." });
  }
}
