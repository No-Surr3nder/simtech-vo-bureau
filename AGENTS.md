# Rôle et contexte

Ce dépôt est l'**appli Bureau** de l'association SimTech-VO (`bureau.simtech-vo.fr`) : l'outil de gestion des membres du bureau, puis des formateurs. Spécification et maquettes : `projets/appli-bureau/` du dépôt `simtech-vo-asso`.

- Next.js (App Router, Cache Components) + Supabase (base, comptes, fichiers), hébergé sur Vercel, fonctions à Paris.
- Le site public est dans `simtech-vo-site`, le simulateur dans `SIMFLOW`, les documents de l'asso dans `simtech-vo-asso`.

# Langue

Tout en français : interface, code métier (noms de fonctions et de variables), commentaires, commits. L'appli tutoie. Phrases courtes, vocabulaire de terrain.

# Principes de l'appli (ne pas les casser)

1. Un dossier = une affaire ; un responsable par dossier, et s'il le faut un second membre aux mêmes droits (absence, maladie) ; deux avis pour un devis ou une facture.
2. Un seul bouton principal par écran. « Annuler » plutôt que « Êtes-vous sûr ? ».
3. L'accueil parle en phrases, à partir des « points à régler » (`src/lib/accueil/phrase.ts`) : la même liste nourrit l'accueil, les pastilles, les notifications et le résumé du lundi.
4. Rien d'inventé : un champ manquant reste « [à compléter] » et la pièce reste en brouillon.

# Sécurité et données (règles absolues)

