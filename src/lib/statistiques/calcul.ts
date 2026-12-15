import type { LigneUsage, Ligne, Periode, Projet, Tableau, TempsSimflow } from './types';

const fr = (n: number) => n.toLocaleString('fr-FR');
const pluriel = (n: number, mot: string) => `${fr(n)} ${mot}${n > 1 ? 's' : ''}`;
const AVANT: Record<Periode, string> = { 7: 'la semaine d’avant', 30: 'le mois d’avant', 90: 'les 3 mois d’avant' };
const PAR_RAPPORT: Record<Periode, string> = { 7: 'à la semaine d’avant', 30: 'au mois d’avant', 90: 'aux 3 mois d’avant' };
const DU_PROJET: Record<Projet, string> = { site: 'sur le site', simflow: 'sur SimFlow', opsflow: 'sur OpsFlow' };

export const estProjet = (x: unknown): x is Projet => x === 'site' || x === 'simflow' || x === 'opsflow';
export const estPeriode = (x: number): x is Periode => x === 7 || x === 30 || x === 90;

/** Variation entre deux périodes, en %, arrondie ; null si la période d'avant est vide. */
export const variation = (maintenant: number, avant: number) => (avant > 0 ? Math.round(((maintenant - avant) / avant) * 100) : null);

/** Évolution dite en clair, et son ton (vert si ça monte, rouge si ça baisse). */
export function evolution(v: number | null, periode: Periode): { texte: string; ton: 'haut' | 'bas' | 'pareil' | 'aucune' } {
  if (v === null) return { texte: 'pas encore de comparaison', ton: 'aucune' };
  if (v === 0) return { texte: `pareil que ${AVANT[periode]}`, ton: 'pareil' };
  return { texte: `${v > 0 ? '+' : '−'}${Math.abs(v)} % par rapport ${PAR_RAPPORT[periode]}`, ton: v > 0 ? 'haut' : 'bas' };
}

