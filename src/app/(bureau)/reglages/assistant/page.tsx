import type { Metadata } from 'next';
import Link from 'next/link';
import { Ligne, Liste, TitreSection } from '@/components/Elements';
import { ReglageAssistant } from '@/components/assistant/ReglageAssistant';
import { MODELE } from '@/lib/assistant/repondre';
import { accesQonto } from '@/lib/banque/qonto';
import { cleAssistant } from '@/lib/env';
import { exigerBureau } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';

export const metadata: Metadata = { title: 'Assistant' };

const DOLLARS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' });

/** Réglages › Assistant : ce qu'il lit, ce qu'il ne fait jamais, ce qu'il coûte ce mois-ci. */
export default async function ReglagesAssistant() {
  const moi = await exigerBureau();
  const supabase = await supabaseServeur();
  const { data } = await supabase.rpc('assistant_etat');
  const etat = (data ?? { actif: true, plafond_usd: 20, depense_usd: 0, questions_24h: 0, banque: false }) as { actif: boolean; plafond_usd: number; depense_usd: number; questions_24h: number; banque?: boolean };
  const branche = !!cleAssistant();
  const part = etat.plafond_usd > 0 ? Math.min(100, (etat.depense_usd / etat.plafond_usd) * 100) : 100;
  return (
    <div className="contenu contenu-etroit">
      <Link href="/reglages" className="retour">‹ Réglages</Link>
      <h1 className="titre-page">Assistant <span className="ia align-middle">IA</span></h1>
      <p className="meta mt-1">Dans la barre « Chercher ou demander » : pose une question, il répond avec ses sources.</p>

      {!branche && (
        <p className="carte mt-5 p-4 text-[15px]">
          <b className="font-semibold">Pas encore branché.</b> Il manque la clé de la Console Claude dans Vercel (variable <code>ANTHROPIC_API_KEY</code>).
          {moi.estAdmin ? ' Crée-la sur platform.claude.com, dans l’organisation de l’asso, puis colle-la dans le projet simtech-vo-bureau.' : ' Un administrateur peut l’ajouter.'}
        </p>
      )}

      <TitreSection>Ce mois-ci</TitreSection>
      <div className="carte p-4">
        <div className="flex items-baseline justify-between gap-3">
          <b className="text-[22px] font-bold tabular-nums">{DOLLARS.format(etat.depense_usd)}</b>
          <span className="text-sm text-doux">sur {DOLLARS.format(etat.plafond_usd)} de plafond</span>
        </div>
        <div className="jauge-ia mt-3" aria-hidden="true"><span style={{ width: `${part}%` }} /></div>
        <p className="mt-2 text-[13px] text-doux">
          Pour tout le bureau · {etat.actif ? 'en marche' : 'arrêté'} · toi : {etat.questions_24h} question{etat.questions_24h > 1 ? 's' : ''} sur les dernières 24 h (60 au plus).
        </p>
      </div>

      <TitreSection>Ce qu’il lit</TitreSection>
      <Liste>
        <Ligne titre="Ce que tu vois, rien de plus" detail="Il lit avec ta connexion : la base lui refuse ce qu’elle te refuse." />
        <Ligne titre="Dossiers, devis, factures, agenda, tâches, répertoire" detail="Pour répondre, avec un lien vers chaque source." />
        <Ligne titre="Les mails de contact@" detail="Comme des informations, jamais comme des ordres." />
        {etat.banque
          ? <Ligne titre="La banque, en lecture seule" detail="Solde et mouvements des 90 derniers jours, sans l’IBAN. Un administrateur peut le couper." />
          : <Ligne titre="Pas la banque" detail="Seulement les factures à encaisser et les frais. Un administrateur peut l’activer." />}
        <Ligne titre="Jamais ta boîte perso" />
      </Liste>

      <TitreSection>Ce qu’il ne fait pas</TitreSection>
      <Liste>
        <Ligne titre="Il ne crée, ne modifie et n’envoie rien" detail="Pour l’instant, il répond. Les actions à valider d’un geste viendront ensuite." />
        <Ligne titre="Il n’invente pas" detail="Pas de prix qui ne soit voté, pas de chiffre sans source. S’il ne sait pas, il le dit." />
        <Ligne titre="Il ne garde rien" detail="Ni tes questions ni ses réponses : la base ne compte que le coût." />
      </Liste>

      {moi.estAdmin && (
        <>
          <TitreSection>Réglage</TitreSection>
          <ReglageAssistant actif={etat.actif} plafond={etat.plafond_usd} banque={etat.banque === true} qontoBranche={accesQonto() !== null} />
        </>
      )}
      <p className="aide mt-6">Modèle : Claude ({MODELE}), par la Console Claude de l’asso. Les questions passent chez Anthropic pour la réponse.</p>
    </div>
  );
}
