// Comptes par numéro SANS SMS : le numéro devient une adresse technique.
// Important : cela ne prouve pas que le numéro appartient à la personne.
export const DOMAINE_TEL = "@tel.digital-inov.vercel.app";

export function normaliserNumero(valeur, indicatif = "+243") {
  let n = String(valeur).replace(/[\s().-]/g, "");
  if (n.startsWith("00")) n = "+" + n.slice(2);
  if (!n.startsWith("+")) {
    if (!indicatif) return null;
    // En Côte d'Ivoire (+225), le 0 du début fait partie du numéro.
    if (indicatif !== "+225") n = n.replace(/^0/, "");
    n = indicatif + n;
  }
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
}

export const adresseDuNumero = numero => numero.slice(1) + DOMAINE_TEL;
export const estAdresseTel = email => String(email || "").endsWith(DOMAINE_TEL);
