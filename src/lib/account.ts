import { supabase } from '@/lib/supabase';

/** Permanently deletes the signed-in user's private account data and auth account. */
export async function deleteAccount() {
  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: {},
  });
  if (error) throw error;
  if (!data?.deleted) throw new Error('The account could not be deleted.');
}
