'use client';

import { useState } from 'react';
import { Icone } from '@/components/Icone';
import { cheminDansArchive, pdfDe, registreTableur, type PieceRegistre } from '@/lib/pieces/registre';
import { fabriquerZip, type FichierZip } from '@/lib/zip';

const PARALLELE = 3;

function telecharger(donnees: BlobPart, nom: string, type: string) {
  const url = URL.createObjectURL(new Blob([donnees], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/**
 * Les fichiers du registre : le tableur, et l'archive de l'année (tous les PDF + le registre) fabriquée ici, sur
 * l'appareil. Chaque PDF est servi par l'appli (qui vérifie son empreinte), puis revérifié ici avant d'entrer.
 */
export function ExportsRegistre({ annee, pieces }: { annee: number; pieces: PieceRegistre[] }) {
  const [etat, setEtat] = useState<{ fait: number; erreur: string | null } | null>(null);
  const enCours = etat !== null && etat.erreur === null && etat.fait < pieces.length + 1;

  async function archiver() {
    setEtat({ fait: 0, erreur: null });
    const fichiers: FichierZip[] = new Array(pieces.length);
    let fait = 0;
    let suivant = 0;
    try {
      const ouvrier = async () => {
        while (suivant < pieces.length) {
          const i = suivant++;
          const p = pieces[i];
          const reponse = await fetch(pdfDe(p), { cache: 'no-store', credentials: 'same-origin' });
          if (reponse.status === 409) throw new Error(`Le PDF de ${p.numero} ne correspond plus à son empreinte. Préviens un administrateur.`);
          if (!reponse.ok) throw new Error(`Le PDF de ${p.numero} n’a pas pu être lu. Réessaie dans un instant.`);
          const donnees = await reponse.arrayBuffer();
          const attendue = p.empreinte ?? reponse.headers.get('X-Empreinte-SHA256');
          if (!attendue || hex(await crypto.subtle.digest('SHA-256', donnees)) !== attendue) {
            throw new Error(`Le PDF de ${p.numero} ne correspond pas à son empreinte. Préviens un administrateur.`);
          }
          fichiers[i] = { nom: cheminDansArchive(p), donnees: new Uint8Array(donnees), le: p.emisLe ? new Date(`${p.emisLe}T12:00:00`) : undefined };
          setEtat({ fait: ++fait, erreur: null });
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLELE, pieces.length) }, ouvrier));
      const encodeur = new TextEncoder();
      const lisezmoi = [
        `Pièces de SimTech-VO, année ${annee}`,
        `Archive faite le ${new Date().toLocaleString('fr-FR')} depuis l'appli Bureau.`,
        '',
        `${pieces.length} PDF, rangés par sorte (Devis, Factures, Avoirs). Chacun a été vérifié par son empreinte SHA-256,`,
        'notée dans le registre (colonne « Empreinte ») au moment de la validation de la pièce.',
        'Les pièces se gardent 10 ans.',
      ].join('\r\n');
      const zip = fabriquerZip([
        { nom: 'LISEZMOI.txt', donnees: encodeur.encode(`\ufeff${lisezmoi}\r\n`) },
        { nom: `registre-pieces-${annee}.csv`, donnees: encodeur.encode(registreTableur(pieces)) },
        ...fichiers,
      ]);
      telecharger(zip, `SimTech-VO-pieces-${annee}.zip`, 'application/zip');
      setEtat({ fait: pieces.length + 1, erreur: null });
    } catch (erreur) {
      setEtat({ fait, erreur: erreur instanceof Error ? erreur.message : 'L’archive n’a pas pu être faite.' });
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="bouton bouton-secondaire bouton-petit" disabled={pieces.length === 0}
                onClick={() => telecharger(registreTableur(pieces), `registre-pieces-${annee}.csv`, 'text/csv;charset=utf-8')}>
          <Icone nom="telecharger" className="size-4" />Registre (tableur)
        </button>
        <button type="button" className="bouton bouton-secondaire bouton-petit" disabled={pieces.length === 0 || enCours} onClick={archiver}>
          <Icone nom="telecharger" className="size-4" />{enCours ? `PDF ${etat?.fait ?? 0} sur ${pieces.length}…` : 'Archive des PDF (.zip)'}
        </button>
      </div>
      {etat?.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      {etat && !etat.erreur && etat.fait > pieces.length && <p role="status" className="text-sm text-doux">Archive prête : {pieces.length} PDF vérifiés, et le registre.</p>}
    </div>
  );
}
