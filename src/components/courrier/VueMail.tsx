import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { apercu, autrePartie, boutonMail, expediteur, objetPropre } from '@/lib/courrier/format';
import { etatPiece, pieceRangee } from '@/lib/courrier/piece-format';
import type { Conversation, Mail } from '@/lib/courrier/types';
import { heureCourte, separateurDeJour } from '@/lib/messages/format';
import { brouillon, destinataire, mailARepondre, objetReponse, type PieceAJoindre } from '@/lib/courrier/reponse';
import { BoutonMail } from './BoutonMail';
import { CorpsMail } from './CorpsMail';
import { DemandeSite } from './DemandeSite';
import type { DemandeSite as Demande } from '@/lib/courrier/formulaire';
import { MenuMail } from './MenuMail';
import { PiecesDuMail } from './PiecesDuMail';
import { RangerMail } from './RangerMail';
import { LireCeMail } from './LireCeMail';
import { RepondreMail } from './RepondreMail';

interface Props {
  mail: Mail;
  conversation: Conversation;
  fil: Mail[];
  dossiers: { id: string; titre: string; client: string | null }[];
  moi: { id: string; admin: boolean; prenom: string; nom: string; fonction: string };
  adresseAsso: string | null;
  aujourdhui: string;
  /** Les devis et factures numérotés du dossier, à joindre à une réponse. */
  pieces?: PieceAJoindre[];
  /** Ma boîte (prénom@) : visible par moi seul ; pas de « Je m'en occupe », la réponse part de mon adresse. */
  perso?: { adresse: string };
  /** Un mail de la boîte d'un autre membre, partagé dans un dossier : on le lit, on n'y touche pas. */
  partagePar?: string;
  /** L'autre personne dans le répertoire : sa fiche, ou de quoi l'ajouter. */
  repertoire?: { fiche: string | null; adresse: string; nom: string | null };
  /** Une demande venue du formulaire du site : la personne, prête à enregistrer. */
  demandeSite?: { demande: Demande; client: { id: string; nom: string } | null; fiche: string | null };
  /** L'assistant est branché : il peut proposer une réponse (jamais pour une boîte perso). */
  assistant?: boolean;
  /** Les pièces jointes déjà rangées dans un dossier : « mail:nom » → le fichier. */
  rangees?: Map<string, string>;
}

const quand = (iso: string, aujourdhui: string) => `${separateurDeJour(iso, aujourdhui)} · ${heureCourte(iso)}`;

