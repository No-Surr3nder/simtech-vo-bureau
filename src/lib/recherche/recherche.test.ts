import { describe, expect, it } from 'vitest';
import { filtrerRaccourcis, raccourcisPour } from './raccourcis';
import { extrait, motsCherches, sansAccent, surligner } from './texte';

describe('sansAccent et motsCherches', () => {
  it('cherche comme la base', () => {
    expect(sansAccent('Écureuil Zèbre ÇA')).toBe('ecureuil zebre ca');
    expect(motsCherches('  Devis   SDIS a ')).toEqual(['devis', 'sdis']);
  });
});

describe('surligner', () => {
  it('trouve malgré les accents et garde le texte d’origine', () => {
    expect(surligner('Réunion du zèbre', 'zebre reu')).toEqual([
      { texte: 'Réu', trouve: true }, { texte: 'nion du ', trouve: false }, { texte: 'zèbre', trouve: true },
    ]);
  });
  it('rend le texte tel quel sans recherche', () => {
    expect(surligner('Devis', '')).toEqual([{ texte: 'Devis', trouve: false }]);
    expect(surligner('', 'devis')).toEqual([]);
  });
  it('marque chaque occurrence', () => {
    expect(surligner('ab ab', 'ab').filter((m) => m.trouve)).toHaveLength(2);
  });
});

describe('extrait', () => {
  it('garde un texte court', () => {
    expect(extrait('Le devis est prêt', 'devis')).toBe('Le devis est prêt');
  });
  it('centre un long message sur le mot trouvé', () => {
    const long = `${'Bonjour à tous. '.repeat(10)}Le devis du SDIS est prêt.${' Merci.'.repeat(10)}`;
    const e = extrait(long, 'sdis', 60);
    expect(e.startsWith('… ')).toBe(true);
    expect(e).toContain('SDIS');
    expect(e.endsWith(' …')).toBe(true);
  });
});

describe('raccourcis', () => {
  it('trouve une page par un autre mot', () => {
    expect(filtrerRaccourcis(raccourcisPour('tresorier'), 'km').map((r) => r.lien)).toEqual(['/reglages/deplacement']);
    expect(filtrerRaccourcis(raccourcisPour('tresorier'), 'notif').map((r) => r.lien)).toContain('/reglages/notifications');
  });
  it('un formateur ne voit pas les pages du bureau', () => {
    expect(raccourcisPour('formateur').map((r) => r.lien)).not.toContain('/membres');
  });
  it('une seule lettre : les pages qui commencent par elle', () => {
    expect(filtrerRaccourcis(raccourcisPour('president'), 'a').map((r) => r.titre)).toEqual(['Accueil', 'Agenda', 'Activité', 'Argent']);
  });
});