/** Jours de la période, du plus ancien au plus récent (AAAA-MM-JJ), les jours sans visite à zéro. */
export function joursComplets(lignes: Ligne[], depuis: Date, nbJours: number): Ligne[] {
  const parJour = new Map(lignes.map((l) => [l.cle.slice(0, 10), l]));
  return Array.from({ length: nbJours }, (_, i) => {
    const jour = new Date(depuis.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    const l = parJour.get(jour);
    return { cle: jour, visiteurs: l?.visiteurs ?? 0, pages: l?.pages ?? 0 };
  });
}

export const moyenne = (valeurs: number[]) => (valeurs.length ? valeurs.reduce((n, v) => n + v, 0) / valeurs.length : 0);

/** « environ 14 par jour », « moins d'une par jour », « aucune sur la période ». */
export function parJour(valeurs: number[]) {
  const m = moyenne(valeurs);
  if (m === 0) return 'aucune sur la période';
  if (m < 1) return 'moins d’une par jour';
  return `environ ${fr(Math.round(m))} par jour`;
}

const PAYS = new Intl.DisplayNames(['fr'], { type: 'region' });
export const nomPays = (code: string) => { try { return code ? PAYS.of(code.toUpperCase()) ?? code : 'Inconnu'; } catch { return code || 'Inconnu'; } };
export const nomAppareil = (t: string) => ({ mobile: 'Téléphone', desktop: 'Ordinateur', tablet: 'Tablette' } as Record<string, string>)[t.toLowerCase()] ?? (t || 'Inconnu');

/** D'où viennent les personnes, dit simplement. */
export function nomSource(hote: string) {
  if (!hote) return 'Adresse tapée ou favori';
  const s = hote.replace(/^www\./, '');
  if (/(^|\.)google\./.test(s)) return 'Recherche Google';
  if (/(^|\.)bing\./.test(s)) return 'Recherche Bing';
  if (/facebook\.|(^|\.)fb\./.test(s)) return 'Facebook';
  if (/linkedin\./.test(s)) return 'LinkedIn';
  if (/(^|\.)simtech-vo\.fr$/.test(s)) return 'Un autre site SimTech-VO';
  return s;
}

/** La même chose dans une phrase : « par Google », « en tapant l'adresse »… */
export function arriveePar(hote: string) {
  if (!hote) return 'en tapant l’adresse';
  const n = nomSource(hote);
  if (n === 'Un autre site SimTech-VO') return 'depuis un autre site SimTech-VO';
  return `par ${n.replace(/^Recherche /, '')}`;
}

/** Les pages de Ressources qui ne sont pas des fiches d'étude (sommaires, dossiers). */
const PAGES_RESSOURCES = new Set(['doctrine', 'essentiel', 'etudes', 'feux-vehicules-parkings', 'glossaire', 'materiel', 'parkings-souterrains', 'retex']);
/** Une fiche d'étude du site : « /ressources/<fiche> ». */
export function estFiche(chemin: string) {
  const m = /^\/ressources\/([^/]+)\/?$/.exec(chemin);
  return !!m && !PAGES_RESSOURCES.has(m[1]);
}
/** Nom de secours, tant que le vrai titre n'est pas lu : « /ressources/ventilation-en-parking » → « Ventilation en parking ». */
export function nomFiche(chemin: string) {
  const s = decodeURIComponent(chemin.replace(/^\/ressources\//, '').replace(/\/$/, '')).replace(/[-_]+/g, ' ').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : chemin;
}

const ECRANS_OPSFLOW: Record<string, string> = {
  '/ventilation': 'Ventilation', '/mousse': 'Mousse', '/materiel': 'Matériel', '/fiches': 'Fiches réflexes (liste)',
  '/retex': 'RETEX', '/retex/nouveau': 'Nouveau RETEX', '/archives': 'Archives',
};
const FICHES_OPSFLOW: Record<string, string> = {
  'vertical-forced': 'Désenfumage vertical (forcé)', mixed: 'Ventilation mixte', horizontal: 'Désenfumage local borgne',
  'horizontal-rdc': 'Désenfumage horizontal', facade: 'Vent de façade', sequential: 'Ventilation séquentielle', pit: 'Fosse / excavation',
};
/** OpsFlow : chaque écran est une page virtuelle (/ventilation, /fiches/mixed…). */
export function nomEcranOpsflow(chemin: string) {
  if (ECRANS_OPSFLOW[chemin]) return ECRANS_OPSFLOW[chemin];
  const fiche = /^\/fiches\/(.+)$/.exec(chemin)?.[1];
  return fiche ? `Fiche : ${FICHES_OPSFLOW[fiche] ?? fiche}` : chemin;
}
const ECRANS_SIMFLOW: Record<string, string> = {
  accueil: 'Accueil', bibliotheque: 'Bibliothèques', atelier: 'Atelier', simulation: 'Missions et défis',
  labo: 'Laboratoire', session: 'Élèves en cours', admin: 'Administration',
};
export const nomEcranSimflow = (id: string) => ECRANS_SIMFLOW[id] ?? id;

/** Ce qui est le plus lu ou utilisé, avec un nom lisible (les titres des fiches, quand on les a). */
export function lesPlusVus(t: Pick<Tableau, 'pages'>, projet: Projet, titres: Record<string, string> = {}, limite = 8) {
  const lignes = projet === 'site' ? t.pages.filter((p) => estFiche(p.cle)) : t.pages;
  return lignes.slice(0, limite).map((p) => ({ nom: projet === 'site' ? titres[p.cle] ?? nomFiche(p.cle) : projet === 'opsflow' ? nomEcranOpsflow(p.cle) : p.cle, n: p.pages, chemin: p.cle }));
}

/** Le titre d'une page du site, lu dans son <title> (« Titre · SimTech-VO »). */
export function titreDePage(html: string): string | null {
  const m = /<title>([^<]{1,300})<\/title>/i.exec(html);
  if (!m) return null;
  const t = m[1].replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s*·\s*SimTech-VO\s*$/, '').trim();
  return t || null;
}

/** La phrase de tête et les points à retenir, calculés à partir des chiffres : rien d'écrit à la main. */
export function resume(t: Tableau, projet: Projet, periode: Periode, plusVu?: { nom: string; n: number }) {
  const v = variation(t.total.visiteurs, t.avant.visiteurs);
  const comparaison = v === null ? '' : v === 0 ? `, autant que ${AVANT[periode]}` : `, ${Math.abs(v)} % de ${v > 0 ? 'plus' : 'moins'} que ${AVANT[periode]}`;
  const duree = periode === 90 ? '3 derniers mois' : `${periode} derniers jours`;
  const phrase = `Ces ${duree}, ${pluriel(t.total.visiteurs, 'personne')} ${t.total.visiteurs > 1 ? 'sont venues' : 'est venue'} ${DU_PROJET[projet]}${comparaison}.`;
  const points: string[] = [];
  if (plusVu && plusVu.n > 0) points.push(projet === 'site' ? `La fiche la plus lue : « ${plusVu.nom} » (${pluriel(plusVu.n, 'lecture')}).` : `Le plus utilisé : ${plusVu.nom} (${pluriel(plusVu.n, 'ouverture')}).`);
  const sources = [...t.sources].filter((s) => s.visiteurs > 0).sort((a, b) => b.visiteurs - a.visiteurs).slice(0, 2).map((s) => arriveePar(s.cle));
  if (sources.length) points.push(`Ils arrivent surtout ${sources.join(' ou ')}.`);
  const tous = t.appareils.reduce((n, a) => n + a.visiteurs, 0);
  if (tous > 0) {
    const dix = Math.round(((t.appareils.find((a) => a.cle.toLowerCase() === 'mobile')?.visiteurs ?? 0) / tous) * 10);
    points.push(dix === 10 ? 'Presque tous viennent sur téléphone.' : dix === 0 ? 'Presque tous viennent sur ordinateur.' : `${dix} sur 10 viennent sur téléphone.`);
  }
  return { phrase, points };
}

/** Date AAAA-MM-JJ à l'heure de Paris (comme `day` dans SimFlow), décalée de n jours. */
export const jourParis = (d: Date, decalage = 0) => new Date(d.getTime() + decalage * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

/** « 3 h 05 », « 42 min ». */
export function duree(minutes: number) {
  const m = Math.round(minutes);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Temps passé sur SimFlow : la période (aujourd'hui compris) et celle d'avant. */
export function calculerTemps(lignes: LigneUsage[], periode: number, maintenant = new Date()): TempsSimflow {
  const debut = jourParis(maintenant, -(periode - 1));
  const debutAvant = jourParis(maintenant, -(2 * periode - 1));
  const dans = lignes.filter((l) => l.day >= debut);
  const avant = lignes.filter((l) => l.day >= debutAvant && l.day < debut);
  const somme = (ls: LigneUsage[], k: 'minutes' | 'visits') => ls.reduce((n, l) => n + (l[k] || 0), 0);
  const parJourMin = new Map<string, number>();
  for (const l of dans) parJourMin.set(l.day, (parJourMin.get(l.day) ?? 0) + l.minutes);
  const parEcran = new Map<string, number>();
  for (const l of dans) parEcran.set(l.screen, (parEcran.get(l.screen) ?? 0) + l.minutes);
  return {
    minutes: somme(dans, 'minutes'), minutesAvant: somme(avant, 'minutes'), visites: somme(dans, 'visits'),
    jours: Array.from({ length: periode }, (_, i) => { const jour = jourParis(maintenant, -(periode - 1 - i)); return { jour, minutes: parJourMin.get(jour) ?? 0 }; }),
    ecrans: [...parEcran].filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]).map(([ecran, minutes]) => ({ ecran, minutes })),
  };
}
