import { describe, expect, it } from 'vitest';
import { texteDepuisHtml } from './html';

describe('texte tiré du HTML d’un mail', () => {
  const html = `<html><head><style>.x{}</style></head><body>
<div style="display:none;max-height:0">Aperçu caché&zwnj;&nbsp;&zwnj;</div>
<span class="preheader">Autre aperçu</span>
<img src="https://exemple.fr/logo.png" alt="Logo">
<h1>Nouvel appareil</h1>
<table><tr><td><b>Appareil :</b> Chrome sur Windows</td></tr><tr><td><b>Adresse IP :</b> 2001:db8::1</td></tr></table>
<p><a href="https://exemple.fr/reinitialiser">Réinitialiser</a></p>
<p>Écrire à <a href="mailto:aide@exemple.fr">aide@exemple.fr</a></p>
<div class="gmail_quote">Le lundi, Paul a écrit :<blockquote>ancien</blockquote></div>
</body></html>`;
  const t = texteDepuisHtml(html);

  it('retire le texte caché, les images et la citation', () => {
    expect(t).not.toMatch(/Aperçu caché|Autre aperçu|logo|ancien|a écrit/);
  });

  it('garde les titres en minuscules et sépare les lignes des tableaux', () => {
    expect(t).toContain('Nouvel appareil');
    expect(t).toMatch(/Appareil : Chrome sur Windows\n+Adresse IP : 2001:db8::1/);
  });

  it('écrit les liens « libellé <adresse> », sans répéter une adresse mail', () => {
    expect(t).toContain('Réinitialiser <https://exemple.fr/reinitialiser>');
    expect(t).toContain('Écrire à aide@exemple.fr');
  });

  it('rend vide un HTML trop lourd ou vide', () => {
    expect(texteDepuisHtml('')).toBe('');
    expect(texteDepuisHtml(`<p>${'a'.repeat(700_000)}</p>`)).toBe('');
  });
});
