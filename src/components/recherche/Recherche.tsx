'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { Icone, type NomTrace } from '@/components/Icone';
import { quandDansLaListe } from '@/lib/messages/format';
import { filtrerRaccourcis, type Raccourci } from '@/lib/recherche/raccourcis';
import { extrait, motsCherches } from '@/lib/recherche/texte';
import { SORTES, TITRES_GROUPE, type Sorte, type Trouvaille } from '@/lib/recherche/types';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { Surligne } from './Surligne';

/** Ouvrir la recherche depuis n'importe quel bouton : window.dispatchEvent(new Event(OUVRIR_RECHERCHE)). */
export const OUVRIR_RECHERCHE = 'bureau:chercher';

const ICONES: Record<Sorte | 'aller', NomTrace> = {
  aller: 'fleche', dossier: 'dossier', devis: 'document', facture: 'euro', avoir: 'euro', mail: 'enveloppe', client: 'client', contact: 'repertoire', tache: 'tache', evenement: 'agenda', message: 'message', discussion: 'message', membre: 'membres',
};
const JOUR_COURT = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });

interface Option { cle: string; groupe: Sorte | 'aller'; titre: string; detail: string | null; lien: string; quand: string | null }
type Etat = 'repos' | 'charge' | 'pret' | 'panne';

/** ⌘ sur Mac, iPhone et iPad ; Ctrl ailleurs. Côté serveur : ⌘. */
const rienAEcouter = () => () => {};
function useMac(): boolean {
  return useSyncExternalStore(rienAEcouter, () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), () => true);
}

function quand(t: Trouvaille, aujourdhui: string): string | null {
  if (!t.le) return null;
  if (t.sorte === 'evenement') return JOUR_COURT.format(new Date(t.le)).replace(/\./g, '');
  if (t.sorte === 'message' || t.sorte === 'discussion') return quandDansLaListe(t.le, aujourdhui);
  return null;
}

/**
 * La recherche de tout le Bureau : ⌘K (ou Ctrl K, ou « / »), ou le bouton « Chercher ».
 * Les trouvailles viennent de la base, avec les droits de la personne : chacun ne trouve que
 * ce qu'il voit déjà. « Aller à » mène aux pages, sans attendre le réseau.
 */
