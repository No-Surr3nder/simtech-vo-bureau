'use client';

import { useState, useTransition } from 'react';
import { marquerFacturePayeeAction } from '@/lib/factures/actions';

/** « C'est elle » : la facture passe payée, à la date du virement, et le dossier à « Payé ». */
export function MarquerPayee({ facture, le, libelle }: { facture: string; le: string; libelle: string }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const confirmer = () => demarrer(async () => {
    const r = await marquerFacturePayeeAction(facture, le, `Virement Qonto : ${libelle}`.slice(0, 200));
    setErreur(r.erreur ?? null);
  });
  return (
    <>
      <button type="button" className="bouton bouton-principal bouton-petit" onClick={confirmer} disabled={enCours}>{enCours ? '…' : 'Marquer payée'}</button>
      {erreur && <p role="alert" className="erreur w-full">{erreur}</p>}
    </>
  );
}
