'use client';

import { createBrowserClient } from '@supabase/ssr';

/**
 * Client Supabase du navigateur : seulement pour ce qui doit se passer sur l'appareil, comme
 * Face ID ou l'empreinte (WebAuthn). La session reste dans les cookies, donc le serveur la voit.
 */
export function supabaseNavigateur() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
