import { describe, expect, it } from 'vitest';
import { nombreEnLettres, phraseAccueil, type PointARegler } from './phrase';

const point = (pour: PointARegler['pour'], id = Math.random().toString()): PointARegler => ({ id, titre: 't', pour });

describe('phraseAccueil', () => {
  it('dit quand il n’y a rien à régler', () => {
    expect(phraseAccueil([])).toEqual({ principal: 'Rien à régler aujourd’hui.' });
  });

  it('reprend la phrase des maquettes', () => {
    const points = [point('moi'), point('moi'), point('a_prendre'), point('autres')];
    expect(phraseAccueil(points)).toEqual({ principal: 'Quatre choses à régler.', suite: 'Deux pour toi, une à prendre.' });
  });

  it('accorde au singulier', () => {
    expect(phraseAccueil([point('moi')])).toEqual({ principal: 'Une chose à régler.', suite: 'Pour toi.' });
  });

  it('dit quand rien n’est pour soi', () => {
    expect(phraseAccueil([point('autres'), point('autres')])).toEqual({ principal: 'Deux choses à régler.', suite: 'Rien pour toi.' });
  });

  it('passe aux chiffres au-delà de douze', () => {
    expect(nombreEnLettres(12)).toBe('douze');
    expect(nombreEnLettres(13)).toBe('13');
    expect(phraseAccueil(Array.from({ length: 13 }, () => point('autres'))).principal).toBe('13 choses à régler.');
  });
});
