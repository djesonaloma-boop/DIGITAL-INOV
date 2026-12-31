// Ajoute une barre de navigation avec icônes et une icône au titre.
(()=>{
const I={accueil:"M3 11l9-8 9 8M5 10v10h14V10",services:"M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z",projet:"M3 7h6l2 2h10v10H3z",profil:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9c1-8 15-8 16 0",plus:"M5 12h.01M12 12h.01M19 12h.01"};
const svg=(d,t=23)=>`<svg viewBox="0 0 24 24" width="${t}" height="${t}" style="fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;width:${t}px;height:${t}px;vertical-align:middle"><path d="${d}"/></svg>`;
const h=document.querySelector("h1");
if(h&&!h.querySelector("svg")){const p=location.pathname;h.insertAdjacentHTML("afterbegin",svg(/profil|login|register|password/.test(p)?I.profil:/projet/.test(p)?I.projet:/index|^\/$/.test(p)?I.accueil:I.services,26)+" ")}
if(document.querySelector(".mobile-bottom,.bottom-nav,.mobile-nav"))return;
const n=document.createElement("nav");
n.style.cssText="position:fixed;left:0;right:0;bottom:0;z-index:99;display:flex;justify-content:space-around;padding:8px 0 calc(8px + env(safe-area-inset-bottom));background:#0c1729";
n.innerHTML=[["index","accueil","Accueil"],["service","services","Services"],["projet","projet","Projets"],["profil","profil","Profil"],["plus","plus","Plus"]].map(([u,i,t])=>`<a href="${u}.html" style="color:#f4f8ff;text-decoration:none;font:11px Arial;text-align:center">${svg(I[i])}<br>${t}</a>`).join("");
document.body.append(n);document.body.style.paddingBottom="80px";
})();
