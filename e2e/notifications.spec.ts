import { expect, test } from '@playwright/test';

test('sans connexion, l’activité, les notifications et la recherche renvoient vers la connexion', async ({ page }) => {
  for (const chemin of ['/activite', '/reglages/notifications', '/recherche?q=devis', '/push/cle']) {
    await page.goto(chemin);
    await expect(page).toHaveURL(/\/connexion$/);
  }
});

test('la tâche du soir refuse qui n’a pas le secret, sans renvoyer vers la connexion', async ({ request }) => {
  for (const entetes of [{}, { authorization: 'Bearer pas-le-bon-secret-du-tout' }] as Record<string, string>[]) {
    const reponse = await request.get('/cron/quotidien', { headers: entetes, maxRedirects: 0 });
    expect(reponse.status()).toBe(401);
    expect(reponse.headers()['location']).toBeUndefined();
  }
});

test('le service de notifications du téléphone est servi tel quel, à la racine', async ({ request }) => {
  const reponse = await request.get('/sw.js', { maxRedirects: 0 });
  expect(reponse.status()).toBe(200);
  expect(reponse.headers()['content-type']).toContain('javascript');
  expect(await reponse.text()).toContain("addEventListener('push'");
});

test('les icônes de l’écran d’accueil existent (iPhone, Android, barre d’état)', async ({ request }) => {
  const manifeste = await (await request.get('/manifest.webmanifest')).json();
  const sources = (manifeste.icons as { src: string; purpose?: string }[]).map((i) => i.src);
  expect(sources).toEqual(expect.arrayContaining(['/icone-192.png', '/icone-512.png', '/icone-masquable-512.png']));
  for (const chemin of [...sources.filter((s) => s.endsWith('.png')), '/badge-96.png', '/apple-icon.png']) {
    const reponse = await request.get(chemin, { maxRedirects: 0 });
    expect(reponse.status(), chemin).toBe(200);
    expect(reponse.headers()['content-type'], chemin).toBe('image/png');
  }
});