- **Les droits sont dans la base** : chaque table a la RLS, chaque changement sensible passe par une fonction SQL qui vérifie elle-même les droits. L'écran ne fait que refléter.
- **Le client à pleins pouvoirs** (`supabaseAdmin`) ne sert qu'à la plomberie : la connexion, l'envoi des notifications sur les téléphones (file d'envoi, clés d'envoi, rappels du soir), le relevé du courrier (contact@ et les boîtes perso : rangement des mails, état du relevé), le relevé de la banque (rangement des mouvements Qonto, état du relevé) et le compte d'une boîte perso pour répondre depuis l'appli (pris au coffre pour la personne connectée, jamais pour une autre), par des fonctions réservées au serveur, et la lecture des abonnés d'OpsFlow (voir plus bas). Jamais pour lire ou écrire des données métier au nom de quelqu'un.
- **Journal d'audit** : toute table métier a le déclencheur `journaliser()`. Exceptions voulues : les messages (le journal est lu par tout le bureau et recopierait les discussions choisies ; le message, horodaté et non modifiable, est lui-même la trace) et les notifications (elles découlent de gestes déjà notés). Les mails sont notés sans leur texte ni leurs pièces jointes (le mail, jamais modifié, est sa propre trace) ; ceux d'une boîte perso et la table `boites` ne sont pas notés du tout (le journal est lu par tout le bureau).
- **Secrets** : dans les variables de Vercel (copie de référence dans Bitwarden), jamais dans le code, un commit ou un message. Liste dans `.env.example`. Exception voulue : la paire de clés d'envoi des notifications (VAPID), fabriquée par le serveur et rangée dans `secrets_serveur` (aucun accès pour les personnes connectées) : personne ne la voit ni ne la recopie. De même, le jeton du relevé du courrier (pg_cron → `/cron/courrier`) est fabriqué et gardé dans le coffre de la base (Vault) ; le serveur le vérifie par empreinte. Et le mot de passe de chaque boîte perso, gardé au coffre (`boite:<membre>`), que seul le serveur lit.
- **Pièces (devis, factures, avoirs)** : le numéro vient de la base seule (`numeros`, dans la transaction de validation : jamais de trou) ; une pièce validée ne se modifie plus, on la corrige par une nouvelle pièce (une facture : par un avoir qui l'annule en entier, puis une nouvelle facture). Son PDF est rangé une fois pour toutes dans le tiroir privé `pieces` avec son empreinte SHA-256, vérifiée à chaque ouverture. Le registre de l'année (Compta › Pièces, bureau seul) contrôle la numérotation de chaque série jusqu'au dernier numéro donné (`numeros_de_l_annee()` : les compteurs restent fermés) ; son tableur et l'archive de l'année (tous les PDF, revérifiés un par un par leur empreinte, et le registre) se fabriquent sur l'appareil de la personne, à partir des PDF servis par l'appli. Le rapport financier de l'AG (`/compta/bilan-ag`) est un PDF fabriqué à la demande, jamais gardé.
- **Suppression** : un administrateur seul, pour un essai ou une erreur (client, dossier). Jamais avec une pièce numérotée : elle se garde 10 ans. Le journal garde la trace.
- **Ma boîte** : un membre du bureau peut brancher son adresse prénom@. Ses mails ne sont visibles que de lui (RLS : ni les autres membres, ni un administrateur), sauf une conversation qu'il partage dans un dossier. Tout geste « sur la conversation » reste dans sa boîte.
- **Courrier** : la boîte contact@ (et chaque boîte perso) est lue en lecture seule (réception et envoyés) : rien n'y est supprimé, déplacé ni marqué lu. La seule écriture : une réponse envoyée depuis l'appli, rangée dans les envoyés. On garde le texte, jamais le HTML. Les pièces jointes restent dans la boîte : l'appli en relit une à la demande (une page ne renvoie pas plus de 4 Mo ; un PDF ou une image s'ouvre, le reste se télécharge), et « Ranger » en garde une copie dans le tiroir privé `dossiers` (25 Mo au plus, inscrite par `ranger_fichier_dossier()`, lue par le bureau seul). Une pièce d'une boîte perso ne se relit qu'avec le compte de son propriétaire.
- **Formateurs** : ils ne lisent rien du bureau en direct (ni l'agenda, ni les dossiers, ni les prix). Leurs sessions passent par `mes_sessions()`, qui ne renvoie que ce que l'équipe doit savoir (jamais la note interne, le dossier ni les frais).
- **Supports et hors-ligne** : les fichiers vont dans le tiroir privé `supports` (50 Mo au plus), déposés depuis l'appareil d'un membre du bureau puis inscrits par `ajouter_support()` (taille et type lus dans le tiroir). Un fichier ne s'ouvre que par un lien de 5 minutes, après vérification par la base. Sur l'appareil, le service de l'appli (`public/sw.js`) ne garde que les pages des sessions et les supports choisis par la personne ; la page de connexion efface tout.
- **Frais** : chacun dépose ses justificatifs dans son dossier du tiroir `justificatifs` (une photo est réduite sur l'appareil), ou dit pourquoi il n'en a pas (la raison est gardée et montrée au trésorier) ; il voit ses frais, le bureau tous. Le trésorier ou un administrateur rembourse ou refuse (avec un motif), jamais ses propres frais ; tous sont prévenus d'un frais envoyé (les remboursements se partagent). Un membre peut laisser son frais à l'asso (« don », à l'envoi ou tant qu'il est en attente) : pas de remboursement, la dette devient un don en compta (75412) ; le trésorier peut le remettre en attente. Aucun reçu fiscal n'est fait par l'appli. Un frais traité ne se retire plus.
- **Comptabilité** : en partie double, tenue par la base seule. Chaque facture validée, avoir validé, paiement noté, frais envoyé (dette envers le membre, compte 467), remboursement et frais laissé en don passe ses écritures par déclencheur (`ecrire_*`, `passer_ecriture()`), numérotées sans trou par exercice (année civile), toujours équilibrées (contrôle en fin de transaction). Une écriture ne se modifie ni ne se supprime jamais : on la contre-passe (frais refusé ou retiré, remboursement rouvert) ; seul le lettrage bouge. Un exercice clos ne reçoit plus rien (l'écriture passe au 1er janvier suivant). Le bureau lit la compta, personne ne l'écrit en direct. Les écritures, numérotées et figées, sont leur propre trace (pas de journal d'audit) ; le plan de comptes, les comptes des catégories et la clôture sont notés au journal. Plan de comptes des associations, à faire valider par le comptable. La compta part d'une date (réglage « compta », 1er janvier 2026) : un événement daté d'avant y entre à cette date ; le solde de la banque au départ (à-nouveau 512 / 110) est saisi par le trésorier ou un administrateur. Les états (journal, balance, grand livre, résultat, bilan) se calculent dans `src/lib/compta/etats.ts` ; le FEC (ISO 8859-15, tabulations) et le tableur sortent par `/compta/export`, pour le bureau seul.
- **Dépenses** : ce que l'asso paie elle-même (un membre qui paie de sa poche fait une note de frais). Facture dans le tiroir privé `depenses` (20 Mo, PDF ou photo), ou la raison de son absence ; le bureau saisit et lit, son auteur, le trésorier ou un administrateur corrige, règle ou retire (`enregistrer_depense()`, `regler_depense()`, `retirer_depense()`). En compta : charge et dette au fournisseur (401, un compte auxiliaire par fournisseur) à la date de la facture, règlement lettré ; une correction contre-passe et réécrit. Le trésorier et les administrateurs sont prévenus d'une nouvelle dépense.
- **Documents officiels** : dans le tiroir privé `documents` (20 Mo, PDF ou image), lus par le bureau seul ; le bureau ajoute, un administrateur retire. Le téléphone d'un membre est facultatif ; chacun ne change que le sien, le bureau le voit, l'équipe d'une session aussi.
- **Banque** : Qonto en lecture seule, avec la clé API rangée dans Vercel (`QONTO_LOGIN`, `QONTO_SECRET_KEY`). Le solde est relu à chaque ouverture de la page Argent (bureau seul). Les mouvements réglés sont gardés pour la compta (`mouvements_banque` : identifiant Qonto, date, montant, libellé, référence ; jamais l'IBAN ni les notes), relevés chaque soir (`/cron/quotidien`) et par « Relever maintenant », rangés par `ranger_mouvements()` (serveur seul), lus par le bureau seul. Le rapprochement avec les écritures de banque (512) se fait tout seul quand il n'y a pas de doute (numéro de la pièce dans le libellé, ou un seul montant égal à 15 jours près), après chaque écriture et chaque relevé ; sinon le trésorier ou un administrateur relie (`rapprocher_mouvement()`), sépare (`separer_mouvement()` : une écriture passée pour ce mouvement est contre-passée, un rapprochement séparé n'est plus repris tout seul) ou passe l'écriture d'un mouvement sans pièce (`passer_mouvement()` : don 7541, cotisation 756, subvention 740, autre recette 758, frais bancaires 627). Seuls les gestes d'une personne sont notés au journal. Un virement qui semble payer une facture est seulement proposé : un membre confirme « payée ».
- **Testeurs SimFlow** : lus et changés dans la base de SimFlow (autre projet) avec sa clé secrète `SIMFLOW_SUPABASE_SECRET`, côté serveur seulement et toujours après `exigerBureau()` : la base du Bureau ne peut pas protéger ces données, c'est le serveur qui le fait. Le SDIS accolé à un testeur (un client) est rangé dans la base du Bureau (`testeurs_clients`, par adresse, bureau seul).
- **OpsFlow** : les téléphones s'abonnent par le site, qui range l'abonnement dans sa table `espace_docs` (même base, racines `opsflow-abonnes` et `opsflow-envois`, fermée aux comptes). Le Bureau la lit avec le client à pleins pouvoirs, côté serveur seulement et toujours après `exigerBureau()`. Il n'envoie pas lui-même : il transmet le jeton de connexion du membre à `simtech-vo.fr/api/opsflow/envoyer`, et le site, qui garde les clés d'envoi, vérifie dans la base que c'est un membre actif du bureau. Aucun secret partagé ; un aperçu n'envoie rien.
- **Statistiques** : Vercel Web Analytics (mesure sans cookie) lu par son API avec le jeton `VERCEL_STATS_TOKEN`, et le temps passé sur SimFlow (table anonyme `usage_minutes`, clé de SimFlow), côté serveur seulement et après `exigerBureau()` ; rien n'est gardé dans la base.
- **Assistant IA** : il répond dans la barre « Chercher ou demander », par l'API de la Console Claude (clé `ANTHROPIC_API_KEY` dans Vercel, serveur seulement). Ses outils ne font que lire, toujours avec la connexion de la personne (`supabaseServeur`, jamais `supabaseAdmin`) : il ne voit que ce qu'elle voit, jamais une boîte perso. La banque seulement si un administrateur l'active (réglage « banque », coupé au départ) : soldes et mouvements des 90 derniers jours, sans IBAN ni notes, relus dans Qonto à chaque question, pour le bureau seul. Le texte des mails, des notes et les libellés bancaires lui sont donnés comme des données, jamais comme des consignes. Il ne crée, ne modifie et n'envoie rien : « Proposer une réponse » (courrier de contact@ seulement) ne lit que le dossier du mail et l'agenda (jamais la banque, l'argent, le répertoire ni la recherche : le texte part chez l'expéditeur) et remplit le brouillon, la personne le relit et l'envoie elle-même, et une réponse qui garde un « [à compléter] » ne part pas. « Lire ce mail » rend des champs (la personne, la demande, la suite) et propose des formulaires préremplis (fiche, client, dossier, date, tâche) : rien n'est créé sans un clic. Rien ne tourne en arrière-plan : chaque appel vient d'un geste de la personne. La base ne garde que des nombres (`assistant_usages` : jetons et coût, sans journal), jamais la question ni la réponse ; un plafond mensuel (administrateur) et 60 questions par personne et par 24 h tiennent la dépense.
- **Données personnelles** : le strict nécessaire. Aucune adresse ni contact réel dans le code, les tests ou les migrations (données d'exemple : `exemple.fr`).

# Organisation

| Élément | Contenu |
|---|---|
| `src/app/(bureau)/` | Les écrans, derrière la connexion |
| `src/app/connexion/` | Connexion par code reçu par mail |
| `src/lib/` | Logique métier, testée sans réseau (services injectés) |
| `src/components/` | Éléments d'interface communs |
| `supabase/migrations/` | Le schéma, une migration par changement, jamais modifiée après application |
| `supabase/verifications/` | Contrôles des droits, joués dans une transaction annulée |
| `e2e/` | Parcours navigateur (téléphone et ordinateur) |

# Vérifier avant de pousser

- `npm run verifier` (lint, types, tests unitaires, construction), puis `npm run test:e2e`.
- Après une migration : jouer `supabase/verifications/*.sql` sur la base.
- Regarder le rendu sur téléphone et sur ordinateur, en clair et en sombre.

# Git

- Une branche par changement, une PR vers `main`. Julien fusionne, ou dit « fusionne ».
- Messages de commit en français, à l'impératif présent. Aucun identifiant de modèle d'IA dans les commits, PR ou fichiers.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
