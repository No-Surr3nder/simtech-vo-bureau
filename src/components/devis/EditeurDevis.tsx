'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useAnnonce } from '@/components/Annonces';
import { Icone } from '@/components/Icone';
import { ApercuPdf, useGrandEcran } from './ApercuPdf';
import { ChampLieuDevis, type IdeeLieu, type LieuChoisi } from './ChampLieuDevis';
import { useEnregistrementAuto } from '@/components/useEnregistrementAuto';
import { choisirLieuDevisAction, donnerAvisAction, enregistrerDevisAction, retirerAvisAction, type DonneesDevis } from '@/lib/devis/actions';
import { avecDeplacement, forfaitDeplacement, resumeTrajet } from '@/lib/devis/deplacement';
import type { Zone } from '@/lib/deplacement/types';
import { euros, lirePrix, montant, nouvelleLigne, prixDeLigne, quantite, totalDevis } from '@/lib/devis/calcul';
import { LIBELLES_STATUT, LIBELLES_UNITE, type Devis, type LigneSaisie, type Prestation } from '@/lib/devis/types';
import { verifierDevis, type ContexteDevis } from '@/lib/devis/verification';

/** Une ligne proposée d'après le dossier (les nuitées de la formation à l'agenda). */
export interface Suggestion { code: string; texte: string; detail: string; quantite: number }

interface Props {
  devis: Devis;
  dossier: { id: string; titre: string; responsable: string | null };
  /** « Du 21 au 23 janvier 2027 · Exempleville », si la formation est à l'agenda. */
  formation: string | null;
  prestations: Prestation[];
  suggestions: Suggestion[];
  contexte: ContexteDevis;
  clientNom: string;
  peutModifier: boolean;
  /** La personne connectée, et le responsable du dossier (le premier avis est le sien). */
  moi: string;
  /** Les membres qui suivent le dossier (responsable et second) : le premier avis est l'un des leurs. */
  suiveurs: string[];
  /** Qui peut donner le second avis : « Loïc, Edouard ou Vincent ». */
  autres: string;
  /** Des idées de lieu (l'adresse du client, le lieu à l'agenda) et les règles votées du déplacement. */
  ideesLieu: IdeeLieu[];
  deplacement: { depart: string; zones: Zone[] } | null;
}

/** D'où vient le prix d'une ligne : voté, à voter, VO à vérifier, ou tapé (sur devis). */
type Mode = 'vote' | 'a_voter' | 'vo_inconnue' | 'saisie';
interface LigneEtat extends LigneSaisie { cle: string; prixTexte: string; avecPrecision: boolean }

