import { supabase } from '@/lib/supabase';

export type UserProfile = {
  id: string;
  email: string;
  postcodeFirst: string | null;
};

type ProfileRow = {
  id: string;
  email: string;
  postcode_first: string | null;
};

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, postcode_first')
    .eq('id', userId)
    .maybeSingle()
    .returns<ProfileRow>();
  if (error) throw error;
  return data
    ? { id: data.id, email: data.email, postcodeFirst: data.postcode_first }
    : null;
}

export async function updatePostcodeFirst(userId: string, postcodeFirst: string) {
  const value = postcodeFirst.trim().toUpperCase() || null;
  if (value && value.length > 4) throw new Error('The postcode first half can be up to 4 characters.');

  const { error } = await supabase
    .from('profiles')
    .update({ postcode_first: value })
    .eq('id', userId);
  if (error) throw error;
}
