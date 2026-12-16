import { describe, expect, it } from 'vitest';
import { apercuCorps, domaine, lireCorps, morceaux } from './corps';

// Le texte d'une lettre de banque telle que sa version « texte » arrive (cas réel, anonymisé).
const LETTRE = `Bonjour Julien,

Vous trouverez les détails de la connexion ci-dessous.

Banque
[http://assets.exemple.fr/email/v3/logo.png]

QUELQU'UN S'EST CONNECTÉ À VOTRE COMPTE DEPUIS UN NOUVEL APPAREIL

‌ ‌

Bonjour Julien,

Vous trouverez les détails de la connexion ci-dessous.

Emplacement : France (La localisation est
basée sur l'adresse IP de connexion)

Réinitialiser le mot de passe
[https://url2820.exemple.fr/ls/click?upn=abc]

Voir notre aide [https://www.exemple.fr/aide] ou écrivez à Aide@Exemple.fr, 01 23 45 67 89.

--
L'équipe Banque
https://www.exemple.fr`;

describe('corps d’un mail', () => {
  const blocs = lireCorps(LETTRE);

  it('retire les liens d’images, les caractères invisibles et l’aperçu caché répété', () => {
    const texte = JSON.stringify(blocs);
    expect(texte).not.toContain('logo.png');
    expect(texte).not.toContain('‌');
    // « Vous trouverez… » n'apparaît qu'une fois : la seconde occurrence est gardée, après le titre.
    const paragraphes = blocs.filter((b) => b.sorte === 'paragraphe').map((b) => JSON.stringify(b));
    expect(paragraphes.filter((p) => p.includes('Vous trouverez'))).toHaveLength(1);
    expect(blocs.findIndex((b) => b.sorte === 'titre')).toBeLessThan(blocs.findIndex((b) => JSON.stringify(b).includes('Vous trouverez')));
  });

  it('fait un titre de la ligne en majuscules, recolle les lignes coupées', () => {
    expect(blocs).toContainEqual({ sorte: 'titre', texte: 'QUELQU\'UN S\'EST CONNECTÉ À VOTRE COMPTE DEPUIS UN NOUVEL APPAREIL' });
    expect(JSON.stringify(blocs)).toContain('La localisation est basée sur');
  });

  it('fait un bouton d’un libellé suivi de son lien, sur deux lignes', () => {
    expect(blocs).toContainEqual({ sorte: 'bouton', texte: 'Réinitialiser le mot de passe', url: 'https://url2820.exemple.fr/ls/click?upn=abc' });
  });

  it('met la signature à part', () => {
    const sig = blocs.at(-1);
    expect(sig?.sorte).toBe('signature');
    expect(JSON.stringify(sig)).toContain('exemple.fr');
  });

  it('reconnaît liens, mails et téléphones dans une ligne', () => {
    expect(morceaux('Voir notre aide [https://www.exemple.fr/aide] ou écrivez à Aide@Exemple.fr, 01 23 45 67 89.')).toEqual([
      { sorte: 'texte', texte: 'Voir notre aide' },
      { sorte: 'lien', texte: 'exemple.fr', url: 'https://www.exemple.fr/aide' },
      { sorte: 'texte', texte: ' ou écrivez à ' },
      { sorte: 'mail', texte: 'aide@exemple.fr' },
      { sorte: 'texte', texte: ', ' },
      { sorte: 'telephone', texte: '01 23 45 67 89', numero: '+33123456789' },
      { sorte: 'texte', texte: '.' },
    ]);
  });

  it('ne fait jamais un lien d’autre chose que http(s)', () => {
    expect(morceaux('javascript:alert(1) [javascript:alert(1)]').every((m) => m.sorte === 'texte')).toBe(true);
    expect(morceaux('voir https://exemple.fr/a).')).toEqual([
      { sorte: 'texte', texte: 'voir ' }, { sorte: 'lien', texte: 'exemple.fr', url: 'https://exemple.fr/a' }, { sorte: 'texte', texte: ').' },
    ]);
  });

  it('replie les citations et garde les listes', () => {
    const b = lireCorps('Oui, ça marche.\n\n> Le devis est prêt ?\n> Merci\n\n- un\n- deux');
    expect(b).toEqual([
      { sorte: 'paragraphe', lignes: [[{ sorte: 'texte', texte: 'Oui, ça marche.' }]] },
      { sorte: 'citation', texte: 'Le devis est prêt ?\nMerci' },
      { sorte: 'liste', elements: [[{ sorte: 'texte', texte: 'un' }], [{ sorte: 'texte', texte: 'deux' }]] },
    ]);
  });

  it('sépare les rubriques collées, sans toucher aux mots ni aux adresses', () => {
    const b = lireCorps('Appareil : Chrome sur WindowsAdresse IP : 2001:db8::1Emplacement : France');
    expect(b).toEqual([{ sorte: 'paragraphe', lignes: [
      [{ sorte: 'texte', texte: 'Appareil : Chrome sur Windows' }],
      [{ sorte: 'texte', texte: 'Adresse IP : 2001:db8::1' }],
      [{ sorte: 'texte', texte: 'Emplacement : France' }],
    ] }]);
    expect(lireCorps('Mon iPhone est prêt : merci')).toEqual([{ sorte: 'paragraphe', lignes: [[{ sorte: 'texte', texte: 'Mon iPhone est prêt : merci' }]] }]);
  });

  it('écrit un aperçu sans adresses web', () => {
    expect(apercuCorps('Réinitialiser [https://exemple.fr/x] le mot   de passe https://exemple.fr/y fin', 200)).toBe('Réinitialiser le mot de passe fin');
    expect(domaine('https://www.exemple.fr/a')).toBe('exemple.fr');
  });
});
