import { describe, expect, it } from 'vitest';
import { lireApparence, SCRIPT_APPARENCE } from './apparence';

describe('apparence', () => {
  it('ne retient que clair ou sombre ; le reste est automatique', () => {
    expect(lireApparence('clair')).toBe('clair');
    expect(lireApparence('sombre')).toBe('sombre');
    expect(lireApparence('rose')).toBe('auto');
    expect(lireApparence(undefined)).toBe('auto');
  });

  it('pose le thème du cookie avant l’affichage, et rien sans cookie', () => {
    const essai = (cookie: string) => {
      const attributs: Record<string, string> = {};
      const document = { cookie, documentElement: { setAttribute: (k: string, v: string) => { attributs[k] = v; } }, addEventListener: () => undefined, querySelectorAll: () => [] };
      new Function('document', SCRIPT_APPARENCE)(document);
      return attributs['data-theme'];
    };
    expect(essai('a=1; apparence=clair')).toBe('clair');
    expect(essai('apparence=sombre')).toBe('sombre');
    expect(essai('apparence=rose')).toBeUndefined();
    expect(essai('')).toBeUndefined();
  });
});
