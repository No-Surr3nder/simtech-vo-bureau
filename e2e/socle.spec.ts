import { expect, test } from '@playwright/test';

test('sans connexion, toute page renvoie vers la connexion', async ({ page }) => {
  for (const chemin of ['/', '/dossiers', '/membres', '/reglages', '/taches', '/taches/nouvelle']) {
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

test('les en-têtes de sécurité sont posés et l’appli n’est pas indexée', async ({ request }) => {
  const reponse = await request.get('/connexion');
  expect(reponse.headers()['x-frame-options']).toBe('DENY');
  expect(reponse.headers()['x-content-type-options']).toBe('nosniff');
  expect(reponse.headers()['x-robots-tag']).toBe('noindex, nofollow');
  expect(reponse.headers()['x-powered-by']).toBeUndefined();
});
