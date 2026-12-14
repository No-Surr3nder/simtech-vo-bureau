import { describe, expect, it } from 'vitest';
import { phraseAccueil } from '@/lib/accueil/phrase';
import { groupesAccueil, groupesListe, pointsDesTaches } from './tri';
import type { Tache } from './types';

const MOI = { id: 'moi', prenom: 'Julien' };
const LOIC = { id: 'loic', prenom: 'Loïc' };
let n = 0;
const tache = (partiel: Partial<Tache>): Tache => ({
  id: `t${++n}`, titre: `Tâche ${n}`, note: null, etat: 'a_faire', echeance: null,
  responsable: null, creePar: MOI, creeLe: `2026-12-0${n % 9}T10:00:00Z`, finiLe: null, dossier: null, ...partiel,
});

describe('classement des tâches', () => {
  const sansDate = tache({ titre: 'Sans date', responsable: MOI });
  const vendredi = tache({ titre: 'Vendredi', responsable: MOI, echeance: '2026-12-18', etat: 'en_cours' });
  const enRetard = tache({ titre: 'En retard', responsable: MOI, echeance: '2026-12-10' });
  const aPrendre = tache({ titre: 'À prendre', creePar: LOIC });
  const confiee = tache({ titre: 'Confiée à Loïc', responsable: LOIC });
  const deLoic = tache({ titre: 'De Loïc', responsable: LOIC, creePar: LOIC });
  const finie = tache({ titre: 'Finie', responsable: MOI, etat: 'fini', finiLe: '2026-12-13T09:00:00Z' });
  const toutes = [sansDate, vendredi, enRetard, aPrendre, confiee, deLoic, finie];

  it('range l’accueil : pour toi par urgence, à prendre, ce que tu as confié', () => {
    const g = groupesAccueil(toutes, MOI.id);
    expect(g.pourToi.map((t) => t.titre)).toEqual(['En retard', 'Vendredi', 'Sans date']);
    expect(g.aPrendre.map((t) => t.titre)).toEqual(['À prendre']);
    expect(g.enAttente.map((t) => t.titre)).toEqual(['Confiée à Loïc']);
  });

  it('nourrit la phrase d’accueil', () => {
    const points = pointsDesTaches(groupesAccueil(toutes, MOI.id));
    expect(phraseAccueil(points)).toEqual({ principal: 'Cinq choses à régler.', suite: 'Trois pour toi, une à prendre.' });
  });

  it('filtre la page Tâches', () => {
    const toutesVue = groupesListe(toutes, MOI.id, 'toutes');
    expect(toutesVue.autres.map((t) => t.titre)).toEqual(['Confiée à Loïc', 'De Loïc']);
    expect(toutesVue.finies.map((t) => t.titre)).toEqual(['Finie']);
    const miennes = groupesListe(toutes, MOI.id, 'miennes');
    expect([miennes.aPrendre, miennes.autres].flat()).toEqual([]);
    const aPrendreVue = groupesListe(toutes, MOI.id, 'a_prendre');
    expect([aPrendreVue.pourToi, aPrendreVue.autres, aPrendreVue.finies].flat()).toEqual([]);
    expect(aPrendreVue.aPrendre.map((t) => t.titre)).toEqual(['À prendre']);
  });
});