export function Recherche({ raccourcis }: { raccourcis: Raccourci[] }) {
  const router = useRouter();
  const boite = useRef<HTMLDialogElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  // Les réponses déjà reçues (retaper un mot est instantané), et la dernière montrée.
  const [reponses, setReponses] = useState<Record<string, Trouvaille[] | 'panne'>>({});
  const [derniere, setDerniere] = useState<Trouvaille[]>([]);
  const [active, setActive] = useState(0);
  const mac = useMac();
  const idListe = useId();

  const texte = q.trim();
  const recherche = motsCherches(texte).length > 0;
  const reponse = reponses[texte];
  const etat: Etat = !recherche ? 'repos' : reponse === 'panne' ? 'panne' : reponse ? 'pret' : 'charge';
  // Pendant qu'on attend, on garde la dernière réponse à l'écran : rien ne saute.
  const trouvailles = useMemo(() => (!recherche ? [] : Array.isArray(reponse) ? reponse : derniere), [recherche, reponse, derniere]);

  // Ouvrir tout de suite, dans le geste même : les lettres tapées aussitôt arrivent dans le champ.
  // La boîte est une vraie fenêtre modale : le clavier y reste, Échap la ferme.
  const ouvrir = useCallback(() => {
    const d = boite.current;
    if (d && !d.open) {
      d.showModal();
      document.documentElement.classList.add('sans-defilement');
    }
    champ.current?.focus();
    champ.current?.select();
  }, []);
  const fermer = useCallback(() => {
    boite.current?.close();
    document.documentElement.classList.remove('sans-defilement');
  }, []);
  const basculer = useCallback(() => (boite.current?.open ? fermer() : ouvrir()), [ouvrir, fermer]);

  // Raccourcis clavier, partout dans le Bureau.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        basculer();
        return;
      }
      const cible = e.target as HTMLElement | null;
      const saisie = cible?.closest('input, textarea, select, [contenteditable="true"]');
      if (e.key === '/' && !saisie && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        ouvrir();
      }
    };
    window.addEventListener('keydown', touche);
    window.addEventListener(OUVRIR_RECHERCHE, ouvrir);
    return () => {
      window.removeEventListener('keydown', touche);
      window.removeEventListener(OUVRIR_RECHERCHE, ouvrir);
    };
  }, [ouvrir, basculer]);

  // Chercher pendant la frappe : petite attente, ancienne demande abandonnée.
  const dejaRecu = reponse !== undefined;
  useEffect(() => {
    if (!recherche || dejaRecu) return;
    const abandon = new AbortController();
    const minuteur = setTimeout(async () => {
      try {
        const retour = await fetch(`/recherche?q=${encodeURIComponent(texte)}`, { signal: abandon.signal, headers: { accept: 'application/json' } });
        if (!retour.ok) throw new Error(String(retour.status));
        const { trouvailles: t } = (await retour.json()) as { trouvailles: Trouvaille[] };
        setReponses((avant) => ({ ...avant, [texte]: t }));
        setDerniere(t);
      } catch (erreur) {
        if ((erreur as Error).name !== 'AbortError') setReponses((avant) => ({ ...avant, [texte]: 'panne' }));
      }
    }, 140);
    return () => {
      clearTimeout(minuteur);
      abandon.abort();
    };
  }, [texte, recherche, dejaRecu]);

  const options = useMemo<Option[]>(() => {
    const aujourdhui = aujourdhuiParis();
    const pages: Option[] = filtrerRaccourcis(raccourcis, q).map((r) => ({
      cle: `aller:${r.lien}`, groupe: 'aller', titre: r.titre, detail: null, lien: r.lien, quand: null,
    }));
    const trouvees: Option[] = SORTES.flatMap((sorte) => trouvailles.filter((t) => t.sorte === sorte).map((t) => ({
      cle: `${t.sorte}:${t.id}`, groupe: t.sorte, titre: t.titre,
      detail: t.extrait ? extrait(t.extrait, q) : null, lien: t.lien, quand: quand(t, aujourdhui),
    })));
    // Avec une vraie recherche, les trouvailles d'abord, les pages ensuite.
    return recherche ? [...trouvees, ...pages] : pages;
  }, [raccourcis, trouvailles, q, recherche]);

  const groupes = useMemo(() => {
    const resultat: { groupe: Option['groupe']; options: { option: Option; index: number }[] }[] = [];
    options.forEach((option, index) => {
      const dernier = resultat.at(-1);
      if (dernier?.groupe === option.groupe) dernier.options.push({ option, index });
      else resultat.push({ groupe: option.groupe, options: [{ option, index }] });
    });
    return resultat;
  }, [options]);

  const indexActif = Math.max(0, Math.min(active, options.length - 1));
  useEffect(() => {
    liste.current?.querySelector<HTMLElement>(`[data-index="${indexActif}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [indexActif]);

  function aller(option: Option | undefined) {
    if (!option) return;
    fermer();
    setQ('');
    router.push(option.lien);
  }

  function clavier(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(options.length ? (indexActif + 1) % options.length : 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(options.length ? (indexActif - 1 + options.length) % options.length : 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      aller(options[indexActif]);
    } else if (e.key === 'Escape') {
      // Un champ de recherche s'efface d'abord à Échap : ici, Échap ferme, et on retrouve son texte.
      e.preventDefault();
      fermer();
    }
  }

  const rien = recherche && etat === 'pret' && trouvailles.length === 0;
  const idOption = (i: number) => `${idListe}-${i}`;

  return (
    <dialog
      ref={boite}
      className="recherche"
      aria-label="Chercher dans le Bureau"
      onClose={() => document.documentElement.classList.remove('sans-defilement')}
      onClick={(e) => { if (e.target === boite.current) fermer(); }}
    >
      <div className="recherche-boite">
        <div className="recherche-saisie">
          <Icone nom="chercher" className="size-5 flex-none text-doux" />
          <input
            ref={champ}
            type="search"
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls={idListe}
            aria-activedescendant={options.length ? idOption(indexActif) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="Chercher une tâche, une réunion, un message…"
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={clavier}
          />
          {etat === 'charge' && <span className="recherche-roue" aria-hidden="true" />}
          <kbd className="touche hidden lg:inline-flex">Échap</kbd>
          <button type="button" className="recherche-annuler lg:hidden" onClick={fermer}>Annuler</button>
        </div>

        <div ref={liste} id={idListe} role="listbox" aria-label="Résultats" className="recherche-resultats" aria-busy={etat === 'charge'}>
          {groupes.map(({ groupe, options: lignes }) => (
            <div key={groupe} role="group" aria-labelledby={`${idListe}-${groupe}`} className="recherche-groupe">
              <p id={`${idListe}-${groupe}`} className="recherche-titre-groupe">{TITRES_GROUPE[groupe]}</p>
              {lignes.map(({ option, index }) => (
                <div
                  key={option.cle}
                  id={idOption(index)}
                  data-index={index}
                  role="option"
                  aria-selected={index === indexActif}
                  className="recherche-option"
                  onMouseMove={() => index !== indexActif && setActive(index)}
                  onClick={() => aller(option)}
                >
                  <span className={`recherche-icone sorte-${option.groupe}`}><Icone nom={ICONES[option.groupe]} className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium"><Surligne texte={option.titre} q={q} /></span>
                    {option.detail && <span className="recherche-detail"><Surligne texte={option.detail} q={q} /></span>}
                  </span>
                  {option.quand && <span className="recherche-quand">{option.quand}</span>}
                  <kbd className="touche recherche-entree" aria-hidden="true">↵</kbd>
                </div>
              ))}
            </div>
          ))}

          {rien && (
            <div className="recherche-vide" role="status">
              <p className="font-semibold">Rien pour « {texte} ».</p>
              <p>Vérifie l’orthographe, ou cherche un seul mot.</p>
            </div>
          )}
          {etat === 'panne' && <p className="recherche-vide" role="alert">La recherche ne répond pas. Réessaie dans un instant.</p>}
          {!recherche && (
            <p className="recherche-astuce">Dossiers, clients, tâches, agenda, messages et membres : tape deux lettres, sans te soucier des accents.</p>
          )}
        </div>

        <div className="recherche-pied">
          <span className="hidden lg:inline"><kbd className="touche">↑</kbd><kbd className="touche">↓</kbd> choisir <kbd className="touche">↵</kbd> ouvrir <kbd className="touche">{mac ? '⌘' : 'Ctrl'} K</kbd> fermer</span>
          <span>Bientôt : les devis et les mails de l’asso</span>
        </div>
      </div>
    </dialog>
  );
}

/** Le bouton « Chercher » du menu (ordinateur) et de l'accueil (téléphone). */
export function BoutonChercher({ className = '', libelle = 'Chercher' }: { className?: string; libelle?: string }) {
  const mac = useMac();
  return (
    <button type="button" className={`bouton-chercher ${className}`} onClick={() => window.dispatchEvent(new Event(OUVRIR_RECHERCHE))} aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}>
      <Icone nom="chercher" className="size-[17px] flex-none" />
      <span className="flex-1 text-left">{libelle}</span>
      <kbd className="touche hidden lg:inline-flex">{mac ? '⌘' : 'Ctrl'} K</kbd>
    </button>
  );
}