let suivante = 0;
const nouvelleCle = () => `ligne-${++suivante}`;
const prixEnTexte = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));
const versEtat = (l: LigneSaisie): LigneEtat => ({
  ...l, cle: nouvelleCle(), prixTexte: l.prixSaisi ? prixEnTexte(l.prix) : '', avecPrecision: l.detail.trim() !== '',
});
const entier = (texte: string, max: number) => {
  const n = Number.parseInt(texte, 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : null;
};


/** « + Ajouter » : le catalogue voté, avec son prix, et la ligne libre. */
function MenuAjout({ prestations, voEnPlace, ajouter }: { prestations: Prestation[]; voEnPlace: boolean | null; ajouter: (code: string) => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fermer = (e: MouseEvent | KeyboardEvent) => {
      if (!menu.current?.open) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    document.addEventListener('click', fermer);
    document.addEventListener('keydown', fermer);
    return () => {
      document.removeEventListener('click', fermer);
      document.removeEventListener('keydown', fermer);
    };
  }, []);
  const choisir = (code: string) => {
    ajouter(code);
    if (menu.current) menu.current.open = false;
  };
  const prixAffiche = (p: Prestation) => (voEnPlace === false ? 'sur devis' : p.prix === null ? 'à voter' : voEnPlace === null ? '' : euros(p.prix));
  return (
    <details ref={menu} className="menu-plus">
      <summary className="bouton bouton-secondaire bouton-petit sommaire-texte">+ Ajouter</summary>
      <div className="menu-plus-contenu menu-ajout" role="menu" aria-label="Ajouter une prestation">
        {prestations.map((p) => (
          <button key={p.code} role="menuitem" type="button" onClick={() => choisir(p.code)}>
            <span className="min-w-0">{p.libelle}</span>
            <span className={p.prix === null && voEnPlace !== false ? 'a-completer' : 'prix'}>{prixAffiche(p)}</span>
          </button>
        ))}
        <button role="menuitem" type="button" onClick={() => choisir('libre')}><span>Autre prestation (ligne libre)</span><span className="prix">prix à taper</span></button>
      </div>
    </details>
  );
}

export function EditeurDevis({ devis, dossier, formation, prestations, suggestions, contexte, clientNom, peutModifier, moi, suiveurs, autres, ideesLieu, deplacement }: Props) {
  const annoncer = useAnnonce();
  const catalogue = useMemo(() => new Map(prestations.map((p) => [p.code, p])), [prestations]);
  const vo = contexte.client.voEnPlace;
  const grandEcran = useGrandEcran();

  const [objet, setObjet] = useState(devis.objet);
  const [validite, setValidite] = useState(String(devis.validiteJours));
  const [annexe, setAnnexe] = useState(devis.annexeDecharge);
  const [mentions, setMentions] = useState(devis.mentions ?? '');
  const [lignes, setLignes] = useState<LigneEtat[]>(() => devis.lignes.map(versEtat));
  const [enCours, demarrer] = useTransition();
  const [enregistreA, setEnregistreA] = useState<string | null>(null);
  const [trajet, setTrajet] = useState({ lieu: devis.lieu, km: devis.trajetKm, minutes: devis.trajetMinutes, avertissement: undefined as string | undefined });

  const mode = (l: Pick<LigneSaisie, 'code'>): Mode => {
    const presta = l.code ? catalogue.get(l.code) : undefined;
    if (!presta || vo === false) return 'saisie';
    if (vo === null) return 'vo_inconnue';
    return presta.prix === null ? 'a_voter' : 'vote';
  };

  const versDonnees = (ls: LigneEtat[]): DonneesDevis => ({
    objet, validiteJours: Number(validite), annexeDecharge: annexe, mentions,
    lignes: ls.map((l) => {
      const saisie = mode(l) === 'saisie';
      const formationJours = l.unite === 'stagiaire_jour';
      return {
        code: l.code, libelle: l.libelle, detail: l.avecPrecision ? l.detail : '', unite: l.unite,
        stagiaires: formationJours ? l.stagiaires : null, jours: formationJours ? l.jours : null, quantite: l.quantite,
        prixSaisi: saisie, prix: saisie ? lirePrix(l.prixTexte) : null,
      };
    }),
  });
  const donnees = versDonnees(lignes);
  const empreinte = JSON.stringify(donnees);
  const [enregistree, setEnregistree] = useState(empreinte);
  const modifie = empreinte !== enregistree;

  const calculees = lignes.map((l, i) => {
    const m = mode(l);
    const prix = prixDeLigne({ code: l.code, prixSaisi: m === 'saisie', prix: donnees.lignes[i].prix }, catalogue, vo);
    const q = quantite(l);
    return { l, m, prix, q, montant: montant(q, prix) };
  });
  const total = totalDevis(calculees.map((c) => ({ quantite: c.q, prix: c.prix })));
  const points = verifierDevis(calculees.map((c) => ({ code: c.l.code, libelle: c.l.libelle, prixSaisi: c.m === 'saisie', prix: c.prix })), annexe, catalogue, contexte);
  const faits = points.filter((p) => p.ok).length;
  const etapes = [
    { nom: 'Client', ok: points.find((p) => p.cle === 'client')?.ok ?? false },
    { nom: 'Prestations', ok: lignes.length > 0 && total !== null },
    { nom: 'Vérification', ok: points.every((p) => p.ok) },
    { nom: 'Envoi', ok: false },
  ];
  const courante = etapes.findIndex((e) => !e.ok);
  const aProposer = peutModifier ? suggestions.filter((s) => !lignes.some((l) => l.code === s.code || (l.code?.startsWith('DEPL-') && s.code.startsWith('DEPL-')))) : [];

  const changer = (cle: string, modif: Partial<LigneEtat>) => setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, ...modif } : l)));
  const ajouter = (code: string, q?: number) => {
    const presta = catalogue.get(code);
    if (code !== 'libre' && !presta) return;
    const ligne = versEtat(nouvelleLigne(presta));
    setLignes((ls) => [...ls, { ...ligne, quantite: q ?? ligne.quantite }]);
  };
  const retirer = (cle: string) => {
    const index = lignes.findIndex((l) => l.cle === cle);
    const ligne = lignes[index];
    if (!ligne) return;
    setLignes((ls) => ls.filter((l) => l.cle !== cle));
    annoncer({
      texte: 'Ligne retirée.',
      annuler: async () => setLignes((ls) => [...ls.slice(0, index), ligne, ...ls.slice(index)]),
    });
  };

  const enregistrer = () => {
    if (!peutModifier || enCours) return;
    const envoi = donnees;
    const empreinteEnvoi = empreinte;
    demarrer(async () => {
      const r = await enregistrerDevisAction(devis.id, envoi);
      if (r.erreur) {
        annoncer({ texte: r.erreur, erreur: true });
        return;
      }
      setEnregistree(empreinteEnvoi);
      setEnregistreA(new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date()));
    });
  };

  // Le lieu choisi : l'IGN calcule la route, la ligne de déplacement prend la bonne zone, tout s'enregistre.
  const choisirLieu = (choix: LieuChoisi) => {
    if (!peutModifier) return;
    demarrer(async () => {
      const r = await choisirLieuDevisAction(devis.id, choix);
      if (r.erreur) {
        annoncer({ texte: r.erreur, erreur: true });
        return;
      }
      setTrajet({ lieu: r.lieu ?? null, km: r.km ?? null, minutes: r.minutes ?? null, avertissement: r.avertissement });
      if (r.km == null || !deplacement) {
        annoncer(r.avertissement ? { texte: r.avertissement } : { texte: r.lieu ? 'Lieu noté.' : 'Lieu retiré.' });
        return;
      }
      const f = forfaitDeplacement(r.km, deplacement.zones, deplacement.depart);
      const presta = catalogue.get(f.code);
      if (!presta) {
        annoncer({ texte: `Lieu noté : ${f.resume}. Le forfait ${f.code} n’est plus au catalogue.` });
        return;
      }
      const ligne = { ...versEtat({ ...nouvelleLigne(presta), detail: f.precision }), avecPrecision: true, prixTexte: vo === false ? prixEnTexte(f.zone.prix) : '' };
      const nouvelles = avecDeplacement(lignes, ligne);
      if (nouvelles === lignes) {
        annoncer({ texte: `Lieu noté : ${f.resume}. Le forfait est déjà sur le devis.` });
        return;
      }
      setLignes(nouvelles);
      const envoi = versDonnees(nouvelles);
      const enr = await enregistrerDevisAction(devis.id, envoi);
      if (enr.erreur) {
        annoncer({ texte: `Forfait ajouté, mais pas enregistré : ${enr.erreur}`, erreur: true });
        return;
      }
      setEnregistree(JSON.stringify(envoi));
      setEnregistreA(new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date()));
      annoncer({ texte: `Déplacement ${f.resume}${vo === false ? '' : ` : ${euros(f.zone.prix)}`}.` });
    });
  };

  // ⌘S ou Ctrl+S enregistre ; quitter la page avec des modifications prévient.
  const raccourci = useRef(enregistrer);
  useEffect(() => { raccourci.current = enregistrer; });
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        raccourci.current();
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, []);
  useEffect(() => {
    if (!modifie) return;
    const avant = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avant);
    return () => window.removeEventListener('beforeunload', avant);
  }, [modifie]);
  // Un brouillon s'enregistre tout seul ; une saisie en cours s'enregistre en quittant l'écran.
  useEnregistrementAuto({
    modifie: peutModifier && modifie, auto: devis.statut === 'brouillon', enCours, empreinte, enregistrer,
    quitter: () => { void enregistrerDevisAction(devis.id, donnees); },
  });

  const tousVerts = points.every((p) => p.ok);
  const jeSuisResponsable = suiveurs.includes(moi);
  const avis1 = devis.statut === 'premier_avis' ? devis.avis1 : null;
  const avisDeMoi = avis1?.id === moi;
  const donnerAvis = () => demarrer(async () => {
    const r = await donnerAvisAction(devis.id);
    if (r.erreur) annoncer({ texte: r.erreur, erreur: true });
    else if (r.numero) annoncer({ texte: `Devis ${r.numero} validé. Il est prêt à envoyer.` });
    else annoncer({ texte: 'Ton avis est donné. Le bureau est prévenu.', annuler: async () => { await retirerAvisAction(devis.id); } });
  });
  const retirerAvis = () => demarrer(async () => {
    const r = await retirerAvisAction(devis.id);
    annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: 'Avis retiré. Le devis repasse en brouillon.' });
  });
  const quandAvis = avis1 ? new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(avis1.le)) : '';

  const pdf = `/devis/${devis.id}/pdf?v=${encodeURIComponent(devis.majLe)}`;
  const etat = enCours ? 'Enregistrement…' : modifie ? 'Modifications non enregistrées' : enregistreA ? `Enregistré à ${enregistreA}` : 'Enregistré';

  return (
    <div className="ecran-devis">
      <div className="devis-saisie">
        <Link href={`/dossiers/${dossier.id}`} className="retour">‹ Dossier</Link>
        <p className="meta flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-[12.5px]">{devis.numero ? `Devis ${devis.numero}` : 'Nouveau devis'}</span>
          <span aria-hidden="true">·</span>
          <span className="etat etat-attente">{LIBELLES_STATUT[devis.statut]}</span>
          {peutModifier && <><span aria-hidden="true">·</span><span role="status" className={modifie ? 'text-encre' : ''}>{etat}</span></>}
        </p>
        <h1 className="titre-page mt-1">{clientNom}</h1>
        <p className="meta mt-0.5">{dossier.titre}{formation ? ` · ${formation}` : ''}</p>

        <ol className="etapes-devis" aria-label="Où en est le devis">
          {etapes.map((e, i) => (
            <li key={e.nom} className={e.ok ? 'fait' : i === courante ? 'en-cours' : ''} aria-current={i === courante ? 'step' : undefined}>
              <span className="rond" aria-hidden="true">{e.ok ? <Icone nom="coche" className="size-3" /> : i + 1}</span>
              {e.nom}<span className="sr-only">{e.ok ? ' : fait' : i === courante ? ' : en cours' : ''}</span>
            </li>
          ))}
        </ol>

        {avis1 && (
          <p className="bandeau-avis mt-4" role="status">
            {avisDeMoi
              ? `Ton avis est donné. ${autres || 'Un autre membre du bureau'} peut donner le sien : le devis sera alors validé et numéroté.`
              : `${avis1.prenom} a donné son avis ${quandAvis}. Relis les lignes et le PDF : si tout est juste, donne le tien.`}
            {peutModifier && ' Modifier le devis retire cet avis.'}
          </p>
        )}
        {!peutModifier && !avis1 && (
          <p className="bandeau-clos mt-4">
            Seul {dossier.responsable ?? 'le responsable du dossier'} (ou un administrateur) modifie ce devis. Tu peux le lire et voir le PDF.
          </p>
        )}

        <label className="mt-6 grid gap-1.5 text-sm font-medium">
          Objet
          <input className="champ" value={objet} onChange={(e) => setObjet(e.target.value)} maxLength={300} disabled={!peutModifier} placeholder="Formation chef d’agrès ventilation opérationnelle" />
        </label>

        <div className="titre-section"><h2>Lieu de la formation</h2></div>
        <div className="carte grid gap-2 p-4">
          <ChampLieuDevis key={devis.lieu ?? ''} lieu={trajet.lieu} idees={ideesLieu} enCours={enCours} desactive={!peutModifier} choisir={choisirLieu} />
          <p className="text-sm text-doux" role="status">
            {trajet.km != null && deplacement
              ? `${resumeTrajet(trajet.km, trajet.minutes, deplacement.zones, deplacement.depart)}. Le forfait de déplacement suit le lieu.`
              : trajet.avertissement ?? (trajet.lieu
                ? 'Lieu noté. Choisis une proposition de l’IGN pour calculer la route et le forfait.'
                : `Tape la commune ou l’adresse : l’appli calcule la route depuis ${deplacement?.depart ?? 'le départ voté'} et ajoute le forfait de déplacement voté.`)}
          </p>
        </div>

        <div className="titre-section">
          <h2>Prestations</h2>
          {peutModifier && <MenuAjout prestations={prestations} voEnPlace={vo} ajouter={(code) => ajouter(code)} />}
        </div>

        {aProposer.length > 0 && (
          <div className="suggestions-devis">
            {aProposer.map((s) => (
              <button key={s.code} type="button" className="suggestion" onClick={() => ajouter(s.code, s.quantite)}>
                <span className="font-semibold">+ {s.texte}</span>
                <span className="text-doux">{s.detail}</span>
              </button>
            ))}
          </div>
        )}

        <div className="carte table-devis">
          {lignes.length === 0 && <p className="px-4 py-6 text-center text-doux">Aucune prestation. « + Ajouter » pour commencer.</p>}
          {calculees.map(({ l, m, prix, montant: mt }) => {
            const presta = l.code ? catalogue.get(l.code) : undefined;
            const [un, plusieurs] = LIBELLES_UNITE[l.unite];
            const prixFaux = m === 'saisie' && l.prixTexte.trim() !== '' && lirePrix(l.prixTexte) === null;
            return (
              <div key={l.cle} className="ligne-saisie">
                <div className="ls-designation">
                  {presta
                    ? <b className="block font-semibold leading-snug">{l.libelle}</b>
                    : <input className="champ champ-compact" value={l.libelle} onChange={(e) => changer(l.cle, { libelle: e.target.value })} maxLength={200} placeholder="Intitulé de la prestation" aria-label="Intitulé de la prestation" disabled={!peutModifier} />}
                  {presta?.conditions && <span className="ls-aide">{presta.conditions}</span>}
                  {l.avecPrecision
                    ? <input className="champ champ-compact mt-1.5" value={l.detail} onChange={(e) => changer(l.cle, { detail: e.target.value })} maxLength={300} placeholder="Précision sur le devis : dates, groupe…" aria-label="Précision sur le devis" disabled={!peutModifier} autoFocus={l.detail === '' && peutModifier} />
                    : peutModifier && <button type="button" className="ls-lien" onClick={() => changer(l.cle, { avecPrecision: true })}>+ Précision</button>}
                </div>
                <div className="ls-chiffres">
                <div className="ls-quantite">
                  {l.unite === 'stagiaire_jour' ? (
                    <>
                      <input type="number" inputMode="numeric" min={1} max={99} className="champ champ-nombre" value={l.stagiaires ?? ''} placeholder="0" aria-label="Nombre de stagiaires"
                        onChange={(e) => changer(l.cle, { stagiaires: entier(e.target.value, 99) })} disabled={!peutModifier} />
                      <span>stag. ×</span>
                      <input type="number" inputMode="numeric" min={1} max={30} className="champ champ-nombre" value={l.jours ?? ''} placeholder="0" aria-label="Nombre de jours"
                        onChange={(e) => changer(l.cle, { jours: entier(e.target.value, 30) })} disabled={!peutModifier} />
                      <span>j</span>
                    </>
                  ) : (
                    <>
                      <input type="number" inputMode="numeric" min={1} max={9999} className="champ champ-nombre" value={l.quantite} aria-label="Quantité"
                        onChange={(e) => changer(l.cle, { quantite: entier(e.target.value, 9999) ?? 1 })} disabled={!peutModifier} />
                      <span>{l.quantite > 1 ? plusieurs : un}</span>
                    </>
                  )}
                </div>
                <div className="ls-prix">
                  {m === 'vote' && prix !== null && <span className="leading-tight">{euros(prix)}<span className="block text-[12px] text-doux">voté</span></span>}
                  {m === 'a_voter' && <Link href="/reglages/catalogue" className="a-completer" title="Prix pas encore voté par le bureau">À voter</Link>}
                  {m === 'vo_inconnue' && <Link href={`/clients/${contexte.client.id}/modifier`} className="a-completer" title="La grille votée ne vaut que si le client a la VO en place">VO ?</Link>}
                  {m === 'saisie' && (
                    <span className="champ-euros">
                      <input className="champ champ-compact text-right" inputMode="decimal" value={l.prixTexte} placeholder="Prix" aria-label="Prix unitaire, en euros" aria-invalid={prixFaux || undefined}
                        onChange={(e) => changer(l.cle, { prixTexte: e.target.value })} disabled={!peutModifier} />
                      <span aria-hidden="true">€</span>
                    </span>
                  )}
                </div>
                <div className="ls-montant">{mt === null ? <span className="text-doux">—</span> : euros(mt)}</div>
                </div>
                {peutModifier
                  ? <button type="button" className="ls-retirer" onClick={() => retirer(l.cle)} aria-label={`Retirer la ligne ${l.libelle || 'libre'}`}><Icone nom="croix" className="size-3.5" /></button>
                  : <span />}
              </div>
            );
          })}
          <div className="total-devis">
            <span>Net à payer</span>
            <b>{total === null ? <span className="a-completer">[à compléter]</span> : euros(total)}</b>
          </div>
        </div>

        <div className="titre-section"><h2>Conditions</h2></div>
        <div className="carte grid gap-0 divide-y divide-[var(--trait)]">
          <label className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="font-medium">Valable</span>
            <span className="flex items-center gap-2 text-doux">
              <input type="number" inputMode="numeric" min={15} max={365} className="champ champ-nombre" value={validite} onChange={(e) => setValidite(e.target.value)} disabled={!peutModifier} aria-label="Durée de validité, en jours" />
              jours
            </span>
          </label>
          <label className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="min-w-0">
              <span className="block font-medium">Joindre la décharge de responsabilité</span>
              <span className="block text-sm text-doux">Exercices dans un bâtiment du client ou d’un tiers. Elle sort en page 2, à signer avec le devis.</span>
            </span>
            <input type="checkbox" role="switch" className="interrupteur" checked={annexe} onChange={() => setAnnexe((a) => !a)} disabled={!peutModifier} />
          </label>
          <label className="grid gap-1.5 px-4 py-3">
            <span className="font-medium">Précisions sur le devis <span className="font-normal text-doux">(facultatif)</span></span>
            <textarea className="champ" rows={2} value={mentions} onChange={(e) => setMentions(e.target.value)} maxLength={1000} disabled={!peutModifier} placeholder="Par exemple : le repas de midi se prend avec les stagiaires." />
          </label>
        </div>

        <div className="titre-section"><h2>Avant de l’envoyer · {faits} sur {points.length}</h2></div>
        <ul className="liste verifications">
          {points.map((p) => {
            const contenu = (
              <>
                <span className={`point-verif ${p.ok ? 'ok' : 'ko'}`} aria-hidden="true"><Icone nom={p.ok ? 'coche' : 'croix'} className="size-3" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{p.titre}<span className="sr-only">{p.ok ? ' : fait' : ' : à régler'}</span></span>
                  {p.detail && <span className="block text-sm text-doux">{p.detail}</span>}
                </span>
                {p.lien && <Icone nom="chevron" className="size-4 text-[var(--chevron)]" />}
              </>
            );
            return <li key={p.cle}>{p.lien ? <Link href={p.lien} className="ligne">{contenu}</Link> : <div className="ligne">{contenu}</div>}</li>;
          })}
        </ul>

        <div className="actions-devis">
          {peutModifier && modifie ? (
            <button type="button" className="bouton bouton-principal" onClick={enregistrer} disabled={enCours}>
              {enCours ? 'Enregistrement…' : avis1 ? 'Enregistrer (retire l’avis)' : 'Enregistrer le brouillon'}
            </button>
          ) : devis.statut === 'brouillon' && jeSuisResponsable ? (
            <button type="button" className="bouton bouton-principal" onClick={donnerAvis} disabled={enCours || !tousVerts}>
              {enCours ? 'Un instant…' : 'Donner mon avis, demander le 2ᵉ'}
            </button>
          ) : avis1 && !avisDeMoi ? (
            <button type="button" className="bouton bouton-principal" onClick={donnerAvis} disabled={enCours || !tousVerts}>
              {enCours ? 'Validation…' : 'Valider : donner le 2ᵉ avis'}
            </button>
          ) : avis1 && avisDeMoi ? (
            <button type="button" className="bouton bouton-secondaire" onClick={retirerAvis} disabled={enCours}>Retirer mon avis</button>
          ) : peutModifier ? (
            <button type="button" className="bouton bouton-principal" disabled>Brouillon enregistré</button>
          ) : null}
          {!grandEcran && <a href={pdf} target="_blank" rel="noopener" className="bouton bouton-secondaire">Voir le PDF</a>}
        </div>
        <p className="aide mt-3">
          {modifie && !grandEcran ? 'Le PDF montre le dernier enregistrement. ' : ''}
          {devis.statut === 'brouillon' && jeSuisResponsable && !modifie && !tousVerts ? 'Ton avis s’ouvre quand tout est vert. ' : ''}
          {devis.statut === 'brouillon' && !jeSuisResponsable && peutModifier ? `Le premier avis est celui de ${dossier.responsable ?? 'la personne responsable du dossier'}. ` : ''}
          {avis1 && !avisDeMoi && tousVerts ? 'Ton avis valide le devis : il prend son numéro et son PDF est rangé pour de bon. ' : ''}
          Rien n’est inventé : ce qui manque sort en jaune sur le PDF.
        </p>
      </div>

      <ApercuPdf pdf={pdf} version={devis.majLe} note={modifie ? 'enregistre pour le mettre à jour' : undefined} />
    </div>
  );
}
