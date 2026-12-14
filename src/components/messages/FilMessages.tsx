'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useAnnonce } from '@/components/Annonces';
import { envoyerMessageAction, marquerLuAction } from '@/lib/messages/actions';
import { bulles, heureCourte, invitation, participants } from '@/lib/messages/format';
import type { Fil, Message } from '@/lib/messages/types';
import { supabaseNavigateur } from '@/lib/supabase/navigateur';
import type { Personne } from '@/lib/taches/types';

interface Props { fil: Fil; messages: Message[]; moi: Personne; aujourdhui: string; prenoms: Record<string, string> }
type MessageLocal = Message & { enAttente?: boolean };

/** Une discussion : les bulles, le champ d'écriture, et les messages des autres qui arrivent en direct. */
export function FilMessages({ fil, messages, moi, aujourdhui, prenoms }: Props) {
  const annoncer = useAnnonce();
  const [locaux, setLocaux] = useState<MessageLocal[]>([]);
  const [texte, setTexte] = useState('');
  const [, demarrer] = useTransition();
  const bas = useRef<HTMLDivElement>(null);

  // Ce qui vient du serveur, plus ce qui est arrivé ou parti depuis (sans doublon).
  const tous = useMemo(() => {
    const connus = new Set(messages.map((m) => m.id));
    return [...messages, ...locaux.filter((m) => !connus.has(m.id))].sort((a, b) => a.le.localeCompare(b.le));
  }, [messages, locaux]);

  // En direct : les nouveaux messages de cette discussion (la base ne livre que ce qu'on a le droit de lire).
  useEffect(() => {
    let canal: ReturnType<ReturnType<typeof supabaseNavigateur>['channel']> | null = null;
    try {
      const supabase = supabaseNavigateur();
      canal = supabase.channel(`fil-${fil.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `fil=eq.${fil.id}` }, (charge) => {
          const l = charge.new as { id: string; fil: string; auteur: string; texte: string; cree_le: string };
          if (l.auteur === moi.id) return;
          setLocaux((avant) => (avant.some((m) => m.id === l.id) ? avant : [...avant, { id: l.id, fil: l.fil, texte: l.texte, le: l.cree_le, auteur: { id: l.auteur, prenom: prenoms[l.auteur] ?? 'Un membre' } }]));
          void marquerLuAction(fil.id);
        })
        .subscribe();
    } catch (erreur) {
      console.error('Messages en direct', erreur);
    }
    return () => { if (canal) void supabaseNavigateur().removeChannel(canal); };
  }, [fil.id, moi.id, prenoms]);

  useEffect(() => { void marquerLuAction(fil.id); }, [fil.id]);
  useEffect(() => { bas.current?.scrollIntoView({ block: 'end' }); }, [tous.length]);

  function envoyer() {
    const contenu = texte.trim();
    if (!contenu) return;
    const provisoire: MessageLocal = { id: `envoi-${Date.now()}`, fil: fil.id, auteur: moi, texte: contenu, le: new Date().toISOString(), enAttente: true };
    setLocaux((avant) => [...avant, provisoire]);
    setTexte('');
    demarrer(async () => {
      const { id, erreur } = await envoyerMessageAction(fil.id, contenu);
      if (erreur || !id) {
        setLocaux((avant) => avant.filter((m) => m.id !== provisoire.id));
        setTexte(contenu);
        annoncer({ texte: erreur ?? 'Le message n’est pas parti.', erreur: true });
        return;
      }
      setLocaux((avant) => avant.map((m) => (m.id === provisoire.id ? { ...m, id, enAttente: false } : m)));
    });
  }

  return (
    <div className="fil-discussion">
      <header className="entete-fil">
        <Link href="/messages" className="retour lg:hidden">‹ Messages</Link>
        <h1 className="titre-page">{fil.titre}</h1>
        <p className="meta">{participants(fil.general, fil.membres, moi.id)}</p>
      </header>

      <div className="bulles" aria-live="polite">
        {tous.length === 0 && <p className="vide-fil">Pas encore de message. Écris le premier.</p>}
        {bulles(tous, moi.id, aujourdhui).map(({ message: m, moi: deMoi, entete, jour }) => (
          <div key={m.id}>
            {jour && <p className="jour-fil">{jour}</p>}
            {entete && <p className={`auteur-bulle ${deMoi ? 'droite' : ''}`}>{deMoi ? heureCourte(m.le) : `${m.auteur.prenom} · ${heureCourte(m.le)}`}</p>}
            <p className={`bulle ${deMoi ? 'bulle-moi' : ''} ${(m as MessageLocal).enAttente ? 'en-attente' : ''}`}>{m.texte}</p>
          </div>
        ))}
        <div ref={bas} />
      </div>

      <form className="ecrire" onSubmit={(e) => { e.preventDefault(); envoyer(); }}>
        <textarea value={texte} onChange={(e) => setTexte(e.target.value)} rows={1} maxLength={4000} enterKeyHint="send"
          placeholder={invitation(fil.general, fil.membres, moi.id)} aria-label="Ton message" className="champ"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); envoyer(); } }} />
        <button type="submit" className="envoyer" aria-label="Envoyer" disabled={!texte.trim()}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
        </button>
      </form>
    </div>
  );
}
