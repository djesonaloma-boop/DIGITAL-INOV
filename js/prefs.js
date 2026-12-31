(async()=>{
const K="digital_inov_settings",lire=()=>{try{return JSON.parse(localStorage.getItem(K))||{}}catch{return{}}};
const s=lire(),R=document.documentElement;
const css=document.createElement("style");
css.textContent=(s.theme==="light"?"html{filter:invert(1) hue-rotate(180deg);background:#050914}img,video,iframe{filter:invert(1) hue-rotate(180deg)}":"")
+(s.theme==="black"?":root{--bg:#000!important;--surface:#0a0a0a!important;--surface2:#141414!important;--panel:#0a0a0a!important}body,header,nav{background:#000!important}":"")
+(s.accent?`:root{--cyan:${s.accent}!important;--blue:${s.accent}!important;--border:${s.accent}66!important}`:"")
+(s.fontSize==="large"?"body{zoom:1.12}":"");
document.head.append(css);
let site={};try{site=await(await fetch("/api/admin")).json()}catch{}
const taux=site.taux||2300;
const EN={"Tableau de bord": "Dashboard", "Mon compte": "My account", "Mon profil": "My profile", "Mon portefeuille": "My wallet", "Mes commandes": "My orders", "Mes projets": "My projects", "Notifications": "Notifications", "Commandes": "Orders", "Profil": "Profile", "Projets": "Projects", "Accueil": "Home", "Plus": "More", "Menu principal": "Main menu", "Nos services": "Our services", "Nos réalisations": "Our work", "Voir nos réalisations": "See our work", "Plus de paramètres": "More settings", "Déconnexion": "Log out", "Se déconnecter": "Log out", "Bonjour,": "Hello,", "ESPACE CLIENT": "CLIENT AREA", "SOLDE DISPONIBLE": "AVAILABLE BALANCE", "Dépôts en attente": "Pending deposits", "Retraits en attente": "Pending withdrawals", "＋ Faire un dépôt": "＋ Make a deposit", "↗ Faire un retrait": "↗ Withdraw", "Faire un dépôt": "Make a deposit", "Faire un retrait": "Withdraw", "Dernières transactions": "Latest transactions", "Aucune transaction pour le moment.": "No transactions yet.", "Informations du compte": "Account information", "Informations personnelles": "Personal information", "Nom complet": "Full name", "Nom": "Last name", "Pays": "Country", "Téléphone": "Phone", "Statut": "Status", "En cours": "In progress", "Terminés": "Completed", "Tout": "All", "Voir tout →": "See all →", "Chargement...": "Loading...", "Recharger mon portefeuille": "Top up my wallet", "Mon solde disponible": "My available balance", "Choisir le moyen de paiement": "Choose payment method", "Confirmer mon dépôt": "Confirm my deposit", "Mes demandes de dépôt": "My deposit requests", "ID de transaction": "Transaction ID", "Montant envoyé (FC)": "Amount sent (FC)", "Envoyer ma demande de dépôt →": "Send my deposit request →", "Numéro officiel de réception": "Official receiving number", "ENVOYER VOTRE ARGENT AU": "SEND YOUR MONEY TO", "COPIER": "COPY", "Disponible": "Available", "BIENTÔT": "COMING SOON", "Historique des mouvements": "Transaction history", "Demander un retrait de fonds": "Request a withdrawal", "Ajouter de l'argent à mon solde": "Add money to my balance", "Aide et assistance": "Help and support", "Questions fréquentes": "FAQ", "Nous contacter": "Contact us", "Conditions d'utilisation": "Terms of use", "Confidentialité": "Privacy", "Formations": "Training", "Tarifs et forfaits": "Prices and plans", "Espace VIP": "VIP area", "Langue et région": "Language and region", "Sécurité du compte": "Account security", "Paramètres": "Settings", "Apparence": "Appearance", "Sécurité": "Security", "Langue": "Language", "Se connecter →": "Sign in →", "Ouvrir": "Open", "Enregistrer": "Save", "Annuler": "Cancel", "Modifier": "Edit", "Copier": "Copy", "Services": "Services", "Dépôt portefeuille": "Wallet deposit", "Retrait portefeuille": "Wallet withdrawal", "Confirmé / approuvé": "Approved", "Refusé": "Rejected", "En attente": "Pending", "Marquer comme lu": "Mark as read", "✓ Marquer comme lu": "✓ Mark as read", "Supprimer": "Delete"};
function traiter(n){
 if(n.nodeType===1){if(!/SCRIPT|STYLE|TEXTAREA/.test(n.tagName))n.childNodes.forEach(traiter);return}
 if(n.nodeType!==3)return;let v=n.nodeValue;
 if(s.language==="en"&&EN[v.trim()])v=v.replace(v.trim(),EN[v.trim()]);
 if(s.devise==="USD"){const usd=x=>(Number(x.replace(/\s/g,"").replace(",","."))/taux).toFixed(2);
  if(n.parentElement?.id==="balance"&&/^[\d\s,.]+$/.test(v)){if(n.parentElement.dataset.usd!==v){v=usd(v);n.parentElement.dataset.usd=v;const u=n.parentElement.nextElementSibling;if(u)u.textContent="USD"}}
  else v=v.replace(/(\d[\d\s]*(?:,\d+)?)\s*(FC|CDF)\b/g,(_,x)=>usd(x)+" USD")}
 if(v!==n.nodeValue)n.nodeValue=v;
}
traiter(document.body);
new MutationObserver(l=>l.forEach(m=>m.type==="characterData"?traiter(m.target):m.addedNodes.forEach(traiter))).observe(document.body,{subtree:true,childList:true,characterData:true});
if(s.language)R.lang=s.language;
if(site.annonce){const b=document.createElement("div");b.textContent="📢 "+site.annonce;b.style.cssText="padding:10px;text-align:center;background:#1463ff;color:#fff";document.body.prepend(b)}
const zone=document.querySelector("#apparence .card");
if(zone){zone.insertAdjacentHTML("beforeend",`<div style="padding:15px"><p><label>💵 Devise <select id="devise"><option value="CDF">Franc congolais</option><option value="USD">Dollar américain</option></select></label></p><p><label>🖍️ Couleur des lignes <input type="color" id="accent" value="${s.accent||"#22d3ee"}"></label></p></div>`);
 document.getElementById("devise").value=s.devise||"CDF";
 const sauver=(k,v)=>{localStorage.setItem(K,JSON.stringify({...lire(),[k]:v}));location.reload()};
 for(const id of["devise","accent","language","fontSize"])document.getElementById(id)?.addEventListener("change",e=>sauver(id,e.target.value));
 document.querySelectorAll("[data-theme-choice]").forEach(b=>b.addEventListener("click",()=>sauver("theme",b.dataset.themeChoice)));
}
})();
// Icône visible à côté du nom du site (ou du titre) sur chaque page.
(()=>{const c=document.querySelector(".logo,.brand");if(!c||document.querySelector('img[src*="icon.png"]'))return;
const i=new Image();i.src="/icon.png";i.alt="";i.style.cssText="width:28px;height:28px;border-radius:6px;vertical-align:middle;margin-right:8px";c.prepend(i)})();
