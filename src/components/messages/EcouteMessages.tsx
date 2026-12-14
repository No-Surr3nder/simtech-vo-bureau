'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseNavigateur } from '@/lib/supabase/navigateur';

/**
 * Partout dans le Bureau : quand un message arrive, la pastille du menu et la liste se mettent
 * à jour toutes seules. La base ne livre que les messages qu'on a le droit de lire.
 */
export function EcouteMessages({ moi }: { moi: string }) {
  const router = useRouter();
  useEffect(() => {
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    let canal: ReturnType<ReturnType<typeof supabaseNavigateur>['channel']> | null = null;
    try {
      const supabase = supabaseNavigateur();
      canal = supabase.channel('messages-partout')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (charge) => {
          if ((charge.new as { auteur?: string }).auteur === moi) return;
          clearTimeout(minuteur);
          minuteur = setTimeout(() => router.refresh(), 600);
        })
        .subscribe();
    } catch (erreur) {
      console.error('Écoute des messages', erreur);
    }
    return () => {
      clearTimeout(minuteur);
      if (canal) void supabaseNavigateur().removeChannel(canal);
    };
  }, [moi, router]);
  return null;
}
