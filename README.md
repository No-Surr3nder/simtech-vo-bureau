# Bureau SimTech-VO

L'appli de gestion de l'association SimTech-VO : dossiers, messages, agenda, argent, documents. Pour les membres du bureau, puis les formateurs.

Spécification et maquettes : `projets/appli-bureau/` dans le dépôt `simtech-vo-asso`.

## Où on en est

- **Étape 1, le socle** : connexion par code reçu par mail ou par Face ID, menu (téléphone et ordinateur), membres et accès, journal d'audit.
- **Étape 2, en cours** : les tâches (à faire, en cours, fini ; un responsable, ou « à prendre »), l'agenda (réunions, formations, absences, « je viens », abonnement depuis le calendrier du téléphone, déplacement des formations), les messages entre nous (en direct), et l'accueil qui en parle en phrases. Ensuite : notifications et recherche.

Les autres espaces affichent ce qui arrive et à quelle étape.

## Comment ça marche

- **Écrans** : Next.js 16 (App Router, Cache Components), hébergé sur Vercel.
- **Données, comptes, fichiers** : Supabase, projet du site (région Paris). Les tables du Bureau ont la RLS : la base vérifie elle-même qui a le droit de quoi.
- **Connexion** : l'adresse, puis un code à 6 chiffres envoyé depuis la boîte de l'asso (serveur Infomaniak). Seules les personnes invitées reçoivent un code ; la réponse est la même pour toute adresse.
- **Journal** : chaque changement (membres, tâches, agenda) est noté : qui, quand, avant, après. Le fil d'une tâche se lit dans ce journal.

- **Déplacement d'une formation** : le lieu est cherché et le trajet calculé par la Géoplateforme de l'IGN (`data.geopf.fr`, service public, sans clé ; on n'y envoie que le lieu). Les forfaits votés et le taux au km sont dans la table `reglages`.
- **Messages** : « Général » pour tout le bureau, des discussions choisies pour quelques membres (formateurs compris). Ils arrivent en direct (Supabase Realtime, qui applique les mêmes droits que la base). Pas de journal d'audit sur les messages, volontairement (voir `AGENTS.md`).
- **Calendrier** : `/calendrier/<jeton>.ics` est lu sans session par l'appli de calendrier du téléphone. Le jeton (personnel, révocable) est vérifié par la base, qui ne rend que l'agenda du bureau et les échéances de la personne.

## Démarrer en local

```bash
npm install
cp .env.example .env.local   # puis remplir les valeurs
npm run dev
```

## Vérifier

```bash
npm run verifier   # lint, types, tests unitaires, construction
npm run test:e2e   # parcours navigateur, téléphone et ordinateur
```

## Mise en service (une fois)

1. **Base** : appliquer `supabase/migrations/` dans l'ordre, puis jouer chaque fichier de `supabase/verifications/` (chacun doit répondre « ok »).
2. **Supabase, Authentication** : désactiver les inscriptions libres ; durée de validité du code (« Email OTP Expiration ») à 600 secondes ; ajouter `https://bureau.simtech-vo.fr` aux adresses autorisées.
3. **Vercel** : créer le projet, région des fonctions Paris (`cdg1`), variables de `.env.example`.
4. **Domaine** : `bureau.simtech-vo.fr` chez Infomaniak, vers Vercel.
5. **Premiers administrateurs** : ajoutés directement en base (Julien, Edouard), puis tout le reste se fait dans l'appli.
