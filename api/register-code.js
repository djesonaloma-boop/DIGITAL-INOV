// POST /api/register-code
//  { action:"send", email }                              -> envoie un code à 5 chiffres
//  { action:"verify", email, code, password | idToken }  -> vérifie puis crée / confirme le compte
import { createHash, randomInt } from "node:crypto";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const DUREE = 10 * 60 * 1000;
const hache = t => createHash("sha256").update(t).digest("hex");

function admin() {
  if (!getApps().length) initializeApp({ credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
  }) });
  return { auth: getAuth(), db: getFirestore() };
}

// Au maximum "max" essais par heure pour une même clé.
async function limite(db, cle, max) {
  const ref = db.collection("inov_loginAttempts").doc(hache(cle));
  return db.runTransaction(async t => {
    const now = Date.now();
    let { count = 0, debut = now } = (await t.get(ref)).data() || {};
    if (now - debut > 3600000) { count = 0; debut = now; }
    if (count >= max) return false;
    t.set(ref, { count: count + 1, debut });
    return true;
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const dire = (statut, message) => res.status(statut).json({ message });
  if (req.method !== "POST") return dire(405, "Méthode non autorisée.");

  try {
    const { action, code, password, idToken } = req.body || {};
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return dire(400, "Adresse e-mail invalide.");

    const { auth, db } = admin();
    const ref = db.collection("inov_email_codes").doc(hache(email));

    if (action === "send") {
      const { BREVO_API_KEY, MAIL_FROM } = process.env;
      if (!BREVO_API_KEY || !MAIL_FROM) return dire(500, "Envoi d'e-mail non configuré (BREVO_API_KEY et MAIL_FROM).");
      const ip = String(req.headers["x-forwarded-for"] || "inconnu").split(",")[0].trim();
      if (!(await limite(db, "code-ip:" + ip, 15)) || !(await limite(db, "code:" + email, 5)))
        return dire(429, "Trop de demandes. Réessayez dans une heure.");

      const nouveau = String(randomInt(0, 100000)).padStart(5, "0");
      await ref.set({ h: hache(email + nouveau), expire: Date.now() + DUREE, essais: 0 });
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": BREVO_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: "DIGITAL INOV", email: MAIL_FROM }, to: [{ email }],
          subject: "Votre code DIGITAL INOV : " + nouveau,
          textContent: "Votre code de vérification est " + nouveau + ". Il est valable 10 minutes."
        })
      });
      if (!r.ok) return dire(502, "L'e-mail n'a pas pu être envoyé.");
      return dire(200, "Code envoyé.");
    }

    if (action !== "verify") return dire(400, "Action inconnue.");

    let compte = null;
    if (idToken) {
      compte = await auth.verifyIdToken(idToken);
      if (String(compte.email).toLowerCase() !== email) return dire(403, "Adresse différente du compte Google.");
    } else if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      return dire(400, "Mot de passe invalide.");
    }

    const juste = await db.runTransaction(async t => {
      const d = (await t.get(ref)).data();
      if (!d || Date.now() > d.expire || d.essais >= 5) return false;
      if (d.h !== hache(email + String(code))) { t.update(ref, { essais: d.essais + 1 }); return false; }
      t.delete(ref);
      return true;
    });
    if (!juste) return dire(401, "Code incorrect ou expiré.");

    if (compte) await auth.updateUser(compte.uid, { emailVerified: true });
    else await auth.createUser({ email, password, emailVerified: true });
    return dire(200, "Adresse vérifiée.");
  } catch (e) {
    if (e.code === "auth/email-already-exists") return dire(409, "Cette adresse possède déjà un compte.");
    console.error("register-code :", e.code || e.message);
    return dire(500, "Erreur du serveur. Réessayez plus tard.");
  }
}
