import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountButton } from '@/components/account-button';
import { SnapitBrand } from '@/components/snapit-brand';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function TermsScreen() {
  const theme = useTheme();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <SnapitBrand title="Terms and Conditions" onPress={() => router.replace('/snaps')} />
          <AccountButton />
        </ThemedView>

        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="small" themeColor="textSecondary">
            Last updated: 5 December 2026
          </ThemedText>

          <ThemedText type="small">
            These terms explain how SnapIt collects and uses personal data when you use the app.
          </ThemedText>

          <Section title="Who is responsible for your data">
            <ThemedText type="small">
              The SnapIt operator is the data controller for the personal data processed through this app. For privacy questions or requests, contact the SnapIt operator at privacy@snap-it.com.
            </ThemedText>
          </Section>

          <Section title="Data we collect">
            <ThemedText type="small">
              SnapIt may collect your account email address, authentication identifiers, sign-in events and account timestamps.
            </ThemedText>
            <ThemedText type="small">
              When you add a snap, SnapIt collects the image you choose or capture, the image file metadata available through your device, and the image&apos;s MD5 fingerprint. The MD5 is used to detect an identical image uploaded again by the same user; it is not used as a person&apos;s identifier.
            </ThemedText>
            <ThemedText type="small">
              SnapIt may collect location coordinates embedded in the image&apos;s EXIF data. The app uses this to show where the photo was taken. The app does not currently use the phone&apos;s live location as a fallback.
            </ThemedText>
            <ThemedText type="small">
              SnapIt stores company details extracted from images, including company name, type, website, phone number, email address and description. It also stores information you enter, such as notes, favourites and album membership.
            </ThemedText>
          </Section>

          <Section title="How data is collected">
            <ThemedText type="small">
              You provide your email when creating or using an account, and you choose which images to add. Camera, photo-library and location-related permissions are requested by the operating system when needed.
            </ThemedText>
            <ThemedText type="small">
              Company information is extracted from images using automated processing. Only information visible in the image should be used, and missing details should not be guessed.
            </ThemedText>
            <ThemedText type="small">
              Company name, phone number and email may be normalized to match a snap with a shared company master record. This helps avoid duplicate company records while keeping each user&apos;s image and private snap data separate.
            </ThemedText>
          </Section>

          <Section title="Why we use your data">
            <ThemedText type="small">
              SnapIt uses your data to create and secure your account, store and display your snaps, extract company details, organize albums, show maps, provide search, prevent identical uploads, and provide account support.
            </ThemedText>
            <ThemedText type="small">
              Depending on the processing activity, the GDPR legal basis may be performance of the contract needed to provide the app, your consent for optional device permissions such as camera or photo access, or the operator&apos;s legitimate interests in security, service reliability and preventing duplicate records. Where consent is the legal basis, you may withdraw it by changing the relevant device permission, although features that need that permission may stop working.
            </ThemedText>
          </Section>

          <Section title="Where data is stored and who receives it">
            <ThemedText type="small">
              Account data, snap records and private images are stored with secure cloud service providers. Private images are restricted to the relevant user and are not public by default.
            </ThemedText>
            <ThemedText type="small">
              Shared company master details may be visible to SnapIt accounts that have access to that company. Sharing company metadata does not automatically share your private images, notes, favourites, albums or location. If you use the external Share action, the app creates a temporary signed photo link; anyone who receives that link can view the photo until it expires.
            </ThemedText>
          </Section>

          <Section title="Retention and account deletion">
            <ThemedText type="small">
              SnapIt keeps data for as long as it is needed to provide the service, meet legal obligations, resolve disputes and maintain security. The operator should publish precise retention periods before public release.
            </ThemedText>
            <ThemedText type="small">
              You can close your account from the account page. After confirmation, SnapIt removes your login account, profile, private snap records, private snap images, albums, album links, company memberships and snap-company links. Shared company master records are retained for other users, with your ownership removed where necessary.
            </ThemedText>
          </Section>

          <Section title="Your GDPR rights">
            <ThemedText type="small">
              Subject to the GDPR conditions and exceptions, you may ask for access to your personal data, correction of inaccurate data, erasure, restriction of processing, data portability, or object to processing based on legitimate interests. You may also withdraw consent where processing relies on consent.
            </ThemedText>
            <ThemedText type="small">
              To make a request, contact privacy@snap-it.com and explain which account or data the request concerns. You also have the right to complain to the data protection authority in the country where you live, work or believe an infringement occurred.
            </ThemedText>
          </Section>

          <Section title="Use of the app and liability">
            <ThemedText type="small">
              SnapIt is provided to help you store, organize and review information from images. Company details, classifications, locations and other information may be incomplete, out of date or inaccurate. You must check important information independently before relying on it, contacting a business, making a purchase, travelling to a location or making a business or safety decision.
            </ThemedText>
            <ThemedText type="small">
              To the maximum extent permitted by law, the SnapIt operator is not responsible for losses, damage, missed opportunities, business interruption or other consequences caused by your reliance on information shown in the app, by inaccurate or missing data, by another user&apos;s content, or by the unavailability or interruption of the app.
            </ThemedText>
            <ThemedText type="small">
              The app may depend on device permissions, networks and third-party services. The SnapIt operator does not guarantee that the app will always be available, error-free, secure or compatible with every device, operating system or third-party service. You are responsible for keeping copies of important images and information.
            </ThemedText>
            <ThemedText type="small">
              Nothing in these terms excludes or limits liability that cannot legally be excluded or limited, including liability for death or personal injury caused by negligence, fraud or fraudulent misrepresentation, or your mandatory consumer rights.
            </ThemedText>
            <ThemedText type="small">
              You are responsible for ensuring that you have the right to upload images and personal information, and for respecting the privacy and intellectual-property rights of people and businesses shown in your snaps.
            </ThemedText>
          </Section>

          <Section title="Changes to these terms">
            <ThemedText type="small">
              We may update these terms when the app, its data processing or legal requirements change. The updated date at the top of this page will change when a new version is published.
            </ThemedText>
          </Section>
        </ScrollView>
        <Pressable
          onPress={() => router.replace('/profile')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.okButton,
            { backgroundColor: theme.highlight, opacity: pressed ? 0.7 : 1 },
          ]}>
          <ThemedText type="smallBold" style={{ color: theme.onPrimaryIcon }}>
            OK
          </ThemedText>
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ThemedView style={styles.section}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {children}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
  },
  header: {
    paddingTop: Spacing.one,
    paddingBottom: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: {
    gap: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
  },
  okButton: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  section: { gap: Spacing.two },
});
