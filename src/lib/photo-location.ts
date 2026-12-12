import type { SnapLocation } from '@/lib/snaps';

type Exif = Record<string, unknown>;

/** Parses a GPS coordinate: a decimal number, "51.5", or degrees/minutes/seconds like "51/1,30/1,1234/100". */
function parseCoordinate(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (Array.isArray(value)) {
    const [d = 0, m = 0, s = 0] = value.map(Number);
    return [d, m, s].every(Number.isFinite) ? d + m / 60 + s / 3600 : null;
  }
  if (typeof value !== 'string' || !value.trim()) return null;

  const parts = value.split(',').map((part) => {
    const [num, den] = part.trim().split('/').map(Number);
    return den ? num / den : num;
  });
  if (!parts.every(Number.isFinite)) return null;
  const [d = 0, m = 0, s = 0] = parts;
  return d + m / 60 + s / 3600;
}

/** Applies the hemisphere: S and W are negative. */
function withRef(value: number | null, ref: unknown, negativeRef: 'S' | 'W'): number | null {
  if (value == null) return null;
  const r = typeof ref === 'string' ? ref.trim().toUpperCase() : '';
  return r.startsWith(negativeRef) ? -Math.abs(value) : value;
}

/**
 * Reads where a photo was taken from its EXIF data, as returned by
 * expo-image-picker with `exif: true`. Handles the iOS format ({GPS} dictionary)
 * and the Android format (flat GPSLatitude / GPSLongitude tags).
 * Returns null when the photo has no usable location.
 */
export function locationFromExif(exif: Exif | null | undefined): SnapLocation | null {
  if (!exif) return null;

  let lat: number | null = null;
  let lng: number | null = null;

  const gps = exif['{GPS}'] as Exif | undefined;
  if (gps && typeof gps === 'object') {
    lat = withRef(parseCoordinate(gps.Latitude), gps.LatitudeRef, 'S');
    lng = withRef(parseCoordinate(gps.Longitude), gps.LongitudeRef, 'W');
  }
  if (lat == null || lng == null) {
    lat = withRef(parseCoordinate(exif.GPSLatitude), exif.GPSLatitudeRef, 'S');
    lng = withRef(parseCoordinate(exif.GPSLongitude), exif.GPSLongitudeRef, 'W');
  }

  if (lat == null || lng == null) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  // 0,0 is what some cameras write when there's no fix.
  if (lat === 0 && lng === 0) return null;

  return { latitude: lat, longitude: lng, source: 'photo' };
}
