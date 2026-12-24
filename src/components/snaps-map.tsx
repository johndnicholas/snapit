import { useMemo } from 'react';
import { FlatList, Platform, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Snap } from '@/lib/snaps';

type LocatedSnap = Snap & { location: NonNullable<Snap['location']> };

type Props = {
  snaps: Snap[];
  onOpenSnap: (snap: Snap) => void;
  compact?: boolean;
};

// Load expo-maps at runtime so the rest of the app keeps working if the
// installed app build doesn't include the map yet (it needs a new build).
type ExpoMaps = typeof import('expo-maps');
let maps: ExpoMaps | null = null;
let mapsError: string | null = null;
if (Platform.OS !== 'web') {
  try {
    // Keep older native builds working by allowing the module to be unavailable.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    maps = require('expo-maps') as ExpoMaps;
  } catch (e) {
    mapsError = e instanceof Error ? e.message : String(e);
  }
}

/** Centres the map on the snaps and picks a zoom that fits them. */
function cameraFor(points: LocatedSnap[]) {
  const lats = points.map((s) => s.location.latitude);
  const lngs = points.map((s) => s.location.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const span = Math.max(maxLat - minLat, maxLng - minLng);
  // Roughly: zoom 0 shows the whole world (360°); each level halves the span.
  const zoom = span < 0.005 ? 15 : Math.max(2, Math.min(15, Math.log2(360 / (span * 1.6))));

  return {
    coordinates: { latitude: (minLat + maxLat) / 2, longitude: (minLng + maxLng) / 2 },
    zoom,
  };
}

function label(snap: Snap) {
  return snap.companyName ?? 'Unknown company';
}

export function SnapsMap({ snaps, onOpenSnap, compact = false }: Props) {
  const theme = useTheme();

  const located = useMemo(
    () => snaps.filter((s): s is LocatedSnap => s.location != null),
    [snaps]
  );
  const camera = useMemo(() => (located.length ? cameraFor(located) : undefined), [located]);

  const openById = (id?: string) => {
    const snap = located.find((s) => s.id === id);
    if (snap) onOpenSnap(snap);
  };

  if (Platform.OS === 'web') {
    return <Message title="Map isn’t available on the web" body="Use the iOS or Android app to see your snaps on a map." />;
  }
  if (!maps) {
    return (
      <Message
        title="Map needs an app update"
        body={`This build of the app doesn’t include maps yet. Install a new development build to use the map view.${
          mapsError ? `\n\n${mapsError}` : ''
        }`}
      />
    );
  }
  if (!located.length) {
    return (
      <Message
        title="No snaps with a location yet"
        body="Snaps appear here when their photo includes GPS data. Photos chosen from your library usually do; photos taken with the in-app camera on iPhone don’t."
      />
    );
  }

  const map =
    Platform.OS === 'ios' ? (
      <maps.AppleMaps.View
        style={styles.map}
        cameraPosition={camera}
        markers={located.map((s) => ({
          id: s.id,
          coordinates: s.location,
          title: label(s),
          tintColor: s.isFavourite ? theme.highlight : theme.primary,
        }))}
        onMarkerClick={(marker: { id?: string }) => openById(marker.id)}
      />
    ) : (
      <maps.GoogleMaps.View
        style={styles.map}
        cameraPosition={camera}
        markers={located.map((s) => ({
          id: s.id,
          coordinates: s.location,
          title: label(s),
          snippet: s.companyType ?? undefined,
        }))}
        onMarkerClick={(marker: { id?: string }) => openById(marker.id)}
      />
    );

  if (compact) {
    return (
      <ThemedView style={styles.compactContainer}>
        <ThemedView style={[styles.compactMapFrame, { backgroundColor: theme.backgroundElement }]}>
          {map}
        </ThemedView>
      </ThemedView>
    );
  }

  const hidden = snaps.length - located.length;

  return (
    <ThemedView style={styles.container}>
      <ThemedView style={[styles.mapFrame, { backgroundColor: theme.backgroundElement }]}>
        {map}
      </ThemedView>

      <ThemedText type="small" themeColor="textSecondary">
        {located.length} {located.length === 1 ? 'snap' : 'snaps'} on the map
        {hidden > 0 ? ` · ${hidden} without a location` : ''}. Tap a pin or a row to open it.
      </ThemedText>

      <FlatList
        style={styles.list}
        data={located}
        keyExtractor={(s) => s.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onOpenSnap(item)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${label(item)}`}
            style={({ pressed }) => [
              styles.row,
              { borderColor: theme.backgroundSelected },
              pressed && { backgroundColor: theme.backgroundElement },
            ]}>
            <ThemedText type="small" numberOfLines={1} style={styles.rowName}>
              {label(item)}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.rowType}>
              {item.companyType ?? '—'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              ›
            </ThemedText>
          </Pressable>
        )}
      />
    </ThemedView>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <ThemedView style={styles.messageWrap}>
      <ThemedView type="backgroundElement" style={styles.message}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          {body}
        </ThemedText>
      </ThemedView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: Spacing.two,
  },
  compactContainer: {
    width: '100%',
  },
  compactMapFrame: {
    width: '100%',
    height: 160,
    borderRadius: Spacing.three,
    overflow: 'hidden',
  },
  mapFrame: {
    flex: 3,
    minHeight: 160,
    borderRadius: Spacing.three,
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  list: {
    flex: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two + Spacing.one,
    paddingHorizontal: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowName: {
    flex: 2,
  },
  rowType: {
    flex: 1,
  },
  messageWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  message: {
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.four,
    padding: Spacing.five,
  },
  centered: {
    textAlign: 'center',
  },
});
