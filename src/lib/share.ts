import { Platform, Share } from 'react-native';

import { SNAPS_BUCKET, type Snap } from '@/lib/snaps';
import { supabase } from '@/lib/supabase';

/** How long a shared photo link keeps working. */
export const SHARE_LINK_DAYS = 7;

/** A link to the snap's photo that anyone can open until it expires. */
async function photoLink(snap: Snap): Promise<string | null> {
  if (!snap.storagePath) return null;
  const { data, error } = await supabase.storage
    .from(SNAPS_BUCKET)
    .createSignedUrl(snap.storagePath, SHARE_LINK_DAYS * 24 * 60 * 60);
  if (error) return null;
  return data.signedUrl;
}

function mapsLink(snap: Snap) {
  if (!snap.location) return null;
  const { latitude, longitude } = snap.location;
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

function subjectFor(snap: Snap) {
  return snap.companyName ? `${snap.companyName} — from SnapIt` : 'A snap from SnapIt';
}

/** The message body: the company's details, the photo link and the location. */
async function bodyFor(snap: Snap): Promise<string> {
  const lines: string[] = [];
  const heading = [snap.companyName, snap.companyType].filter(Boolean).join(' · ');
  if (heading) lines.push(heading);
  if (snap.description) lines.push(snap.description);

  const contact: string[] = [];
  if (snap.companyPhone) contact.push(`Phone: ${snap.companyPhone}`);
  if (snap.companyEmail) contact.push(`Email: ${snap.companyEmail}`);
  if (snap.companyWebsite) contact.push(`Website: ${snap.companyWebsite}`);
  if (contact.length) lines.push(contact.join('\n'));

  if (snap.notes) lines.push(`Notes: ${snap.notes}`);

  const map = mapsLink(snap);
  if (map) lines.push(`Location: ${map}`);

  const photo = await photoLink(snap);
  if (photo) lines.push(`Photo (link works for ${SHARE_LINK_DAYS} days): ${photo}`);

  lines.push('Shared from SnapIt');
  return lines.join('\n\n');
}

/**
 * Opens the system share sheet (Messages, Mail, WhatsApp, AirDrop, Notes, etc.)
 * with the snap's details and a link to its photo.
 */
export async function shareSnap(snap: Snap) {
  const message = await bodyFor(snap);
  await Share.share(
    Platform.OS === 'ios' ? { message } : { message, title: subjectFor(snap) },
    { subject: subjectFor(snap), dialogTitle: 'Share snap' }
  );
}
