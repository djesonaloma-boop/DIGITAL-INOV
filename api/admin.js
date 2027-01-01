// GET : réglages publics. POST : réservé à l'admin (code dans la variable Vercel ADMIN_CODE).
import { createHash, timingSafeEqual } from "node:crypto";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const hash = v => createHash("sha256").update(String(v)).digest();
const COL = { deposits: "inov_deposit_requests", withdrawals: "inov_withdrawal_requests",
  orders: "serviceRequests", vip: "inov_vip_requests", messages: "inov_contact_messages",
  transactions: "inov_transactions", projects: "inov_projects",
  services: "inov_services", training: "inov_training_pdfs", notifications: "inov_notifications",
  api: "serviceRequests", complaints: "inov_contact_messages", security: "inov_admin_logs",
  finance: "inov_transactions" };
const STATUTS = { deposits: ["approved", "rejected"], withdrawals: ["approved", "rejected"],
  vip: ["approved", "rejected"], orders: ["processing", "completed", "cancelled"], api: ["processing", "completed", "cancelled"] };
const LIBELLE = { approved: "confirmée", rejected: "refusée", processing: "en cours", completed: "terminée", cancelled: "annulée" };
class Refus extends Error {}

const iso = v => v?.toDate ? v.toDate().toISOString() : v ?? null;
async function lire(db, nom) {
  return (await db.collection(nom).get()).docs
    .map(d => { const x = d.data(); return { ...x, id: d.id, createdAt: iso(x.createdAt) }; })
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

const texte = (v, n) => String(v ?? "").trim().slice(0, n);
const bonId = id => typeof id === "string" && id !== "" && !id.includes("/");
const https = v => { const u = texte(v, 1000); if (u && !u.startsWith("https://")) throw new Refus("L'adresse doit commencer par https://"); return u; };

async function tousLesComptes() {
  const users = []; let page;
  do { const r = await getAuth().listUsers(1000, page); users.push(...r.users); page = r.pageToken; } while (page);
  return users;
}

// Actions qui modifient les données. Retourne null si l'action est inconnue.
async function agir(db, site, b) {
  const { action, id } = b;
  const maintenant = FieldValue.serverTimestamp();
  // Autorisation d'envoi vers Cloudinary : la clé secrète reste sur le serveur.
  if (action === "sign_upload") {
    const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = process.env;
    if (!cloud || !apiKey || !secret) throw new Refus("Stockage non configuré : ajoute les 3 variables CLOUDINARY dans Vercel, puis redéploie.");
    const timestamp = Math.floor(Date.now() / 1000);
    return { cloud, apiKey, timestamp, signature: createHash("sha1").update("timestamp=" + timestamp + secret).digest("hex") };
  }
  // PDF gardé dans Firestore, en morceaux (un document est limité à 1 Mo).
  if (action === "pdf_part") {
    const { fileId, index, data } = b;
    if (!/^[a-z0-9]{10,40}$/.test(fileId) || !Number.isInteger(index) || index < 0 || index > 14
      || typeof data !== "string" || !data || data.length > 950000) throw new Refus("Morceau de fichier invalide.");
    await db.collection("inov_files").doc(fileId + "_" + index).set({ d: Buffer.from(data, "base64") });
    return { message: "ok" };
  }
  if (action === "save_service") {
    const s = b.service || {};
    if (!texte(s.name, 100) || !(Number(s.price) >= 0) || (s.id && !bonId(s.id))) throw new Refus("Service invalide.");
    const ref = s.id ? db.collection(COL.services).doc(s.id) : db.collection(COL.services).doc();
    await ref.set({ name: texte(s.name, 100), category: texte(s.category, 100), price: Number(s.price),
      description: texte(s.description, 3000), active: s.active !== false,
      ...(s.id ? {} : { createdAt: maintenant }) }, { merge: true });
    return { message: "Service enregistré." };
  }
  if (action === "create_training") {
    const f = b.training || {};
    const pdf = /^firestore:[a-z0-9]{10,40}:([1-9]|1[0-5])$/.test(f.fileUrl);
    if (!texte(f.title, 150) || !(pdf || https(f.fileUrl))) throw new Refus("Titre et fichier obligatoires.");
    await db.collection(COL.training).doc().set({ title: texte(f.title, 150), category: texte(f.category, 100),
      description: texte(f.description, 3000), lesson: texte(f.lesson, 100), fileUrl: pdf ? f.fileUrl : https(f.fileUrl),
      published: f.published === true, createdAt: maintenant });
    return { message: "Formation enregistrée." };
  }
  if (action === "update_training") {
    if (!bonId(id)) throw new Refus("Formation invalide.");
    await db.collection(COL.training).doc(id).update({ published: b.published === true });
    return { message: "Formation modifiée." };
  }
  if (action === "delete") {
    if (!["services", "training", "notifications"].includes(b.section) || !bonId(id)) throw new Refus("Suppression non autorisée.");
    const ref = db.collection(COL[b.section]).doc(id);
    if (b.section === "training") {
      const [type, fileId, n] = String((await ref.get()).data()?.fileUrl || "").split(":");
      if (type === "firestore") for (let i = 0; i < Number(n); i++) await db.collection("inov_files").doc(fileId + "_" + i).delete();
    }
    await ref.delete();
    return { message: "Supprimé." };
  }
  if (action === "send_message" || action === "send_notification") {
    const n = b.notification || {};
    if (!texte(n.title, 150) || !texte(n.message, 3000)) throw new Refus("Titre et message obligatoires.");
    let uids;
    if (n.target === "all") uids = (await tousLesComptes()).map(u => u.uid);
    else {
      uids = [];
      for (const v of texte(n.userId, 3000).split(",").map(x => x.trim()).filter(Boolean)) {
        const u = await (v.includes("@") ? getAuth().getUserByEmail(v) : getAuth().getUser(v)).catch(() => null);
        if (!u) throw new Refus("Destinataire introuvable : " + v);
        uids.push(u.uid);
      }
    }
    if (!uids.length) throw new Refus("Aucun destinataire.");
    const lien = texte(n.link, 300);
    if (lien && !/^[a-z0-9_-]+\.html$/i.test(lien)) throw new Refus("Page à ouvrir invalide (exemple : dashboard.html).");
    const piece = https(n.attachmentUrl);
    for (let i = 0; i < uids.length; i += 450) {
      const lot = db.batch();
      for (const userId of uids.slice(i, i + 450)) lot.set(db.collection(COL.notifications).doc(), {
        userId, title: texte(n.title, 150), message: texte(n.message, 3000) + (piece ? "\n" + piece : ""),
        type: "message", link: lien || "notifications.html", read: false, createdAt: maintenant });
      await lot.commit();
    }
    return { message: "Envoyé à " + uids.length + " utilisateur(s)." };
  }
  if (action === "save_settings") {
    const s = b.settings || {};
    await site.set({ nom: texte(s.name, 100), whatsapp: texte(s.phone, 30) }, { merge: true });
    return { message: "Paramètres enregistrés." };
  }
  if (String(action).startsWith("user_")) {
    const uid = b.userId;
    if (!bonId(uid)) throw new Refus("Utilisateur invalide.");
    const u = await getAuth().getUser(uid);
    if (action === "user_details") return { message: "Profil chargé.", user: {
      uid, nom: u.displayName || "", email: u.email || "", suspendu: u.disabled,
      ...(await db.collection("inov_users").doc(uid).get()).data() } };
    if (action === "user_reset_password") {
      if (!u.email) throw new Refus("Ce compte n'a pas d'e-mail.");
      return { message: "Lien créé.", link: await getAuth().generatePasswordResetLink(u.email) };
    }
    if (action === "user_suspend" || action === "user_activate") {
      const bloque = action === "user_suspend";
      await getAuth().updateUser(uid, { disabled: bloque });
      if (bloque) await getAuth().revokeRefreshTokens(uid);
      await db.collection("inov_users").doc(uid).set({ status: bloque ? "suspended" : "active" }, { merge: true });
      return { message: bloque ? "Compte suspendu." : "Compte réactivé." };
    }
    if (action === "user_delete") {
      const solde = Number((await db.collection("inov_wallets").doc(uid).get()).data()?.balance || 0);
      if (solde > 0) throw new Refus("Impossible : ce compte a encore de l'argent. Suspends-le plutôt.");
      await getAuth().deleteUser(uid);
      await db.collection("inov_users").doc(uid).delete();
      return { message: "Compte supprimé." };
    }
  }
  return null;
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
    const commande = section === "orders" || section === "api";
    const ouvert = commande ? ["pending", "accepted", "processing"] : ["pending"];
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
      type: { deposits: "deposit", withdrawals: "withdrawal", orders: "order", api: "order", vip: "payment" }[section],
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
    const journal = () => db.collection("inov_admin_logs").doc().set({ action: String(action),
      title: String(action), userId: String(req.body.userId || req.body.id || ""), createdAt: FieldValue.serverTimestamp() });
    if (action === "publier") {
      const t = Number(taux);
      if (!(t > 0)) return res.status(400).json({ message: "Taux invalide." });
      await site.set({ annonce: String(annonce || "").slice(0, 500), taux: t }, { merge: true });
      await journal();
      return res.json({ message: "Publié pour tout le monde." });
    }
    if (action === "update_status") {
      await changer(db, req.body.section, req.body.id, req.body.status);
      await journal();
      return res.json({ message: "Demande mise à jour." });
    }
    if (action === "reply_message") {
      const { id, reply } = req.body;
      if (typeof id !== "string" || !id || id.includes("/") || !reply) throw new Refus("Réponse invalide.");
      await db.collection(COL.messages).doc(id).update({ adminReply: String(reply).slice(0, 2000), status: "answered" });
      await journal();
      return res.json({ message: "Réponse enregistrée." });
    }
    if (action === "list" && req.body.section !== "users") {
      const nom = COL[req.body.section];
      if (!nom) throw new Refus("Cette rubrique n'est pas encore branchée au serveur.");
      let items = await lire(db, nom);
      if (req.body.section === "api") items = items.filter(x => x.category === "api_software_subscription");
      if (req.body.section === "complaints") items = items.filter(x => /r[ée]clam|plainte|probl[èe]me/i.test(x.subject || ""));
      return res.json({ items });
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
    const fait = await agir(db, site, req.body);
    if (fait) {
      if (action !== "user_details" && action !== "sign_upload" && action !== "pdf_part") await journal();
      return res.json(fait);
    }
    if (action && action !== "list") throw new Refus("Cette fonction n'est pas encore disponible.");
    const soldes = new Map((await db.collection("inov_wallets").get()).docs.map(d => [d.id, d.data().balance]));
    const users = await tousLesComptes();
    const reglages = (await site.get()).data() || {};
    const profils = new Map((await db.collection("inov_users").get()).docs.map(d => [d.id, d.data()]));
    return res.json({ ...reglages, users: users.map(u => {
      const p = profils.get(u.uid) || {};
      return { uid: u.uid, status: u.disabled ? "suspended" : "active", balance: soldes.get(u.uid) || 0, nom: u.displayName || p.displayName || "", email: u.email || "",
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
