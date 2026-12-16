'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useAnnonce } from '@/components/Annonces';
import { Icone } from '@/components/Icone';
import { ApercuPdf, useGrandEcran } from '@/components/devis/ApercuPdf';
import { euros, lirePrix, montant, quantite, totalDevis } from '@/lib/devis/calcul';
import { LIBELLES_UNITE, type Unite } from '@/lib/devis/types';
import { useEnregistrementAuto } from '@/components/useEnregistrementAuto';
import { donnerAvisFactureAction, enregistrerFactureAction, retirerAvisFactureAction, type DonneesFacture } from '@/lib/factures/actions';
import { verifierFacture } from '@/lib/factures/format';
import { LIBELLES_STATUT_FACTURE, type Facture } from '@/lib/factures/types';

interface Props {
  facture: Facture;
  dossier: { id: string; titre: string; responsable: string | null };
  clientNom: string;
  contexte: Parameters<typeof verifierFacture>[2];
  peutModifier: boolean;
  moi: string;
  /** Les membres qui suivent le dossier (responsable et second) : le premier avis est l'un des leurs. */
  suiveurs: string[];
  autres: string;
}

interface LigneEtat {
  cle: string; code: string | null; libelle: string; detail: string; unite: Unite;
  stagiaires: number | null; jours: number | null; quantite: number; prixTexte: string;
}

