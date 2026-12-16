import { describe, expect, it } from 'vitest';
import { corpsDeSignature, htmlNouveau, lireAdresses, preparerNouveauMail, texteDeSignature, texteNouveau } from './nouveau';

describe('nouveau mail', () => {
  it('lit des adresses tapées en vrac', () => {
    expect(lireAdresses('Paul@Exemple.fr, marie@exemple.fr; paul@exemple.fr <luc@exemple.fr>')).toEqual({ adresses: ['paul@exemple.fr', 'marie@exemple.fr', 'luc@exemple.fr'], fautes: [] });
    expect(lireAdresses(['pas-une-adresse', 'a@exemple.fr']).fautes).toEqual(['pas-une-adresse']);
  });

  it('prépare le mail : une adresse ne part qu’une fois, À puis Cc puis Cci', () => {
    const r = preparerNouveauMail({ a: ['a@exemple.fr'], cc: ['a@exemple.fr', 'b@exemple.fr'], cci: ['b@exemple.fr', 'c@exemple.fr'], objet: '  Formation   VO ', texte: 'Bonjour\r\n' });
    expect(r).toEqual({ a: ['a@exemple.fr'], cc: ['b@exemple.fr'], cci: ['c@exemple.fr'], objet: 'Formation VO', texte: 'Bonjour' });
  });

  it('dit pourquoi un mail ne part pas', () => {
    expect(preparerNouveauMail({ a: [], objet: 'x', texte: 'y' })).toEqual({ erreur: 'Il faut au moins un destinataire.' });
    expect(preparerNouveauMail({ a: ['nimporte'], objet: 'x', texte: 'y' })).toHaveProperty('erreur');
    expect(preparerNouveauMail({ a: ['a@exemple.fr'], objet: '', texte: 'y' })).toHaveProperty('erreur');
    expect(preparerNouveauMail({ a: ['a@exemple.fr'], objet: 'x', texte: '  ' })).toHaveProperty('erreur');
    const beaucoup = Array.from({ length: 51 }, (_, i) => `p${i}@exemple.fr`);
    expect(preparerNouveauMail({ a: ['a@exemple.fr'], cci: beaucoup, objet: 'x', texte: 'y' })).toHaveProperty('erreur');
  });

  it('ajoute la signature au texte et au HTML', () => {
    const sig = '<table><tr><td><b>Paul Exemple</b></td><td>SimTech-VO<br><a href="https://simtech-vo.fr">simtech-vo.fr</a>&nbsp;·&nbsp;LinkedIn</td></tr></table>';
    expect(texteDeSignature(sig)).toBe('Paul Exemple SimTech-VO\nsimtech-vo.fr · LinkedIn');
    expect(texteNouveau('Bonjour', sig)).toBe('Bonjour\n\n-- \nPaul Exemple SimTech-VO\nsimtech-vo.fr · LinkedIn');
    expect(texteNouveau('Bonjour', null)).toBe('Bonjour');
    expect(htmlNouveau('Bonjour <b>&', sig)).toContain('Bonjour &lt;b&gt;&amp;');
    expect(htmlNouveau('Bonjour', sig)).toContain(sig);
  });

  it('ne garde que le corps d’un fichier de signature', () => {
    expect(corpsDeSignature('<!doctype html><html><head><title>x</title></head><body style="margin:0"><!-- note --><table>t</table>\n</body></html>')).toBe('<table>t</table>');
    expect(corpsDeSignature('<table>t</table>')).toBe('<table>t</table>');
  });
});
