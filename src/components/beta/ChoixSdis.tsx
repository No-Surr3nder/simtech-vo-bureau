'use client';

import { useState, useTransition } from 'react';
import { accolerSdisAction } from '@/lib/beta/actions';
import type { SdisAccole } from '@/lib/beta/sdis';

/** Le SDIS d'un testeur, à choisir parmi les clients : enregistré dès qu'on change. */
export function ChoixSdis({ email, actuel, clients }: { email: string; actuel: string | null; clients: SdisAccole[] }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  if (!email) return null;
  return (
    <span className="choix-sdis">
      <label className="sr-only" htmlFor={`sdis-${email}`}>SDIS de {email}</label>
      <select id={`sdis-${email}`} className="select-discret" value={actuel ?? ''} disabled={enCours}
        onChange={(e) => { const v = e.target.value; demarrer(async () => setErreur((await accolerSdisAction(email, v)).erreur ?? null)); }}>
        <option value="">Sans SDIS</option>
        {clients.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
      </select>
      {erreur && <span role="alert" className="erreur w-full">{erreur}</span>}
    </span>
  );
}
