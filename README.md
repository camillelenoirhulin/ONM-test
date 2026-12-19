# Orchestre — application de gestion d'orchestre

Code généré d'après le cahier des charges « Application de gestion d'orchestre » (v3.0). Une seule application web, gratuite pour tous :
le **staff et l'administrateur** ont un compte (e-mail + mot de passe), les **musicien·ne·s n'ont pas de compte** et utilisent un **lien personnel** (PWA, mobile d'abord).

> ## ⚠️ État de vérification — à lire avant tout
>
> Ce code a été écrit **sans pouvoir l'exécuter** : aucun `npm install`, aucune compilation TypeScript, aucun test, aucun démarrage n'a pu être lancé pendant sa génération (pas de Node sur la machine, et l'installation n'a pas pu être autorisée).
>
> Ce qui **a** été vérifié, par analyse statique : tous les imports locaux pointent vers un fichier existant qui exporte bien le nom importé (script de contrôle écrit pour l'occasion, testé sur des erreurs volontaires) ; aucun fichier `'use server'` n'exporte autre chose que des fonctions asynchrones ; aucun fichier utilisant des hooks React n'oublie `'use client'` ; les composants client n'importent pas de code serveur.
>
> Ce qui **n'a pas** été vérifié : le typage (`tsc`), la compilation Next.js, les 9 fichiers de tests (écrits en lisant le code, jamais lancés), le schéma Prisma, le rendu des pages, les versions des dépendances (fixées de mémoire, en « caret » sur la version majeure).
>
> **Attends-toi à quelques erreurs de type ou de build au premier passage.** Elles sont attendues et se corrigent vite : voir « Premier démarrage ». Rien ici ne doit être considéré comme éprouvé tant que `typecheck`, `test` et `build` ne passent pas chez toi.

## Premier démarrage

Prérequis : Node.js ≥ 20.9.

```bash
cp .env.example .env        # puis adapter (au minimum APP_SECRET)
npm install
npm run typecheck           # 1. corriger ce que tsc signale
npm test                    # 2. vitest
npm run setup               # 3. crée la base SQLite, le schéma et les données de démonstration
npm run dev                 # http://localhost:3000
```

Dans cet ordre : si `typecheck` signale des erreurs, c'est là qu'il faut commencer (elles seront probablement peu nombreuses et locales). `npm run build` doit ensuite passer.

`npm run setup` affiche les comptes de démonstration (mot de passe : `SEED_PASSWORD`, `orchestre-demo` par défaut) et quelques liens personnels de musicien·ne·s. Les adresses sont en `@demo.example` (domaine réservé : aucun courrier ne part).

| Compte | Rôle |
|---|---|
| admin@demo.example | Administrateur |
| production@ · recrutement@ · administratif@ · artistique@ | un compte par rôle staff |
| double@demo.example | Production + Recrutement **et** musicien·ne : bascule « Espace staff / Mon espace musicien·ne » |

## Ce qui est implémenté

Priorité **M** (MVP) du cahier des charges :

| Module | Contenu |
|---|---|
| Projets et dates | types R/RP/EAC/M/T/C, statuts étude/option/validée/annulée (changement en un clic), 7 dispositions + effectifs libres, saisie par liste collée, import CSV, champs propres à chaque type, quotas d'invitation |
| Disponibilités et équipes | demandes, réponse en un geste (disponible / indisponible / à confirmer), relances automatiques, états des personnes, affectations par section et par place, **tableau de service** (impression A3 paysage), **chaises à combler** (par date et par projet), absences et retards déclarés |
| Invitations | quota par projet, par date et par personne ; liste d'accueil imprimable ; feuille de présence CSV |
| Annuaire et profils | fiche, instruments, rôle chef·fe de pupitre, historique d'adhésion, lien personnel (envoi, régénération, désactivation, expiration), consentements RGPD et droit à l'image, export CSV tracé |
| Archivage | demande par la personne, délai maximal paramétrable (30 j), anonymisation, conservation limitée des notes de frais et RIB, purge à l'échéance |
| Programmes et répertoire | programmes masqués tant qu'en préparation, fiches de pièces, liens d'écoute, enregistrements audio, détection de la nomenclature des noms de fichiers |
| Partitions | dépôt en vrac, rattachement automatique aux pièces, **découpage d'un PDF complet** d'après les en-têtes de pages (tâche de fond avec progression), **vérification manuelle obligatoire** avant toute distribution, matrice **« qui lit quoi »** avec propositions d'après les instruments, visibilité par attribution (chef·fe de pupitre : tout son groupe), ouverture du matériel à date donnée, code d'accès par projet, **URL signées d'une heure**, **filigrane nominatif**, journal des accès |
| Feuilles de route | éditeur par rubriques (général, contacts, voyage, planning, lieu, hôtel, partitions, notes), carnet de contacts, copie d'une autre date, publication versionnée avec notification, PDF ; trajets individuels visibles de leur seule personne, notes du staff jamais diffusées |
| Communication | annonces ciblées (tous / projet / date / pupitre), programmées ou immédiates, suivi de lecture ; chat par canal (général, projet, groupe d'instruments), réactions, images, modération |
| Notes de frais | saisie mobile avec justificatif, brouillon/envoi, validation/refus motivé/remboursement par lot, RIB chiffré accessible au seul rôle administratif (chaque consultation est tracée), exports CSV / PDF / ZIP avec justificatifs |
| Import / export | import CSV avec écran de vérification avant validation ; export complet ZIP (CSV + partitions classées par programme et par pièce) |
| Tableaux de bord | tableau de bord staff (points d'attention), accueil musicien·ne (« il reste quelque chose à faire ») |
| Transverse | permissions centralisées (matrice du §3, testée), journal d'audit, notifications dans l'application + e-mail, agenda `.ics`, bouton « Un retour ? », PWA installable |

## Ce qui n'est PAS implémenté

Éléments de priorité S/C du cahier des charges, ou écartés volontairement :

- éditeur de plan de scène et vues de scène ; statistiques et bilan de saison ;
- annotations sur partitions ; sondages ; notifications **push** (seuls l'application et l'e-mail sont servis) ; double authentification TOTP ; consultation hors ligne des PDF ;
- import **Excel (.xlsx)** : refusé avec un message, exporter en CSV depuis le tableur ;
- export A3 en **PDF** du tableau de service (remplacé par l'impression navigateur en A3 paysage) ; export PDF d'un projet ; lots de chœur ; outils PDF avancés.

## Décisions et hypothèses à valider

Questions ouvertes du cahier des charges (§12) tranchées par défaut — à confirmer :

- **Chant** rattaché au groupe « Autres » (pour la vue chef·fe de pupitre).
- **Quintet** = quintette à vent (flûte, hautbois, clarinette, cor, basson).
- **Validité des liens personnels** : illimitée par défaut (réglable en Administration).
- Ajout d'un état **« Sans réponse »** (demande envoyée, pas de réponse) pour compter les relances.
- **Durée de conservation** des notes de frais et RIB : 10 ans par défaut. **À faire valider par un juriste ou un expert-comptable**, comme tout le volet RGPD (consentements, majorité, conservation).
- Le·la chef·fe de pupitre voit les **réponses** de son groupe mais pas leurs coordonnées.
- L'URL d'agenda `.ics` contient le jeton du lien personnel : à ne partager avec personne (un jeton d'agenda distinct serait une amélioration).

## Architecture

- **Next.js 15** (App Router, composants serveur, server actions), React 19, TypeScript strict, CSS simple sans framework.
- **Prisma 6**. SQLite en développement ; le schéma est portable (chaînes plutôt qu'énumérations). Pour PostgreSQL : changer `provider` dans `prisma/schema.prisma`, régler `DATABASE_URL`, puis `prisma migrate dev` (et activer la sécurité par ligne si souhaité, comme le recommande le cahier des charges ; ici le cloisonnement par ensemble est fait dans l'application via `ensembleId` et `lib/guards.ts`).
- **Stockage de fichiers** : `lib/storage.ts` (`putFile` / `getFile` / `deleteFile`), chiffré AES-256-GCM avec une clé par type de fichier, sur disque (`STORAGE_DIR`). Pour un stockage objet compatible S3, réimplémenter ces trois fonctions.
- **Authentification staff** : mot de passe haché (scrypt), session en base révocable (cookie `orch_sid`, 14 jours), limitation des tentatives de connexion.
- **Musicien·ne·s** : jeton long et aléatoire, stocké haché (SHA-256) ; régénérer invalide l'ancien lien. `/m/<jeton>`, ou `/espace` pour un·e staff-musicien·ne connecté·e.
- **Permissions** : `src/lib/permissions.ts` (une capacité par action, règles du §3), testées en bloc (`tests/permissions.test.ts`). Les contrôles « ses projets », « son pupitre » sont faits dans les requêtes.
- **Tâches de fond** : table `Job` exécutée dans le processus Node (`lib/jobs.ts`) ; la progression est lue par `/api/jobs/<id>`.
- **Tâche planifiée** : `npm run tick` ou `GET /api/tick` avec `Authorization: Bearer $CRON_SECRET`, toutes les 10 à 15 minutes (annonces programmées, relances, rappels J-7/J-1, archivages échus, purge, nettoyage).

```
prisma/            schéma + données de démonstration
src/lib/           logique métier sans interface (permissions, nomenclature, import, scores, roadmap, expenses…)
src/components/    composants partagés ; member/ = pages de l'espace musicien·ne
src/app/staff/     espace staff        src/app/m/[token]/ et src/app/espace/  espace musicien·ne
src/app/api/       fichiers (URL signées), exports, jobs, tick, agenda
tests/             vitest
```

## Sécurité : ce qui est en place

Chiffrement des fichiers au repos ; partitions servies uniquement par URL signée d'une heure **dont les droits sont revérifiés à chaque requête**, avec filigrane nominatif et sans mise en cache ; RIB lisible du seul rôle administratif, consultation journalisée ; type réel des fichiers téléversés vérifié sur leurs premiers octets (pas sur le type déclaré) ; liens et images de feuille de route limités à `http(s)` ; protection contre l'injection de formules dans les CSV ; redirections de formulaires restreintes aux chemins internes ; pages à lien personnel exclues des moteurs de recherche et `Referrer-Policy: no-referrer` ; journal d'audit des accès, exports et changements de rôle.

**Attention à `APP_SECRET`** : toutes les clés de chiffrement en dérivent. Le perdre ou le changer rend illisibles les fichiers déjà chiffrés et invalide les liens et URL signées. Sauvegarde-le avec la base et `STORAGE_DIR`.

## Limites connues (à traiter avant une vraie mise en production)

- La limitation des tentatives de connexion est **en mémoire** : à remplacer par un magasin partagé (Redis…) dès qu'il y a plusieurs instances.
- L'exécuteur de tâches de fond est **dans le processus** : suffisant pour un seul serveur ; prévoir une vraie file (pg-boss, BullMQ) à plus grande échelle. L'export complet charge les fichiers en mémoire (plafond de 400 Mo de partitions).
- Pas de mot de passe oublié : l'administrateur réinitialise (Administration → Comptes et rôles).
- Icônes PNG 192 et 512 px à ajouter dans `public/` pour une installation PWA irréprochable sur iOS (seul `icon.svg` est fourni).
- Sans `SMTP_URL`, les e-mails sont seulement consignés (Administration → Courriels).
- Pas de test de bout en bout ni de test d'accessibilité automatisé.

## Tests

`npm test` (vitest) couvre : la matrice complète des droits, la détection de nomenclature, le CSV, l'import et la saisie de listes de dates, le calcul des chaises à combler, le découpage de PDF et les propositions « qui lit quoi », les URL signées (falsification, expiration), le nettoyage des feuilles de route, la détection de type de fichier et les règles des notes de frais. Aucun test ne touche à une base de données.
