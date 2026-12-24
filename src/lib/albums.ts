import { supabase } from '@/lib/supabase';

import type { Company } from '@/lib/companies';

export type Album = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  snapCount: number;
};

export type AlbumInput = { name: string; description?: string | null };

type AlbumRow = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  album_snaps: { count: number }[];
};

export const ALBUM_NAME_MAX = 100;
export const ALBUM_DESCRIPTION_MAX = 1000;

function toAlbum(row: AlbumRow): Album {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    snapCount: row.album_snaps?.[0]?.count ?? 0,
  };
}

/** Readable messages for the database's album rules. */
function albumError(error: { code?: string; message: string }): Error {
  if (error.code === '23505') return new Error('You already have an album with that name.');
  if (error.code === '23514') return new Error('Album names need 1–100 characters.');
  return new Error(error.message);
}

function cleanInput(input: AlbumInput) {
  const name = input.name.trim();
  if (!name) throw new Error('Give the album a name.');
  if (name.length > ALBUM_NAME_MAX) throw new Error(`Album names can be up to ${ALBUM_NAME_MAX} characters.`);
  const description = input.description?.trim() || null;
  if (description && description.length > ALBUM_DESCRIPTION_MAX) {
    throw new Error(`Descriptions can be up to ${ALBUM_DESCRIPTION_MAX} characters.`);
  }
  return { name, description };
}

/** The signed-in user's albums, alphabetically, with how many snaps each holds. */
export async function listAlbums(): Promise<Album[]> {
  const { data, error } = await supabase
    .from('albums')
    .select('id, name, description, created_at, updated_at, album_snaps(count)')
    .order('name', { ascending: true })
    .returns<AlbumRow[]>();
  if (error) throw error;
  return data.map(toAlbum);
}

export async function getAlbum(albumId: string): Promise<Album | null> {
  const { data, error } = await supabase
    .from('albums')
    .select('id, name, description, created_at, updated_at, album_snaps(count)')
    .eq('id', albumId)
    .returns<AlbumRow[]>()
    .maybeSingle();
  if (error) throw error;
  return data ? toAlbum(data) : null;
}

export async function createAlbum(input: AlbumInput): Promise<Album> {
  const { data, error } = await supabase
    .from('albums')
    .insert(cleanInput(input))
    .select('id, name, description, created_at, updated_at, album_snaps(count)')
    .returns<AlbumRow[]>()
    .single();
  if (error) throw albumError(error);
  return toAlbum(data);
}

export async function updateAlbum(albumId: string, input: AlbumInput) {
  const { error } = await supabase.from('albums').update(cleanInput(input)).eq('id', albumId);
  if (error) throw albumError(error);
}

/** Deletes the album. Its snaps are kept; they're just no longer in this album. */
export async function deleteAlbum(albumId: string) {
  const { error } = await supabase.from('albums').delete().eq('id', albumId);
  if (error) throw error;
}

/** IDs of the snaps in an album. */
export async function listAlbumSnapIds(albumId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('album_snaps')
    .select('snap_id')
    .eq('album_id', albumId)
    .returns<{ snap_id: string }[]>();
  if (error) throw error;
  return data.map((row) => row.snap_id);
}

export type AlbumSnap = {
  id: string;
  name: string | null;
  uploadedAt: string;
};

type AlbumSnapRow = {
  id: string;
  company_name: string | null;
  uploaded_at: string;
};

/** Lists the user-owned snaps in an album for the album editor. */
export async function listAlbumSnaps(albumId: string): Promise<AlbumSnap[]> {
  const snapIds = await listAlbumSnapIds(albumId);
  if (!snapIds.length) return [];

  const { data, error } = await supabase
    .from('snaps')
    .select('id, company_name, uploaded_at')
    .in('id', snapIds)
    .order('uploaded_at', { ascending: false })
    .returns<AlbumSnapRow[]>();
  if (error) throw error;

  return data.map((row) => ({
    id: row.id,
    name: row.company_name,
    uploadedAt: row.uploaded_at,
  }));
}

