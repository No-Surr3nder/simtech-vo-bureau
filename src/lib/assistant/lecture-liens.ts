import type { LectureAffichee } from './lecture-schema';

/** Un geste proposé après lecture : un formulaire déjà rempli, ou une page qui existe déjà. */
export interface Geste { cle: string; libelle: string; detail: string | null; lien: string; existe: boolean }

const requete = (p: Record<string, string | number | null | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== null && v !== undefined && String(v).trim()) q.set(k, String(v).trim());
  const s = q.toString();
  return s ? `?${s}` : '';
};

const JOUR = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Les gestes que la lecture d'un mail propose. Rien n'est créé : chaque lien ouvre un formulaire
 * prérempli, qu'on relit et qu'on enregistre soi-même.
 */
export function gestesDeLecture(l: LectureAffichee): Geste[] {
  const { lecture: x } = l;
  const p = x.personne;
  const nomComplet = [p.prenom, p.nom].filter(Boolean).join(' ') || null;
  const gestes: Geste[] = [];

  if (l.fiche) {
    gestes.push({ cle: 'fiche', libelle: 'Voir sa fiche', detail: nomComplet, lien: `/repertoire/${l.fiche}`, existe: true });
  } else if (l.adresse || nomComplet) {
    gestes.push({
      cle: 'fiche', libelle: 'Créer la fiche au répertoire', detail: [nomComplet, p.grade, p.fonction].filter(Boolean).join(' · ') || l.adresse,
      lien: `/repertoire/nouveau${requete({ email: l.adresse, prenom: p.prenom, nom: p.nom, grade: p.grade, fonction: p.fonction, telephone: p.telephone, organisme: p.organisme, ...(l.client ? { client: l.client.id, categorie: 'client' } : {}) })}`,
      existe: false,
    });
  }

  if (l.client) {
    gestes.push({ cle: 'client', libelle: 'Voir le client', detail: l.client.nom, lien: `/clients/${l.client.id}`, existe: true });
  } else if (p.organisme && (x.nature === 'demande_formation' || x.nature === 'demande_tarif')) {
    gestes.push({
      cle: 'client', libelle: 'Créer la fiche client', detail: p.organisme,
      lien: `/clients/nouveau${requete({ nom: p.organisme, contact_prenom: p.prenom, contact_nom: p.nom, contact_grade: p.grade, contact_fonction: p.fonction, contact_email: l.adresse, contact_telephone: p.telephone })}`,
      existe: false,
    });
  }

  if (l.dossier) {
    gestes.push({ cle: 'dossier', libelle: 'Voir le dossier', detail: l.dossier.titre, lien: `/dossiers/${l.dossier.id}`, existe: true });
  } else if (x.titre_dossier) {
    gestes.push({ cle: 'dossier', libelle: 'Ouvrir un dossier', detail: x.titre_dossier, lien: `/dossiers/nouveau${requete({ client: l.client?.id, titre: x.titre_dossier, note: x.resume })}`, existe: false });
  }

  if (x.evenement && JOUR.test(x.evenement.jour)) {
    gestes.push({
      cle: 'agenda', libelle: 'Ajouter à l’agenda', detail: `${x.evenement.titre} · ${x.evenement.jour.split('-').reverse().join('/')}`,
      lien: `/agenda/nouveau${requete({ sorte: x.evenement.sorte, titre: x.evenement.titre, jour: x.evenement.jour, dossier: l.dossier?.id })}`, existe: false,
    });
  }

  if (x.tache) {
    gestes.push({ cle: 'tache', libelle: 'Créer une tâche', detail: x.tache, lien: `/taches/nouvelle${requete({ titre: x.tache, note: x.resume, dossier: l.dossier?.id })}`, existe: false });
  }
  return gestes;
}
