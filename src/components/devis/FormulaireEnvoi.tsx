'use client';

import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';

/** Le mail au client, pour un devis ou une facture : depuis l'adresse de l'asso, avec le PDF archivé en pièce jointe. */
export function FormulaireEnvoi({ titre, bouton, contacts, message, envoyer: envoyerPiece, onEnvoye }: {
  titre: string; bouton: string; contacts: { nom: string; email: string }[]; message: string;
  envoyer: (donnees: { a: string; message: string; copieMoi: boolean }) => Promise<{ erreur?: string }>;
  onEnvoye: () => void;
}) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  const [choix, setChoix] = useState(contacts[0]?.email ?? 'autre');
  const [autre, setAutre] = useState('');
  const [texte, setTexte] = useState(message);
  const [copie, setCopie] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const a = choix === 'autre' ? autre : choix;
  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    demarrer(async () => {
      const r = await envoyerPiece({ a, message: texte, copieMoi: copie });
      setErreur(r.erreur ?? null);
      if (!r.erreur) {
        annoncer({ texte: `Envoyé à ${a}.` });
        onEnvoye();
      }
    });
  };
  return (
    <form onSubmit={envoyer} className="carte grid gap-4 p-4">
      <b className="font-semibold">{titre}</b>
      <label className="grid gap-1.5">
        <span className="etiquette">À</span>
        <select className="champ" value={choix} onChange={(e) => setChoix(e.target.value)}>
          {contacts.map((c) => <option key={c.email} value={c.email}>{c.nom} · {c.email}</option>)}
          <option value="autre">Une autre adresse…</option>
        </select>
      </label>
      {choix === 'autre' && (
        <input type="email" className="champ" value={autre} onChange={(e) => setAutre(e.target.value)} placeholder="prenom.nom@sdis.fr" aria-label="Adresse du destinataire" required autoComplete="off" />
      )}
      <label className="grid gap-1.5">
        <span className="etiquette">Message</span>
        <textarea className="champ" rows={9} value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={4000} required />
      </label>
      <label className="flex items-center gap-2 text-[15px]">
        <input type="checkbox" checked={copie} onChange={(e) => setCopie(e.target.checked)} /> M’en envoyer une copie
      </label>
      <p className="aide">Part de l’adresse de l’asso, avec le PDF en pièce jointe. Une copie reste dans la boîte de l’asso, et les réponses y arrivent.</p>
      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <div><button type="submit" className="bouton bouton-principal" disabled={enCours || !a}>{enCours ? 'Envoi…' : bouton}</button></div>
    </form>
  );
}
