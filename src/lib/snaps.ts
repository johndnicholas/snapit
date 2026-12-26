import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { md5ArrayBuffer } from '@/lib/md5';
import { supabase } from '@/lib/supabase';

export const SNAPS_BUCKET = 'snaps';
const SIGNED_URL_TTL_SECONDS = 60 * 60;

/** 'photo' = from the image's GPS data; 'device' = the phone's location at upload. */
export type SnapLocation = { latitude: number; longitude: number; source: 'photo' | 'device' };

export type ExtractionStatus = 'pending' | 'processing' | 'done' | 'failed';
export type WouldUseAgain = 0 | 2 | 3;
export type RecommendationSource = 0 | 1 | 2 | 3 | 4 | 5;

export type Snap = {
  id: string;
  userId: string;
  uploadedAt: string;
  companyName: string | null;
  companyType: string | null;
  companyWebsite: string | null;
  companyPhone: string | null;
  companyEmail: string | null;
  description: string | null;
  notes: string | null;
  storagePath: string | null;
  /** MD5 of the exact bytes stored in Supabase Storage. */
  imageMd5: string | null;
  /** Progress of reading the company details from the image with Claude. */
  extractionStatus: ExtractionStatus;
  extractionError: string | null;
  updatedAt: string;
  isFavourite: boolean;
  personallyUsed: boolean;
  wouldUseAgain: WouldUseAgain | null;
  recommendationSource: RecommendationSource | null;
  /** Where the photo was taken, if known. */
  location: SnapLocation | null;
  /** Temporary URL for displaying the image. */
  url: string | null;
};

/** Fields that can be edited after upload (eventually filled in from the image). */
export type SnapDetails = Partial<
  Pick<
    Snap,
    | 'companyName'
    | 'companyType'
    | 'companyWebsite'
    | 'companyPhone'
    | 'companyEmail'
    | 'description'
    | 'notes'
    | 'personallyUsed'
    | 'wouldUseAgain'
    | 'recommendationSource'
  >
>;

type SnapRow = {
  id: string;
  user_id: string;
  uploaded_at: string;
  company_name: string | null;
  company_type: string | null;
  company_website: string | null;
  company_phone: string | null;
  company_email: string | null;
  description: string | null;
  notes: string | null;
  storage_path: string | null;
  image_md5: string | null;
  extraction_status: ExtractionStatus;
  extraction_error: string | null;
  updated_at: string;
  is_favourite: boolean;
  personally_used: boolean;
  would_use_again: WouldUseAgain | null;
  recommendation_source: RecommendationSource | null;
  latitude: number | null;
  longitude: number | null;
  location_source: 'photo' | 'device' | null;
};

const SNAP_COLUMNS =
  'id, user_id, uploaded_at, company_name, company_type, company_website, company_phone, company_email, description, notes, storage_path, image_md5, extraction_status, extraction_error, updated_at, is_favourite, personally_used, would_use_again, recommendation_source, latitude, longitude, location_source';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/webp': 'webp',
};

/**
 * Creates a random (version 4) UUID for a new snap.
 * React Native's JavaScript engine (Hermes) has no global `crypto`, so outside
 * the web this builds one from Math.random. The IDs only need to be unique, not
 * secret (access is enforced by row-level security), and the database rejects
 * duplicates anyway.
 */
function newSnapId(): string {
  const webCrypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof webCrypto?.randomUUID === 'function') return webCrypto.randomUUID();

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

/** Reads a local image (file:// on native, blob:/data: on web) into bytes. */
async function readImage(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    return response.arrayBuffer();
  }
  return new File(uri).arrayBuffer();
}

/** Lists the signed-in user's snaps, newest first, with temporary view URLs. */
export async function listSnaps(): Promise<Snap[]> {
  const { data, error } = await supabase
    .from('snaps')
    .select(SNAP_COLUMNS)
    .order('uploaded_at', { ascending: false })
    .returns<SnapRow[]>();
  if (error) throw error;
  if (!data.length) return [];

  const storagePaths = data.flatMap((row) => (row.storage_path ? [row.storage_path] : []));
  const signed = storagePaths.length
    ? await supabase.storage
        .from(SNAPS_BUCKET)
        .createSignedUrls(storagePaths, SIGNED_URL_TTL_SECONDS)
    : { data: [], error: null };
  if (signed.error) throw signed.error;

  const urlByPath = new Map(signed.data.map((s) => [s.path, s.signedUrl]));
  return data.map((row) => toSnap(row, row.storage_path ? urlByPath.get(row.storage_path) ?? null : null));
}

