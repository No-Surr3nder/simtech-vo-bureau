import { expect, test } from '@playwright/test';

const UUID = '00000000-0000-4000-8000-000000000001';

test('sans connexion, toute page renvoie vers la connexion', async ({ page }) => {
  for (const chemin of ['/', '/dossiers', '/membres', '/reglages', '/taches', '/taches/nouvelle', '/agenda', '/agenda/calendrier', '/reglages/deplacement', '/lieux?q=Tours', '/messages', '/messages/nouveau', '/dossiers/nouveau', '/clients', '/clients/nouveau', '/reglages/asso', '/reglages/asso/decharge', '/reglages/catalogue', `/devis/${UUID}`, `/factures/${UUID}`, `/avoirs/${UUID}`, '/courrier', `/courrier/${UUID}`, '/boite', `/boite/${UUID}`, '/reglages/boite', '/sessions', `/sessions/${UUID}`, '/documents', `/supports/${UUID}`, `/hors-ligne/supports/${UUID}`, '/frais', '/frais/nouveau', `/frais/${UUID}`, '/argent', `/membres/${UUID}`, `/documents/${UUID}`, '/simflow', '/opsflow', '/statistiques?projet=simflow&p=7', '/courrier/nouveau', '/boite/nouveau', '/reglages/signature', '/repertoire', '/repertoire/nouveau', `/repertoire/${UUID}`, `/repertoire/${UUID}/modifier`, `/repertoire/${UUID}/vcard`, '/reglages/assistant', `/courrier/${UUID}/pieces/0`, `/dossiers/${UUID}/fichiers/${UUID}`, '/compta', '/compta/banque', '/compta/pieces', '/compta/journal', '/compta/comptes', '/compta/comptes/512', '/compta/resultat', '/compta/bilan', '/compta/export?format=fec', '/depenses', '/depenses/nouvelle', `/depenses/${UUID}`, `/depenses/${UUID}/modifier`]) {
    await page.goto(chemin);
    await expect(page).toHaveURL(/\/connexion$/);
  }
  await expect(page.getByRole('heading', { name: 'Bureau SimTech-VO' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Recevoir un code' })).toBeVisible();
});

test('une adresse invalide est refusée avec un message clair', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Ton adresse e-mail').fill('pas-une-adresse');
  await page.getByRole('button', { name: 'Recevoir un code' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Cette adresse ne semble pas valide.');
});

test('la raison d’une sortie est affichée', async ({ page }) => {
  await page.goto('/connexion?raison=acces');
  await expect(page.getByText('Ton accès au Bureau n’est pas ou plus ouvert.')).toBeVisible();
});

test('le PDF d’un devis demande une connexion, et seule l’appli peut l’afficher dans un cadre', async ({ request }) => {
  const reponse = await request.get(`/devis/${UUID}/pdf`, { maxRedirects: 0 });
  expect([307, 401]).toContain(reponse.status());
  expect(reponse.headers()['x-frame-options']).toBe('SAMEORIGIN');
  expect(reponse.headers()['content-security-policy']).toBe("frame-ancestors 'self'");
});

test('les en-têtes de sécurité sont posés et l’appli n’est pas indexée', async ({ request }) => {
  const reponse = await request.get('/connexion');
  expect(reponse.headers()['x-frame-options']).toBe('DENY');
  expect(reponse.headers()['x-content-type-options']).toBe('nosniff');
  expect(reponse.headers()['x-robots-tag']).toBe('noindex, nofollow');
  expect(reponse.headers()['x-powered-by']).toBeUndefined();
});

test('le flux de calendrier s’ouvre sans session, mais seulement avec un jeton bien formé', async ({ request }) => {
  const mauvais = await request.get('/calendrier/pas-un-jeton.ics', { maxRedirects: 0 });
  expect(mauvais.status()).toBe(404);
  // Bien formé : pas de renvoi vers la connexion. La base n'est pas joignable dans les tests : 503.
  const forme = await request.get(`/calendrier/${'a'.repeat(48)}.ics`, { maxRedirects: 0 });
  expect(forme.status()).toBe(503);
  expect(forme.headers()['location']).toBeUndefined();
});

test('l’assistant ne répond à personne sans connexion', async ({ request }) => {
  const reponse = await request.post('/assistant', { data: { question: 'Où en est le SDIS Exemple ?', historique: [] }, maxRedirects: 0 });
  expect([307, 401]).toContain(reponse.status());
  expect(await reponse.text()).not.toMatch(/SDIS Exemple/);
});

test('« Proposer une réponse » ne rédige rien sans connexion', async ({ request }) => {
  const reponse = await request.post('/assistant/brouillon', { data: { mail: '00000000-0000-4000-8000-000000000001' }, maxRedirects: 0 });
  expect([307, 401]).toContain(reponse.status());
});

test('« Lire ce mail » ne lit rien sans connexion', async ({ request }) => {
  const reponse = await request.post('/assistant/lecture', { data: { mail: '00000000-0000-4000-8000-000000000001' }, maxRedirects: 0 });
  expect([307, 401]).toContain(reponse.status());
});
