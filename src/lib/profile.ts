import { supabase } from '@/lib/supabase';

export type UserProfile = {
  id: string;
  email: string;
  nickname: string | null;
  postcodeFirst: string | null;
};

type ProfileRow = {
  id: string;
  email: string;
  nickname: string | null;
  postcode_first: string | null;
};

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, nickname, postcode_first')
    .eq('id', userId)
    .maybeSingle()
    .returns<ProfileRow>();
  if (error) throw error;
  return data
    ? {
        id: data.id,
        email: data.email,
        nickname: data.nickname,
        postcodeFirst: data.postcode_first,
      }
    : null;
}

export async function updateProfile(
  userId: string,
  input: { nickname: string; postcodeFirst: string }
) {
  const nickname = input.nickname.trim() || null;
  if (nickname && nickname.length > 100) throw new Error('Nicknames can be up to 100 characters.');

  const postcodeFirst = input.postcodeFirst.trim().toUpperCase() || null;
  if (postcodeFirst && postcodeFirst.length > 4) {
    throw new Error('The postcode first half can be up to 4 characters.');
  }

  const { error } = await supabase
    .from('profiles')
    .update({ nickname, postcode_first: postcodeFirst })
    .eq('id', userId);
  if (error) throw error;
}

export async function updatePostcodeFirst(userId: string, postcodeFirst: string) {
  return updateProfile(userId, { nickname: '', postcodeFirst });
}