function toSnap(row: SnapRow, url: string | null): Snap {
  return {
    id: row.id,
    userId: row.user_id,
    uploadedAt: row.uploaded_at,
    companyName: row.company_name,
    companyType: row.company_type,
    companyWebsite: row.company_website,
    companyPhone: row.company_phone,
    companyEmail: row.company_email,
    description: row.description,
    notes: row.notes,
    storagePath: row.storage_path,
    imageMd5: row.image_md5,
    extractionStatus: row.extraction_status,
    extractionError: row.extraction_error,
    updatedAt: row.updated_at,
    isFavourite: row.is_favourite,
    personallyUsed: row.personally_used,
    wouldUseAgain: row.would_use_again,
    recommendationSource: row.recommendation_source,
    location:
      row.latitude != null && row.longitude != null && row.location_source
        ? { latitude: row.latitude, longitude: row.longitude, source: row.location_source }
        : null,
    url,
  };
}

/** Loads a single snap (with a temporary view URL), or null if it doesn't exist. */
export async function getSnap(snapId: string): Promise<Snap | null> {
  const { data, error } = await supabase
    .from('snaps')
    .select(SNAP_COLUMNS)
    .eq('id', snapId)
    .returns<SnapRow[]>()
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const signed = data.storage_path
    ? await supabase.storage.from(SNAPS_BUCKET).createSignedUrl(data.storage_path, SIGNED_URL_TTL_SECONDS)
    : { data: null, error: null };
  return toSnap(data, signed.data?.signedUrl ?? null);
}

/** A read normally takes seconds; after this long a "processing" snap is treated as stuck. */
const EXTRACTION_TIMEOUT_MS = 2 * 60 * 1000;

/** True while Claude is (still plausibly) reading the snap's photo. */
export function isExtractionRunning(snap: Pick<Snap, 'extractionStatus' | 'updatedAt'>) {
  if (snap.extractionStatus !== 'processing') return false;
  return Date.now() - new Date(snap.updatedAt).getTime() < EXTRACTION_TIMEOUT_MS;
}

/** True if the snap's details were never read, or reading got stuck. */
export function isExtractionStuck(snap: Pick<Snap, 'extractionStatus' | 'updatedAt'>) {
  return (
    snap.extractionStatus === 'pending' ||
    (snap.extractionStatus === 'processing' && !isExtractionRunning(snap))
  );
}

/**
 * Asks the extract-snap Edge Function to read the company details from the
 * snap's image with Claude. Resolves once the details have been saved.
 */
export async function extractSnapDetails(snapId: string) {
  const { error } = await supabase.functions.invoke('extract-snap', { body: { snapId } });
  if (!error) return;

  // Edge Function errors carry the response; surface its message if there is one.
  const context = (error as { context?: Response }).context;
  const body = context ? await context.json().catch(() => null) : null;
  let message: string = body?.error ?? body?.message ?? error.message;
  if (context?.status === 404) {
    message = 'The extract-snap Edge Function was not found. Deploy it in the Supabase dashboard.';
  }

  // If the function couldn't run at all, it can't record the failure itself,
  // so record it here; otherwise the snap would look like it's still being read.
  await supabase
    .from('snaps')
    .update({ extraction_status: 'failed', extraction_error: message })
    .eq('id', snapId)
    .neq('extraction_status', 'done');

  throw new Error(message);
}

export type ExtractedSnapDetails = {
  company_name: string | null;
  company_type: string | null;
  company_website: string | null;
  company_phone: string | null;
  company_email: string | null;
  description: string | null;
};

export type SnapUploadResult = {
  snapId: string;
  needsExtraction: boolean;
};

/** Runs Claude before persistence so company matching can happen before the snap row is created. */
export async function previewSnapDetails(storagePath: string): Promise<ExtractedSnapDetails> {
  const { data, error } = await supabase.functions.invoke('extract-snap', {
    body: { storagePath, preview: true },
  });
  if (error) throw error;
  if (!data?.details) throw new Error('The extraction preview returned no details.');
  return data.details as ExtractedSnapDetails;
}

/** Completes extraction and links a persisted snap to its shared company master. */
export async function linkExtractedCompany(snapId: string, details: ExtractedSnapDetails) {
  const { error } = await supabase.rpc('link_extracted_company', {
    p_snap_id: snapId,
    p_company_name: details.company_name ?? '',
    p_company_type: details.company_type ?? '',
    p_company_website: details.company_website ?? '',
    p_company_phone: details.company_phone ?? '',
    p_company_email: details.company_email ?? '',
    p_description: details.description ?? '',
  });
  if (error) throw error;
}

/**
 * Uploads an image to Storage at snaps/<user id>/<snap id>.<ext>
 * and records it in the snaps table.
 */
