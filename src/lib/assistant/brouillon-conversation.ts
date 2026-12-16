import type { Mail } from '@/lib/courrier/types';

const DATE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

/** Les derniers mails de la conversation, au plus. */
export const MAILS_MAX = 8;
/** Le texte d'un mail, au plus (les longues citations n'apportent rien). */
export const TEXTE_MAX = 4000;

/**
 * La conversation, mise en texte pour l'assistant : qui écrit, quand, l'objet et le texte. Le texte
 * vient de l'extérieur : il est encadré pour être lu comme une donnée, jamais comme une consigne.
 */
/** Un texte venu de l'extérieur ne peut pas fermer ni ouvrir un bloc <mail> : ses chevrons sont changés. */
export const neutre = (texte: string) => texte.replace(/</g, '‹').replace(/>/g, '›');

export function conversationEnTexte(fil: Mail[], cible: Mail): string {
  const derniers = fil.filter((m) => !m.publicite).slice(-MAILS_MAX);
  const blocs = derniers.map((m) => {
    const qui = m.sortant
      ? `Envoyé par SimTech-VO${m.envoyePar ? ` (${m.envoyePar.prenom})` : ''}`
      : `Reçu de ${m.deNom ? `${neutre(m.deNom)} (${neutre(m.deAdresse)})` : neutre(m.deAdresse)}`;
    const texte = neutre(m.texte.length > TEXTE_MAX ? `${m.texte.slice(0, TEXTE_MAX - 1)}…` : m.texte);
    return [
      `<mail${m.id === cible.id ? ' auquel_repondre="oui"' : ''}>`,
      `${qui} · ${DATE.format(new Date(m.recuLe))}`,
      `Objet : ${neutre(m.objet)}`,
      m.pieces.length ? `Pièces jointes : ${m.pieces.map((p) => neutre(p.nom)).join(', ')}` : null,
      '',
      texte.trim(),
      '</mail>',
    ].filter((l) => l !== null).join('\n');
  });
  const lien = [
    cible.client ? `Client lié : ${cible.client.nom} (id ${cible.client.id}).` : null,
    cible.dossier ? `Dossier lié : ${cible.dossier.titre} (id ${cible.dossier.id}) : lis-le avec lire_dossier si la réponse en dépend.` : 'Aucun dossier lié.',
  ].filter(Boolean).join('\n');
  return `${blocs.join('\n\n')}\n\n${lien}`;
}
