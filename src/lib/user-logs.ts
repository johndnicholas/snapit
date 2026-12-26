import { supabase } from '@/lib/supabase';

export type UserLogAction = 0 | 1 | 9;

/** Records an authentication or other client event through the server-side RPC. */
export async function logUserAction(action: UserLogAction, detail?: string) {
  const { error } = await supabase.rpc('log_user_action', {
    p_action: action,
    p_detail: detail ?? null,
  });
  if (error) throw error;
}
