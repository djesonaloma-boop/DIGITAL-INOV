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
const EN={"Accueil":"Home","Services":"Services","Projets":"Projects","Profil":"Profile","Plus":"More","Paramètres ⚙️":"Settings ⚙️","Mon compte":"My account","Apparence":"Appearance","Sécurité":"Security","Langue":"Language","Se connecter →":"Sign in →","Tableau de bord":"Dashboard","Mon profil":"My profile","Commandes":"Orders","Ouvrir":"Open","Enregistrer":"Save","Mon portefeuille":"My wallet","Mes commandes":"My orders","Se déconnecter":"Log out"};
function traiter(n){
 if(n.nodeType===1){if(!/SCRIPT|STYLE|TEXTAREA/.test(n.tagName))n.childNodes.forEach(traiter);return}
 if(n.nodeType!==3)return;let v=n.nodeValue;
 if(s.language==="en"&&EN[v.trim()])v=v.replace(v.trim(),EN[v.trim()]);
 if(s.devise==="USD"){const usd=x=>(Number(x.replace(/\s/g,"").replace(",","."))/taux).toFixed(2);
  if(n.parentElement?.id==="balance"){if(/^[\d\s,.]+$/.test(v)&&n.parentElement.dataset.usd!==v){v=usd(v);n.parentElement.dataset.usd=v;const u=n.parentElement.nextElementSibling;if(u)u.textContent="USD"}}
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
(()=>{const c=document.querySelector(".logo")||document.querySelector("h1");if(!c||c.querySelector('img[src*="icon.png"]'))return;
const i=new Image();i.src="/icon.png";i.alt="";i.style.cssText="width:28px;height:28px;border-radius:6px;vertical-align:middle;margin-right:8px";c.prepend(i)})();
