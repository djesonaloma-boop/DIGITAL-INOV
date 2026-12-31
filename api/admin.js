// GET : réglages publics. POST : réservé à l'admin (code dans la variable Vercel ADMIN_CODE).
import { createHash, timingSafeEqual } from "node:crypto";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const hash = v => createHash("sha256").update(String(v)).digest();
const COL = { deposits: "inov_deposit_requests", withdrawals: "inov_withdrawal_requests",
  orders: "serviceRequests", vip: "inov_vip_requests", messages: "inov_contact_messages",
  transactions: "inov_transactions", projects: "inov_projects" };
const STATUTS = { deposits: ["approved", "rejected"], withdrawals: ["approved", "rejected"],
  vip: ["approved", "rejected"], orders: ["processing", "completed", "cancelled"] };
const LIBELLE = { approved: "confirmée", rejected: "refusée", processing: "en cours", completed: "terminée", cancelled: "annulée" };
class Refus extends Error {}

const iso = v => v?.toDate ? v.toDate().toISOString() : v ?? null;
async function lire(db, nom) {
  return (await db.collection(nom).get()).docs
    .map(d => { const x = d.data(); return { ...x, id: d.id, createdAt: iso(x.createdAt) }; })
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

// Une transaction : impossible de confirmer deux fois la même demande.
async function changer(db, section, id, status) {
  if (!STATUTS[section]?.includes(status) || typeof id !== "string" || !id || id.includes("/"))
    throw new Refus("Demande invalide.");
  const ref = db.collection(COL[section]).doc(id);
  await db.runTransaction(async t => {
    const d = (await t.get(ref)).data();
    if (!d) throw new Refus("Demande introuvable.");
    const avant = d.status || "pending";
    const ouvert = section === "orders" ? ["pending", "accepted", "processing"] : ["pending"];
    if (!ouvert.includes(avant) || avant === status) throw new Refus("Cette demande est déjà traitée.");
    let wallet, solde;
    const argent = status === "approved" && (section === "deposits" || section === "withdrawals");
    if (argent) {
      const montant = Number(d.amount);
      if (!(montant > 0) || !d.userId || String(d.userId).includes("/")) throw new Refus("Montant ou client invalide.");
      wallet = db.collection("inov_wallets").doc(d.userId);
      const w = (await t.get(wallet)).data() || {};
      solde = Number(w.balance || 0) + (section === "deposits" ? montant : -montant);
      if (solde < 0) throw new Refus("Solde insuffisant pour ce retrait.");
    }
    const maj = { status, updatedAt: FieldValue.serverTimestamp() };
    if (section === "vip") maj.activationStatus = status === "approved" ? "active" : "not_activated";
    t.update(ref, maj);
    if (argent) {
      t.set(wallet, { balance: solde }, { merge: true });
      t.set(db.collection("inov_users").doc(d.userId), { balance: solde }, { merge: true });
      t.set(db.collection("inov_transactions").doc(section + "_" + id), { userId: d.userId,
        type: section === "deposits" ? "deposit" : "withdrawal", amount: Number(d.amount),
        status, createdAt: FieldValue.serverTimestamp() });
    }
    if (d.userId) t.set(db.collection("inov_notifications").doc(), { userId: d.userId, read: false,
      type: { deposits: "deposit", withdrawals: "withdrawal", orders: "order", vip: "payment" }[section],
      title: "Mise à jour de votre demande", message: "Votre demande est " + LIBELLE[status] + ".",
      createdAt: FieldValue.serverTimestamp() });
  });
}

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
    if (action === "update_status") {
      await changer(db, req.body.section, req.body.id, req.body.status);
      return res.json({ message: "Demande mise à jour." });
    }
    if (action === "reply_message") {
      const { id, reply } = req.body;
      if (typeof id !== "string" || !id || id.includes("/") || !reply) throw new Refus("Réponse invalide.");
      await db.collection(COL.messages).doc(id).update({ adminReply: String(reply).slice(0, 2000), status: "answered" });
      return res.json({ message: "Réponse enregistrée." });
    }
    if (action === "list" && req.body.section !== "users") {
      const nom = COL[req.body.section];
      if (!nom) throw new Refus("Cette rubrique n'est pas encore branchée au serveur.");
      return res.json({ items: await lire(db, nom) });
    }
    if (action === "overview") {
      const [dep, ret, cmd, vip, msg, form, wal, comptes] = await Promise.all([
        ...["inov_deposit_requests", "inov_withdrawal_requests", "serviceRequests", "inov_vip_requests",
          "inov_contact_messages", "inov_training_pdfs", "inov_wallets"].map(n => lire(db, n)),
        lire(db, "inov_users")]);
      const attente = l => l.filter(x => (x.status || "pending") === "pending").length;
      const somme = (l, k = "amount") => l.reduce((s, x) => s + Number(x[k] || 0), 0);
      const ok = l => l.filter(x => x.status === "approved");
      return res.json({ balance: somme(wal, "balance"), deposits: somme(ok(dep)), withdrawals: somme(ok(ret)),
        revenue: somme(ok(vip)), counts: { users: comptes.length, depositsPending: attente(dep),
          withdrawalsPending: attente(ret), orders: cmd.length, vipPending: attente(vip),
          messages: msg.length, training: form.length } });
    }
    if (action && action !== "list") throw new Refus("Cette fonction n'est pas encore disponible.");
    const soldes = new Map((await db.collection("inov_wallets").get()).docs.map(d => [d.id, d.data().balance]));
    const users = [];
    let page;
    do {
      const r = await getAuth().listUsers(1000, page);
      users.push(...r.users); page = r.pageToken;
    } while (page);
    const profils = new Map((await db.collection("inov_users").get()).docs.map(d => [d.id, d.data()]));
    return res.json({ users: users.map(u => {
      const p = profils.get(u.uid) || {};
      return { uid: u.uid, balance: soldes.get(u.uid) || 0, nom: u.displayName || p.displayName || "", email: u.email || "",
        tel: u.phoneNumber || p.telephone || "", pays: p.pays || "", age: p.age || "",
        methode: u.providerData.map(x => x.providerId === "google.com" ? "Google" : "Mot de passe").join(", "),
        inscrit: u.metadata.creationTime, vu: u.metadata.lastRefreshTime || u.metadata.lastSignInTime };
    }) });
  } catch (e) {
    if (e instanceof Refus) return res.status(400).json({ message: e.message });
    console.error("admin :", e.message);
    return res.status(500).json({ message: "Erreur serveur." });
  }
}
