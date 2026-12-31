# DIGITAL INOV : mise en ligne

1. Firebase (projet digital-inov) : vérifier que Authentication (E-mail et Google) et Firestore sont activés.
2. La configuration web est déjà dans `js/firebase-config.js`.
3. Firestore > Règles : coller le contenu de `firestore.rules`, puis Publier.
4. Vercel : importer le projet et ajouter les variables de `.env.example`
   (Firebase > Paramètres > Comptes de service > Générer une clé privée).
5. Authentication > Paramètres > Domaines autorisés : ajouter ton domaine Vercel.

La clé privée ne va que dans les variables Vercel. Jamais dans un fichier du site.

Pas encore fait : vérification SMS (donc connexion par téléphone inactive),
vrai anti-robot, espace admin, paiements.

## Notifications : déploiement
1. Vercel > Settings > Environment Variables : remplir les noms listés dans .env.example, puis redéployer.
2. Firebase > Firestore > Règles : coller firestore.rules, puis Publier.
3. Test : faire un dépôt, le confirmer dans admin.html, ouvrir Notifications avec le compte client.