/** IDs of the albums a snap is in. */
export async function listSnapAlbumIds(snapId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('album_snaps')
    .select('album_id')
    .eq('snap_id', snapId)
    .returns<{ album_id: string }[]>();
  if (error) throw error;
  return data.map((row) => row.album_id);
}

/** Adds a snap to one album (no-op if it's already there). */
export async function addSnapToAlbum(snapId: string, albumId: string) {
  const { error } = await supabase
    .from('album_snaps')
    .upsert({ album_id: albumId, snap_id: snapId }, { ignoreDuplicates: true });
  if (error) throw error;
}

/** Removes one snap from an album without deleting the snap. */
export async function removeSnapFromAlbum(snapId: string, albumId: string) {
  const { error } = await supabase
    .from('album_snaps')
    .delete()
    .eq('snap_id', snapId)
    .eq('album_id', albumId);
  if (error) throw error;
}

/** Puts a snap in exactly these albums, adding and removing memberships as needed. */
export async function setSnapAlbums(snapId: string, albumIds: string[]) {
  const current = new Set(await listSnapAlbumIds(snapId));
  const wanted = new Set(albumIds);

  const toAdd = [...wanted].filter((id) => !current.has(id));
  const toRemove = [...current].filter((id) => !wanted.has(id));

  if (toAdd.length) {
    const { error } = await supabase
      .from('album_snaps')
      .insert(toAdd.map((album_id) => ({ album_id, snap_id: snapId })));
    if (error) throw error;
  }
  if (toRemove.length) {
    const { error } = await supabase
      .from('album_snaps')
      .delete()
      .eq('snap_id', snapId)
      .in('album_id', toRemove);
    if (error) throw error;
  }
}
/** Associates a shared company with one of the signed-in user's albums. */
export async function addCompanyToAlbum(albumId: string, companyId: string) {
  const { error } = await supabase.rpc('add_company_to_album', {
    p_album_id: albumId,
    p_company_id: companyId,
  });
  if (error) throw error;
}
/** Returns the signed-in user's album IDs containing a shared company. */
export async function listCompanyAlbumIds(companyId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('album_companies')
    .select('album_id')
    .eq('company_id', companyId)
    .returns<{ album_id: string }[]>();
  if (error) throw error;
  return data.map((row) => row.album_id);
}
/** Lists global companies associated with one of the signed-in user's albums. */
export async function listAlbumCompanies(albumId: string): Promise<Company[]> {
  const { data: rpcData, error: rpcError } = await supabase.rpc('list_album_companies', {
    p_album_id: albumId,
  });
  if (!rpcError && rpcData?.length) {
    return (rpcData as {
      id: string;
      display_name: string;
      company_type: string | null;
      website: string | null;
      phone: string | null;
      email: string | null;
      description: string | null;
    }[]).map((row) => ({
      id: row.id,
      displayName: row.display_name,
      companyType: row.company_type,
      website: row.website,
      phone: row.phone,
      email: row.email,
      description: row.description,
    }));
  }

  const { data: links, error: linkError } = await supabase
    .from('album_companies')
    .select('company_id')
    .eq('album_id', albumId)
    .returns<{ company_id: string }[]>();
  if (linkError) {
    if (rpcError) throw rpcError;
    throw linkError;
  }
  if (!links.length) return [];

  const { data: rows, error: companyError } = await supabase
    .from('companies')
    .select('id, display_name, company_type, website, phone, email, description')
    .in('id', links.map((link) => link.company_id))
    .returns<{
      id: string;
      display_name: string;
      company_type: string | null;
      website: string | null;
      phone: string | null;
      email: string | null;
      description: string | null;
    }[]>();
  if (companyError) throw companyError;
  return rows.map((row) => ({
    id: row.id,
    displayName: row.display_name,
    companyType: row.company_type,
    website: row.website,
    phone: row.phone,
    email: row.email,
    description: row.description,
  }));
}
