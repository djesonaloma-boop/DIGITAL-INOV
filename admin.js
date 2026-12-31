// GET : réglages publics. POST : réservé à l'admin (code dans la variable Vercel ADMIN_CODE).
import { createHash, timingSafeEqual } from "node:crypto";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const hash = v => createHash("sha256").update(String(v)).digest();

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (!getApps().length) initializeApp({ credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n") }) });
    const db = getFirestore();
    const site = db.collection("inov_public").doc("site");
    if (req.method === "GET") return res.json((await site.get()).data() || {});
    if (req.method !== "POST") return res.status(405).end();

    const ip = String(req.headers["x-real-ip"] || "inconnu");
    const ref = db.collection("inov_loginAttempts").doc(hash("admin" + ip).toString("hex"));
    const now = Date.now();
    let { count = 0, debut = now } = (await ref.get()).data() || {};
    if (now - debut > 900000) { count = 0; debut = now; }
    if (count >= 5) return res.status(429).json({ message: "Bloqué 15 minutes." });
    const { code, action, annonce, taux } = req.body || {};
    if (!process.env.ADMIN_CODE || !timingSafeEqual(hash(code), hash(process.env.ADMIN_CODE))) {
      await ref.set({ count: count + 1, debut });
      return res.status(401).json({ message: "Code incorrect." });
    }
    if (action === "publier") {
      const t = Number(taux);
      if (!(t > 0)) return res.status(400).json({ message: "Taux invalide." });
      await site.set({ annonce: String(annonce || "").slice(0, 500), taux: t });
      return res.json({ message: "Publié pour tout le monde." });
    }
    const users = [];
    let page;
    do {
      const r = await getAuth().listUsers(1000, page);
      users.push(...r.users); page = r.pageToken;
    } while (page);
    const profils = new Map((await db.collection("inov_users").get()).docs.map(d => [d.id, d.data()]));
    return res.json({ users: users.map(u => {
      const p = profils.get(u.uid) || {};
      return { nom: u.displayName || p.displayName || "", email: u.email || "",
        tel: u.phoneNumber || p.telephone || "", pays: p.pays || "", age: p.age || "",
        methode: u.providerData.map(x => x.providerId === "google.com" ? "Google" : "Mot de passe").join(", "),
        inscrit: u.metadata.creationTime, vu: u.metadata.lastRefreshTime || u.metadata.lastSignInTime };
    }) });
  } catch (e) {
    console.error("admin :", e.message);
    return res.status(500).json({ message: "Erreur serveur." });
  }
}