/** Un mail ouvert : la conversation entière, qui s'en occupe, et où elle est rangée. */
export function VueMail({ mail, conversation: c, fil, dossiers, moi, adresseAsso, aujourdhui, pieces = [], perso, partagePar, repertoire, demandeSite, assistant = false, rangees = new Map() }: Props) {
  const bouton = perso
    ? (c.etat === 'a_traiter' || c.etat === 'en_cours' ? { sorte: 'regler' as const, libelle: 'C’est réglé' } : mail.sortant ? null : { sorte: 'rouvrir' as const, libelle: 'Rouvrir' })
    : boutonMail(c, moi.id, mail.sortant);
  const etat = perso
    ? (c.etat === 'traite' ? 'réglé' : c.etat === 'ignore' ? 'écarté' : 'à traiter')
    : c.etat === 'en_cours' && c.prisPar
    ? `${c.prisPar.id === moi.id ? 'Tu t’en occupes' : `${c.prisPar.prenom} s’en occupe`}`
    : c.etat === 'a_traiter' ? 'Personne ne s’en occupe encore'
      : c.etat === 'ignore' ? 'Écarté (rien à faire)'
        : mail.traitePar ? `Réglé par ${mail.traitePar.id === moi.id ? 'toi' : mail.traitePar.prenom}` : 'Réglé';
  // Les anciens mails de la conversation se replient : on lit d'abord le dernier.
  const anciens = fil.slice(0, -2);
  const recents = fil.slice(-2);
  const sansTexte = (m: Mail) => !m.texte.trim();
  const cible = mailARepondre(fil);
  const a = cible ? destinataire(cible) : null;
  const autreQuiSOccupe = !perso && c.etat === 'en_cours' && c.prisPar && c.prisPar.id !== moi.id ? c.prisPar : null;
  const signe = (m: Mail) => (perso ? `Toi (${perso.adresse})` : m.envoyePar ? `${m.envoyePar.id === moi.id ? 'Toi' : m.envoyePar.prenom} · SimTech-VO` : 'SimTech-VO (contact@)');

  const carte = (m: Mail, replie = false) => {
    const contenu = (
      <>
        <div className="mail-entete">
          <b className="min-w-0 font-semibold">{m.sortant ? signe(m) : expediteur(m)}</b>
          <time className="text-[13px] text-doux" dateTime={m.recuLe}>{quand(m.recuLe, aujourdhui)}</time>
        </div>
        <p className="truncate text-[13px] text-doux">
          {!m.sortant && m.deNom ? `${m.deAdresse} · ` : ''}à {m.a.length ? m.a.join(', ') : perso?.adresse ?? 'contact@'}{m.cc.length ? ` · Cc ${m.cc.join(', ')}` : ''}{m.cci.length ? ` · Cci ${m.cci.join(', ')}` : ''}{m.publicite ? ' · publicité' : ''}
        </p>
      </>
    );
    return (
      <article key={m.id} className={`carte mail ${m.sortant ? 'sortant' : ''}`} aria-label={`Mail de ${m.sortant ? 'SimTech-VO' : expediteur(m)}`}>
        {replie
          ? (
            <details className="mail-replie">
              <summary>{contenu}<p className="mt-1 line-clamp-1 text-sm text-texte">{apercu(m.texte, 200) || 'Pas de texte'}</p></summary>
              <div className="mail-texte">{sansTexte(m) ? <span className="text-doux">Pas de texte.</span> : <CorpsMail texte={m.texte} />}</div>
            </details>
          )
          : (
            <>
              {contenu}
              <div className="mail-texte">{sansTexte(m) ? <span className="text-doux">Pas de texte : le mail n’a peut-être que des pièces jointes.</span> : <CorpsMail texte={m.texte} />}</div>
            </>
          )}
        {m.pieces.length > 0 && (
          <PiecesDuMail
            mail={m.id}
            dossier={m.dossier}
            pieces={m.pieces.map((p, index) => ({
              index, nom: p.nom, type: p.type, taille: p.taille,
              etat: etatPiece(p, { rangee: pieceRangee(rangees, m.id, index, p.nom), dossier: !!m.dossier, boiteDUnAutre: m.boite && m.boite.id !== moi.id ? m.boite.prenom : null }),
            }))}
          />
        )}
      </article>
    );
  };

  return (
    <div className="contenu detail-tache">
      <Link href={perso ? '/boite' : '/courrier'} className="retour lg:hidden">‹ {perso ? 'Ma boîte' : 'L’asso'}</Link>
      <div className="entete-detail">
        <div className="min-w-0">
          {partagePar
            ? (
              <p className="meta inline-flex items-center gap-1.5">
                <Icone nom="cadenas" className="size-3.5" /> Boîte de {partagePar} · partagé dans le dossier
              </p>
            )
            : perso
            ? (
              <p className="meta inline-flex items-center gap-1.5">
                <Icone nom="cadenas" className="size-3.5" /> Ma boîte · visible par toi seul · <b className="font-semibold text-encre">{etat}</b>
              </p>
            )
            : (
              <p className="meta">
                {c.client ? <Link href={`/clients/${c.client.id}`} className="hover:text-encre">{c.client.nom}</Link> : autrePartie(mail)}
                {' · '}<b className="font-semibold text-encre">{etat}</b>
              </p>
            )}
          <h1 className="titre-page mt-0.5">{objetPropre(mail.objet)}</h1>
        </div>
        {!partagePar && <div className="flex items-center gap-2">
          {bouton && <BoutonMail id={mail.id} bouton={bouton} />}
          <MenuMail id={mail.id} conversation={c} moi={moi.id} admin={moi.admin} tache={fil.find((m) => m.tache)?.tache ?? null} />
        </div>}
      </div>

      <div className="colonnes-detail">
        <div className="min-w-0">
          <TitreSection>{fil.length > 1 ? `La conversation · ${fil.length} mails` : 'Le mail'}</TitreSection>
          {anciens.map((m) => carte(m, true))}
          {recents.map((m) => carte(m))}
          {partagePar
            ? <p className="carte mt-3 p-4 text-doux">{partagePar} a partagé cette conversation depuis sa boîte : c’est lui qui y répond.</p>
            : autreQuiSOccupe
            ? <p className="carte mt-3 p-4 text-doux">{autreQuiSOccupe.prenom} s’en occupe : c’est lui qui répond. Laisse-lui un mot dans le dossier si besoin.</p>
            : cible && a && (
              <RepondreMail
                key={cible.id}
                id={cible.id}
                a={a}
                aNom={cible.sortant ? a : expediteur(cible)}
                objet={objetReponse(cible.objet)}
                modele={brouillon({ prenom: moi.prenom, nom: moi.nom, fonction: moi.fonction }, perso?.adresse ?? adresseAsso)}
                pieces={pieces}
                de={perso?.adresse}
                assistant={assistant && !perso}
              />
            )}
          {fil.some((m) => m.pieces.length > 0) && <p className="aide mt-3">Les pièces jointes restent dans la boîte mail : l’appli les ouvre à la demande. « Ranger » en garde une copie dans le dossier du mail.</p>}
        </div>

        <aside>
          {demandeSite && <DemandeSite demande={demandeSite.demande} client={demandeSite.client} fiche={demandeSite.fiche} />}
          {assistant && !perso && !demandeSite && <LireCeMail key={mail.id} id={mail.id} />}
          <TitreSection>En bref</TitreSection>
          <dl className="liste details">
            <div><dt>{mail.sortant ? 'À' : 'De'}</dt><dd className="truncate">{mail.sortant ? mail.a[0] : mail.deAdresse}</dd></div>
            {repertoire && !demandeSite && (
              <div><dt>Répertoire</dt><dd>{repertoire.fiche
                ? <Link href={`/repertoire/${repertoire.fiche}`} className="lien-detail">Voir la fiche ›</Link>
                : <Link href={`/repertoire/nouveau?email=${encodeURIComponent(repertoire.adresse)}${repertoire.nom ? `&nom=${encodeURIComponent(repertoire.nom)}` : ''}${c.client ? `&client=${c.client.id}&categorie=client` : ''}`} className="lien-detail">+ Ajouter</Link>}</dd></div>
            )}
            {c.client && <div><dt>Client</dt><dd><Link href={`/clients/${c.client.id}`} className="lien-detail">{c.client.nom} ›</Link></dd></div>}
            {c.dossier && <div><dt>Dossier</dt><dd className="min-w-0 truncate"><Link href={`/dossiers/${c.dossier.id}`} className="lien-detail">{c.dossier.titre} ›</Link></dd></div>}
            {mail.reference && <div><dt>Pièce citée</dt><dd>{mail.reference}</dd></div>}
            <div><dt>Reçu</dt><dd className="whitespace-nowrap">{quand(mail.recuLe, aujourdhui)}</dd></div>
          </dl>
          {!partagePar && <TitreSection>{perso ? 'Partager avec le bureau' : 'Dossier'}</TitreSection>}
          {!partagePar && <div className="carte">
            {perso
              ? c.dossier
                ? <p className="px-4 pt-4 text-sm">Partagé dans <Link href={`/dossiers/${c.dossier.id}`} className="font-semibold">{c.dossier.titre}</Link> : le bureau voit cette conversation, et seulement elle.</p>
                : <p className="px-4 pt-4 text-sm text-doux">Ce mail ne regarde que toi. S’il concerne une affaire, partage-le dans son dossier : le bureau verra cette conversation, rien d’autre de ta boîte.</p>
              : c.dossier
                ? <p className="px-4 pt-4 text-sm">Rangé dans <Link href={`/dossiers/${c.dossier.id}`} className="font-semibold">{c.dossier.titre}</Link> : il apparaît dans son fil.</p>
                : <p className="px-4 pt-4 text-sm text-doux">Pas encore rangé. Choisis le dossier de cette affaire.</p>}
            <RangerMail id={mail.id} dossier={c.dossier?.id ?? null} dossiers={dossiers} partager={!!perso} />
          </div>}
        </aside>
      </div>
    </div>
  );
}