let suivante = 0;
const nouvelleCle = () => `ligne-${++suivante}`;
const entier = (texte: string, max: number) => {
  const n = Number.parseInt(texte, 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : null;
};

/** Une facture en brouillon : reprise du devis accepté, on ajuste ce qui a vraiment eu lieu. */
export function EditeurFacture({ facture: f, dossier, clientNom, contexte, peutModifier, moi, suiveurs, autres }: Props) {
  const annoncer = useAnnonce();
  const grandEcran = useGrandEcran();
  const [objet, setObjet] = useState(f.objet);
  const [du, setDu] = useState(f.prestationDu ?? '');
  const [au, setAu] = useState(f.prestationAu ?? '');
  const [engagement, setEngagement] = useState(f.engagement ?? '');
  const [codeService, setCodeService] = useState(f.codeService ?? '');
  const [mentions, setMentions] = useState(f.mentions ?? '');
  const [lignes, setLignes] = useState<LigneEtat[]>(() => f.lignes.map((l) => ({
    cle: nouvelleCle(), code: l.code, libelle: l.libelle, detail: l.detail, unite: l.unite, stagiaires: l.stagiaires, jours: l.jours,
    quantite: l.quantite, prixTexte: l.prix === null ? '' : String(l.prix).replace('.', ','),
  })));
  const [enCours, demarrer] = useTransition();

  const donnees: DonneesFacture = {
    objet, prestationDu: du || null, prestationAu: au || du || null, engagement, codeService, mentions,
    lignes: lignes.map((l) => ({
      code: l.code, libelle: l.libelle, detail: l.detail, unite: l.unite,
      stagiaires: l.unite === 'stagiaire_jour' ? l.stagiaires : null, jours: l.unite === 'stagiaire_jour' ? l.jours : null,
      quantite: l.quantite, prix: lirePrix(l.prixTexte),
    })),
  };
  const empreinte = JSON.stringify(donnees);
  const [enregistree, setEnregistree] = useState(empreinte);
  const modifie = empreinte !== enregistree;
  const calculees = lignes.map((l, i) => ({ l, q: quantite(l), prix: donnees.lignes[i].prix }));
  const total = totalDevis(calculees.map((c) => ({ quantite: c.q, prix: c.prix })));
  const points = verifierFacture(calculees.map((c) => ({ prix: c.prix })), Boolean(du), contexte);
  const tousVerts = points.every((p) => p.ok);
  const jeSuisResponsable = suiveurs.includes(moi);
  const avis1 = f.statut === 'premier_avis' ? f.avis1 : null;
  const avisDeMoi = avis1?.id === moi;

  const changer = (cle: string, modif: Partial<LigneEtat>) => setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, ...modif } : l)));
  const retirer = (cle: string) => {
    const index = lignes.findIndex((l) => l.cle === cle);
    const ligne = lignes[index];
    setLignes((ls) => ls.filter((l) => l.cle !== cle));
    annoncer({ texte: 'Ligne retirée.', annuler: async () => setLignes((ls) => [...ls.slice(0, index), ligne, ...ls.slice(index)]) });
  };
  const enregistrer = () => {
    if (!peutModifier || enCours) return;
    const envoi = donnees;
    const empreinteEnvoi = empreinte;
    demarrer(async () => {
      const r = await enregistrerFactureAction(f.id, envoi);
      if (r.erreur) annoncer({ texte: r.erreur, erreur: true });
      else setEnregistree(empreinteEnvoi);
    });
  };
  const donnerAvis = () => demarrer(async () => {
    const r = await donnerAvisFactureAction(f.id);
    if (r.erreur) annoncer({ texte: r.erreur, erreur: true });
    else if (r.numero) annoncer({ texte: `Facture ${r.numero} validée. Elle est prête à envoyer.` });
    else annoncer({ texte: 'Ton avis est donné. Le bureau est prévenu.', annuler: async () => { await retirerAvisFactureAction(f.id); } });
  });
  const retirerAvis = () => demarrer(async () => {
    const r = await retirerAvisFactureAction(f.id);
    annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: 'Avis retiré. La facture repasse en brouillon.' });
  });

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
    modifie: peutModifier && modifie, auto: f.statut === 'brouillon', enCours, empreinte, enregistrer,
    quitter: () => { void enregistrerFactureAction(f.id, donnees); },
  });

  const pdf = `/factures/${f.id}/pdf?v=${encodeURIComponent(f.majLe)}`;
  const quandAvis = avis1 ? new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(avis1.le)) : '';

  return (
    <div className="ecran-devis">
      <div className="devis-saisie">
        <Link href={`/dossiers/${dossier.id}`} className="retour">‹ Dossier</Link>
        <p className="meta flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-[12.5px]">Nouvelle facture{f.devisNumero ? ` · d’après ${f.devisNumero}` : ''}</span>
          <span aria-hidden="true">·</span>
          <span className="etat etat-attente">{LIBELLES_STATUT_FACTURE[f.statut]}</span>
          {peutModifier && <><span aria-hidden="true">·</span><span role="status" className={modifie ? 'text-encre' : ''}>{enCours ? 'Un instant…' : modifie ? 'Modifications non enregistrées' : 'Enregistrée'}</span></>}
        </p>
        <h1 className="titre-page mt-1">{clientNom}</h1>
        <p className="meta mt-0.5">{dossier.titre}</p>

        {avis1 && (
          <p className="bandeau-avis mt-4" role="status">
            {avisDeMoi
              ? `Ton avis est donné. ${autres || 'Un autre membre du bureau'} peut donner le sien : la facture sera alors validée et numérotée.`
              : `${avis1.prenom} a donné son avis ${quandAvis}. Relis les lignes et le PDF : si tout est juste, donne le tien.`}
            {peutModifier && ' Modifier la facture retire cet avis.'}
          </p>
        )}
        {!peutModifier && !avis1 && <p className="bandeau-clos mt-4">Seul {dossier.responsable ?? 'le responsable du dossier'} (ou un administrateur) modifie cette facture.</p>}

        <label className="mt-6 grid gap-1.5 text-sm font-medium">
          Objet
          <input className="champ" value={objet} onChange={(e) => setObjet(e.target.value)} maxLength={300} disabled={!peutModifier} />
        </label>
        <div className="deux-champs mt-4">
          <label className="grid gap-1.5 text-sm font-medium">Prestation du
            <input type="date" className="champ" value={du} onChange={(e) => setDu(e.target.value)} disabled={!peutModifier} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">au
            <input type="date" className="champ" value={au} min={du || undefined} onChange={(e) => setAu(e.target.value)} disabled={!peutModifier} />
          </label>
        </div>
        {contexte.client.personnePublique && (
          <div className="deux-champs mt-4">
            <label className="grid gap-1.5 text-sm font-medium">N° d’engagement <span className="font-normal text-doux">(bon de commande, s’il y en a un)</span>
              <input className="champ font-mono" value={engagement} onChange={(e) => setEngagement(e.target.value)} maxLength={50} disabled={!peutModifier} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Code service <span className="font-normal text-doux">(Chorus Pro, si demandé)</span>
              <input className="champ font-mono" value={codeService} onChange={(e) => setCodeService(e.target.value)} maxLength={100} disabled={!peutModifier} />
            </label>
          </div>
        )}

        <div className="titre-section">
          <h2>Ce qui a eu lieu</h2>
          {peutModifier && (
            <button type="button" className="bouton bouton-secondaire bouton-petit" onClick={() => setLignes((ls) => [...ls, { cle: nouvelleCle(), code: null, libelle: '', detail: '', unite: 'forfait', stagiaires: null, jours: null, quantite: 1, prixTexte: '' }])}>
              + Ligne
            </button>
          )}
        </div>
        <div className="carte table-devis">
          {lignes.length === 0 && <p className="px-4 py-6 text-center text-doux">Aucune ligne.</p>}
          {calculees.map(({ l, q, prix }) => {
            const [un, plusieurs] = LIBELLES_UNITE[l.unite];
            const mt = montant(q, prix);
            return (
              <div key={l.cle} className="ligne-saisie">
                <div className="ls-designation">
                  {l.code
                    ? <b className="block font-semibold leading-snug">{l.libelle}</b>
                    : <input className="champ champ-compact" value={l.libelle} onChange={(e) => changer(l.cle, { libelle: e.target.value })} maxLength={200} placeholder="Intitulé" aria-label="Intitulé" disabled={!peutModifier} />}
                  {l.detail && <span className="ls-aide">{l.detail}</span>}
                </div>
                <div className="ls-chiffres">
                  <div className="ls-quantite">
                    {l.unite === 'stagiaire_jour' ? (
                      <>
                        <input type="number" inputMode="numeric" min={1} max={99} className="champ champ-nombre" value={l.stagiaires ?? ''} aria-label="Stagiaires venus" onChange={(e) => changer(l.cle, { stagiaires: entier(e.target.value, 99) })} disabled={!peutModifier} />
                        <span>stag. ×</span>
                        <input type="number" inputMode="numeric" min={1} max={30} className="champ champ-nombre" value={l.jours ?? ''} aria-label="Jours" onChange={(e) => changer(l.cle, { jours: entier(e.target.value, 30) })} disabled={!peutModifier} />
                        <span>j</span>
                      </>
                    ) : (
                      <>
                        <input type="number" inputMode="numeric" min={1} max={9999} className="champ champ-nombre" value={l.quantite} aria-label="Quantité" onChange={(e) => changer(l.cle, { quantite: entier(e.target.value, 9999) ?? 1 })} disabled={!peutModifier} />
                        <span>{l.quantite > 1 ? plusieurs : un}</span>
                      </>
                    )}
                  </div>
                  <div className="ls-prix">
                    <span className="champ-euros">
                      <input className="champ champ-compact text-right" inputMode="decimal" value={l.prixTexte} placeholder="Prix" aria-label="Prix unitaire, en euros"
                        aria-invalid={(l.prixTexte.trim() !== '' && prix === null) || undefined} onChange={(e) => changer(l.cle, { prixTexte: e.target.value })} disabled={!peutModifier} />
                      <span aria-hidden="true">€</span>
                    </span>
                  </div>
                  <div className="ls-montant">{mt === null ? <span className="text-doux">—</span> : euros(mt)}</div>
                </div>
                {peutModifier ? <button type="button" className="ls-retirer" onClick={() => retirer(l.cle)} aria-label={`Retirer la ligne ${l.libelle || 'libre'}`}><Icone nom="croix" className="size-3.5" /></button> : <span />}
              </div>
            );
          })}
          <div className="total-devis"><span>Net à payer</span><b>{total === null ? <span className="a-completer">[à compléter]</span> : euros(total)}</b></div>
        </div>
        <p className="aide mt-2">Les prix viennent du devis accepté. Ajuste ce qui a vraiment eu lieu (le nombre de stagiaires venus, par exemple).</p>

        <label className="mt-4 grid gap-1.5 text-sm font-medium">
          <span>Précisions sur la facture <span className="font-normal text-doux">(facultatif)</span></span>
          <textarea className="champ" rows={2} value={mentions} onChange={(e) => setMentions(e.target.value)} maxLength={1000} disabled={!peutModifier} />
        </label>

        <div className="titre-section"><h2>Avant de l’envoyer · {points.filter((p) => p.ok).length} sur {points.length}</h2></div>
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
            <button type="button" className="bouton bouton-principal" onClick={enregistrer} disabled={enCours}>{enCours ? 'Enregistrement…' : avis1 ? 'Enregistrer (retire l’avis)' : 'Enregistrer'}</button>
          ) : f.statut === 'brouillon' && jeSuisResponsable ? (
            <button type="button" className="bouton bouton-principal" onClick={donnerAvis} disabled={enCours || !tousVerts}>{enCours ? 'Un instant…' : 'Donner mon avis, demander le 2ᵉ'}</button>
          ) : avis1 && !avisDeMoi ? (
            <button type="button" className="bouton bouton-principal" onClick={donnerAvis} disabled={enCours || !tousVerts}>{enCours ? 'Validation…' : 'Valider : donner le 2ᵉ avis'}</button>
          ) : avis1 && avisDeMoi ? (
            <button type="button" className="bouton bouton-secondaire" onClick={retirerAvis} disabled={enCours}>Retirer mon avis</button>
          ) : peutModifier ? (
            <button type="button" className="bouton bouton-principal" disabled>Enregistrée</button>
          ) : null}
          {!grandEcran && <a href={pdf} target="_blank" rel="noopener" className="bouton bouton-secondaire">Voir le PDF</a>}
        </div>
        <p className="aide mt-3">
          {f.statut === 'brouillon' && jeSuisResponsable && !modifie && !tousVerts ? 'Ton avis s’ouvre quand tout est vert. ' : ''}
          {avis1 && !avisDeMoi && tousVerts ? 'Ton avis valide la facture : elle prend son numéro, son échéance, et son PDF est rangé pour de bon. ' : ''}
          Une facture validée ne se modifie plus : une erreur se corrige par un avoir.
        </p>
      </div>
      <ApercuPdf pdf={pdf} version={f.majLe} note={modifie ? 'enregistre pour le mettre à jour' : undefined} />
    </div>
  );
}
