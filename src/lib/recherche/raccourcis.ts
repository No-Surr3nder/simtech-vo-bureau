import { estDuBureau, type Role } from '@/lib/roles';
import { motsCherches, sansAccent } from './texte';

export interface Raccourci { titre: string; lien: string; /** D'autres façons de le dire. */ mots?: string }

const BUREAU: Raccourci[] = [
  { titre: 'Accueil', lien: '/', mots: 'maison debut' },
  { titre: 'Dossiers', lien: '/dossiers', mots: 'affaires sdis demandes' },
  { titre: 'Nouveau dossier', lien: '/dossiers/nouveau', mots: 'creer ouvrir demande affaire projet' },
  { titre: 'Clients', lien: '/clients', mots: 'sdis cis organismes siret' },
  { titre: 'Répertoire', lien: '/repertoire', mots: 'contacts carnet adresses personnes partenaires marques fabricants presse annuaire' },
  { titre: 'Nouvelle fiche', lien: '/repertoire/nouveau', mots: 'nouveau contact ajouter personne carnet adresse partenaire marque' },
  { titre: 'Tâches', lien: '/taches', mots: 'a faire liste' },
  { titre: 'Nouvelle tâche', lien: '/taches/nouvelle', mots: 'creer ajouter' },
  { titre: 'Agenda', lien: '/agenda', mots: 'calendrier reunion formation' },
  { titre: 'Nouvel événement', lien: '/agenda/nouveau', mots: 'creer reunion formation absence' },
  { titre: 'Dans mon calendrier', lien: '/agenda/calendrier', mots: 'iphone google abonnement' },
  { titre: 'Messages', lien: '/messages', mots: 'discussion general chat' },
  { titre: 'Nouveau mail', lien: '/courrier/nouveau', mots: 'ecrire courriel email envoyer sdis demarcher prospecter' },
  { titre: 'Ma signature', lien: '/reglages/signature', mots: 'mail courriel signature' },
  { titre: 'Nouvelle discussion', lien: '/messages/nouveau', mots: 'creer message' },
  { titre: 'Activité', lien: '/activite', mots: 'notifications nouveautes cloche' },
  { titre: 'Membres et accès', lien: '/membres', mots: 'inviter ajouter bureau formateur annuaire telephone' },
  { titre: 'Argent', lien: '/argent', mots: 'banque qonto solde encaisser factures payees tresorerie' },
  { titre: 'Dépenses', lien: '/depenses', mots: 'depense facture fournisseur achat assurance materiel abonnement payer' },
  { titre: 'Nouvelle dépense', lien: '/depenses/nouvelle', mots: 'depense facture fournisseur achat' },
  { titre: 'Compta', lien: '/compta', mots: 'comptabilite journal grand livre balance bilan resultat fec comptable exercice ecritures' },
  { titre: 'Rapprochement bancaire', lien: '/compta/banque', mots: 'banque qonto rapprochement pointage mouvements releve virement' },
  { titre: 'Registre des pièces', lien: '/compta/pieces', mots: 'registre pieces factures devis avoirs numerotation archive zip pdf' },
  { titre: 'Rapport financier (AG)', lien: '/compta/bilan', mots: 'assemblee generale ag rapport financier comptes annuels bilan' },
  { titre: 'Frais', lien: '/frais', mots: 'remboursement justificatif ticket note de frais' },
  { titre: 'Documents', lien: '/documents', mots: 'statuts compte rendu assurance attestation supports bibliotheque' },
  { titre: 'Testeurs SimFlow', lien: '/simflow', mots: 'beta invitation testeur simulateur prolonger retours' },
  { titre: 'Notifications OpsFlow', lien: '/opsflow', mots: 'prevenir telephones abonnes envoyer alerte appli' },
  { titre: 'Statistiques', lien: '/statistiques', mots: 'visites audience frequentation site chiffres' },
  { titre: 'Plus', lien: '/plus', mots: 'menu outils' },
  { titre: 'Frais de déplacement', lien: '/reglages/deplacement', mots: 'km forfait zone taux' },
  { titre: 'Notifications', lien: '/reglages/notifications', mots: 'telephone alertes heures calmes' },
  { titre: 'Assistant IA', lien: '/reglages/assistant', mots: 'ia intelligence artificielle claude question demander' },
  { titre: 'Réglages', lien: '/reglages', mots: 'face id compte deconnexion' },
];

const FORMATEUR: Raccourci[] = [
  { titre: 'Accueil', lien: '/', mots: 'maison debut' },
  { titre: 'Mes sessions', lien: '/sessions', mots: 'formation' },
  { titre: 'Messages', lien: '/messages', mots: 'discussion chat' },
  { titre: 'Frais', lien: '/frais', mots: 'remboursement' },
  { titre: 'Activité', lien: '/activite', mots: 'notifications nouveautes cloche' },
  { titre: 'Notifications', lien: '/reglages/notifications', mots: 'telephone alertes heures calmes' },
  { titre: 'Réglages', lien: '/reglages', mots: 'face id compte deconnexion' },
];

export function raccourcisPour(role: Role): Raccourci[] {
  return estDuBureau(role) ? BUREAU : FORMATEUR;
}

/** Les raccourcis qui contiennent tous les mots tapés ; sans recherche, les premiers. */
export function filtrerRaccourcis(raccourcis: Raccourci[], q: string, sansRecherche = 6): Raccourci[] {
  const mots = motsCherches(q);
  if (mots.length === 0) return q.trim() ? raccourcis.filter((r) => sansAccent(r.titre).startsWith(sansAccent(q.trim()))).slice(0, 4) : raccourcis.slice(0, sansRecherche);
  return raccourcis.filter((r) => {
    const texte = sansAccent(`${r.titre} ${r.mots ?? ''}`);
    return mots.every((m) => texte.includes(m));
  }).slice(0, 4);
}
