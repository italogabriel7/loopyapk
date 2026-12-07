import type { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { STORE_TO_REMOTE } from './mapping';

let channel: RealtimeChannel | null = null;

/** Escuta mudanças nas tabelas do usuário e chama onChange (debounce de 1 s). */
export function startRealtime(userId: string, onChange: () => void) {
  if (!isSupabaseConfigured || channel) return;
  let t: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    clearTimeout(t);
    t = setTimeout(onChange, 1000);
  };
  channel = supabase.channel(`loopy-${userId}`);
  for (const table of Object.values(STORE_TO_REMOTE)) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` }, fire);
  }
  channel.subscribe();
}

export async function stopRealtime() {
  if (channel) await supabase.removeChannel(channel);
  channel = null;
}
