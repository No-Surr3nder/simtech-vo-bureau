import { expect, test, type Page } from '@playwright/test';

/** Simule un appareil avec Face ID / empreinte (authentificateur virtuel de Chromium). */
async function ajouterFaceId(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
  });
}

const BOUTON_FACE_ID = 'Ouvrir avec Face ID ou l’empreinte';

test('sans Face ID sur l’appareil, seul le code est proposé', async ({ page }) => {
  await page.goto('/connexion');
  await expect(page.getByRole('button', { name: 'Recevoir un code' })).toBeVisible();
  await expect(page.getByRole('button', { name: BOUTON_FACE_ID })).toHaveCount(0);
});

test('avec Face ID, le bouton vient en second, puis en premier une fois l’appareil connu', async ({ page }) => {
  await ajouterFaceId(page);
  await page.goto('/connexion');
  const faceId = page.getByRole('button', { name: BOUTON_FACE_ID });
  const code = page.getByRole('button', { name: 'Recevoir un code' });
  await expect(faceId).toBeVisible();
  await expect(faceId).toHaveClass(/bouton-secondaire/);
  await expect(code).toHaveClass(/bouton-principal/);

  await page.evaluate(() => localStorage.setItem('bureau-cle-active', 'oui'));
  await page.reload();
  await expect(faceId).toHaveClass(/bouton-principal/);
  await expect(code).toHaveClass(/bouton-secondaire/);
});

test('un échec de Face ID donne un message clair et laisse le code disponible', async ({ page }) => {
  await ajouterFaceId(page);
  await page.goto('/connexion');
  await page.getByRole('button', { name: BOUTON_FACE_ID }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('reçois un code');
  await expect(page.getByRole('button', { name: 'Recevoir un code' })).toBeEnabled();
});
