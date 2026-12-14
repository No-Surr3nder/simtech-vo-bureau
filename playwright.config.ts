import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT_TESTS ?? 4500);

/** Parcours de base sur l'appli construite, avec un Supabase fictif : rien ne sort de la machine. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off' },
  projects: [
    { name: 'ordinateur', use: { ...devices['Desktop Chrome'] } },
    { name: 'telephone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'cle-publique-fictive-pour-les-tests',
      SUPABASE_SECRET_KEY: 'cle-secrete-fictive-pour-les-tests',
      BUREAU_MAILS_LOCAL: '.mails-locaux.jsonl',
    },
  },
});