export async function uploadSnap(
  userId: string,
  uri: string,
  mimeType = 'image/jpeg',
  location: SnapLocation | null = null
): Promise<SnapUploadResult> {
  const contentType = EXTENSIONS[mimeType] ? mimeType : 'image/jpeg';
  const snapId = newSnapId();
  const storagePath = `${userId}/${snapId}.${EXTENSIONS[contentType]}`;

  const bytes = await readImage(uri);
  const { error: uploadError } = await supabase.storage
    .from(SNAPS_BUCKET)
    .upload(storagePath, bytes, { contentType, upsert: false });
  if (uploadError) throw uploadError;

  const removeUploadedObject = async () => {
    const { error } = await supabase.storage.from(SNAPS_BUCKET).remove([storagePath]);
    if (error) throw error;
  };
  const cleanupUploadedObject = async () => {
    try {
      await removeUploadedObject();
    } catch (cleanupError) {
      console.warn('Could not remove temporary uploaded image', cleanupError);
    }
  };

  try {
    // Hash only after Storage has accepted the object, using the exact bytes sent above.
    const imageMd5 = await md5ArrayBuffer(bytes);
    const { data: existingSnaps, error: lookupError } = await supabase
      .from('snaps')
      .select('id')
      .eq('user_id', userId)
      .eq('image_md5', imageMd5)
      .limit(1)
      .returns<{ id: string }[]>();
    if (lookupError) throw lookupError;

    const existingSnapId = existingSnaps[0]?.id;
    if (existingSnapId) {
      await removeUploadedObject();
      return { snapId: existingSnapId, needsExtraction: true };
    }

    // This is best-effort so an unavailable Edge Function does not block uploads.
    let extracted: ExtractedSnapDetails | null = null;
    try {
      extracted = await previewSnapDetails(storagePath);
    } catch (previewError) {
      console.warn('Could not preview snap details before saving', previewError);
    }

    const { error: insertError } = await supabase
      .from('snaps')
      .insert({
        id: snapId,
        user_id: userId,
        storage_path: storagePath,
        image_md5: imageMd5,
        company_name: extracted?.company_name ?? null,
        company_type: extracted?.company_type ?? null,
        company_website: extracted?.company_website ?? null,
        company_phone: extracted?.company_phone ?? null,
        company_email: extracted?.company_email ?? null,
        description: extracted?.description ?? null,
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
        location_source: location?.source ?? null,
      });
    if (insertError) throw insertError;

    if (extracted) {
      try {
        await linkExtractedCompany(snapId, extracted);
        return { snapId, needsExtraction: false };
      } catch (linkError) {
        console.warn('Could not link the preflight company match', linkError);
      }
    }

    return { snapId, needsExtraction: true };
  } catch (error) {
    // Hash, lookup, preview, or insert failures must not leave the temporary object behind.
    await cleanupUploadedObject();
    throw error;
  }
}

/** Creates a snap record without an image for manual entry. */
export async function createManualSnap(details: SnapDetails): Promise<string> {
  const companyName = details.companyName?.trim();
  if (!companyName) throw new Error('Company name is required.');

  const { data, error } = await supabase
    .from('snaps')
    .insert({
      company_name: companyName,
      company_type: details.companyType?.trim() || 'Other',
      company_website: details.companyWebsite ?? null,
      company_phone: details.companyPhone ?? null,
      company_email: details.companyEmail ?? null,
      description: details.description ?? null,
      notes: details.notes ?? null,
      personally_used: details.personallyUsed ?? false,
      would_use_again: details.wouldUseAgain ?? null,
      recommendation_source: details.recommendationSource ?? null,
    })
    .select('id')
    .single<{ id: string }>();
  if (error) throw error;
  return data.id;
}

/** Updates a snap's details. Only the fields provided are changed. */
export async function updateSnapDetails(snapId: string, details: SnapDetails) {
  const columns: Record<string, string | number | boolean | null> = {};
  if (details.companyName !== undefined) columns.company_name = details.companyName;
  if (details.companyType !== undefined) columns.company_type = details.companyType;
  if (details.companyWebsite !== undefined) columns.company_website = details.companyWebsite;
  if (details.companyPhone !== undefined) columns.company_phone = details.companyPhone;
  if (details.companyEmail !== undefined) columns.company_email = details.companyEmail;
  if (details.description !== undefined) columns.description = details.description;
  if (details.notes !== undefined) columns.notes = details.notes;
  if (details.personallyUsed !== undefined) columns.personally_used = details.personallyUsed;
  if (details.wouldUseAgain !== undefined) columns.would_use_again = details.wouldUseAgain;
  if (details.recommendationSource !== undefined) columns.recommendation_source = details.recommendationSource;
  if (!Object.keys(columns).length) return;

  const { error } = await supabase.from('snaps').update(columns).eq('id', snapId);
  if (error) throw error;
}

/** Marks or unmarks a snap as a favourite. */
export async function setFavourite(snapId: string, isFavourite: boolean) {
  const { error } = await supabase
    .from('snaps')
    .update({ is_favourite: isFavourite })
    .eq('id', snapId);
  if (error) throw error;
}

/** Deletes a snap's file and its row. */
export async function deleteSnap(snap: Pick<Snap, 'id' | 'storagePath'>) {
  if (snap.storagePath) {
    const { error: removeError } = await supabase.storage
      .from(SNAPS_BUCKET)
      .remove([snap.storagePath]);
    if (removeError) throw removeError;
  }

  const { error } = await supabase.from('snaps').delete().eq('id', snap.id);
  if (error) throw error;
}
