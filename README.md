# Folio · Bibliothèque du Master SIIA

![Logo de Folio](public/logo.webp)

Folio rassemble les supports de cours du semestre 7 du Master Systèmes d’Information et Intelligence Artificielle à la Faculté Polydisciplinaire de Khouribga. Les étudiants peuvent retrouver un PDF par module ou par titre et consulter les dates d’examen et de remise des TP.

**[Ouvrir la bibliothèque](https://bibliotheque-siia-fpk.vercel.app/)**

## Consulter les cours

Choisissez l’un des sept modules ou saisissez quelques mots dans la recherche. Le bouton **Ouvrir le PDF** affiche le document dans un nouvel onglet. Le bouton **Dates importantes**, en haut de la page, ouvre le calendrier du semestre.

## Publier un support ou une date

- **Supports de cours** — Dans **Ajouter des PDF**, choisissez le module puis sélectionnez vos fichiers en une seule fois. Vous pouvez modifier chaque titre avant la publication. La limite est de **100 Mo par fichier**. La progression indique le fichier en cours et le pourcentage transféré.
- **Calendrier** — Dans **Dates importantes → Ajouter une date**, renseignez le jour et l’intitulé de l’événement.

Ces deux opérations demandent la clé administrateur. Les PDF publiés sont accessibles à toute personne disposant du lien.

## Fonctionnement

L’interface utilise HTML, CSS et JavaScript. Les fonctions Node.js dans `api/` exposent le catalogue et le calendrier. Vercel Blob conserve les documents et les événements ajoutés depuis l’interface.

Pour chaque PDF, le navigateur demande une autorisation à `api/upload-token.js`. Après vérification de la clé administrateur, le serveur émet un jeton temporaire limité au fichier. Le navigateur envoie ensuite le PDF directement au stockage. Cette publication est indépendante du déploiement du code.

## Développement local

Depuis la racine du dépôt, avec Node.js 22 et npm installés :

```sh
npm ci
npm run build:client
npx vercel link
npx vercel dev
```

Lors du premier lancement, sélectionnez votre projet Vercel de développement et ouvrez l’adresse affichée dans le terminal. Pour tester la publication, configurez les deux variables ci-dessous dans l’environnement de développement, par exemple dans un fichier local `.env.local`.

| Variable serveur | Rôle |
| --- | --- |
| `LIBRARY_ADMIN_KEY` | Clé saisie par l’administrateur pour publier un PDF ou un événement. |
| `BLOB_READ_WRITE_TOKEN` | Jeton du stockage Vercel Blob associé au projet. Utilisez un stockage de développement pour les essais. |

Les fichiers `.env*` sont exclus de Git. Conservez les valeurs de ces variables côté serveur.

## Modifier et déployer

| Emplacement | Contenu |
| --- | --- |
| `public/index.html`, `public/style.css` | Structure et présentation de la bibliothèque |
| `public/app.js` | Modules, recherche, calendrier et formulaire de dépôt |
| `src/blob-client.js` | Point d’entrée du client de transfert, compilé par esbuild |
| `api/`, `lib/admin.js` | Fonctions Vercel et contrôle des opérations d’administration |

Après une modification du client de transfert, exécutez `npm run build:client` et incluez le fichier généré `public/blob-client.js` dans le commit. Le projet Vercel **bibliotheque-siia-fpk** est relié à ce dépôt GitHub. Après un push sur `main`, vérifiez le commit et son statut dans **Deployments**.

## Auteur

[Anas Lahraoui](https://github.com/anabkl) · Master SIIA · Université Sultan Moulay Slimane
