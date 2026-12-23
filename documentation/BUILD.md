# iOS Build Instructions

SnapIt uses Expo SDK 58 and EAS Build. The iOS development profile produces an internal iOS Simulator build, so you do not need local Xcode to build the project.

## Requirements

- macOS
- Node.js 22 or newer
- An Expo/EAS account with access to the SnapIt project
- A configured `.env` file for local Expo commands
- Supabase migrations and the `extract-snap` Edge Function deployed

Use the project’s Node version:

```bash
nvm use 22
npm install
```

## Environment configuration

Create `.env` from `.env.example` and set the public Supabase values:

```env
EXPO_PUBLIC_SUPABASE_URL=your-supabase-url
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

These values are client configuration. Do not put database passwords, service-role keys, or the Anthropic API key in `.env` or an `EXPO_PUBLIC_` variable.

For EAS cloud builds, make sure the same `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` values are configured in the EAS project environment if they are not available during the cloud build.

## Supabase setup

Before testing uploads, run all pending SQL files in `supabase/migrations/` in filename order using the Supabase SQL Editor. The latest company matching migrations are:

```text
20261205090000_company_master.sql
20261205100000_company_match_preflight.sql
```

Deploy the extraction Edge Function after code changes:

```bash
npx supabase functions deploy extract-snap --project-ref YOUR_PROJECT_REF
```

Set the Anthropic secret in Supabase:

```bash
npx supabase secrets set ANTHROPIC_API_KEY="your-anthropic-key" --project-ref YOUR_PROJECT_REF
```

Do not expose `ANTHROPIC_API_KEY` in the mobile app.

## Validate before building

```bash
npx tsc --noEmit
npm run lint
```

### Trade matching tests

The Claude extraction function maps natural business-type wording to the nearest supported trade. Its deterministic matcher is tested separately from the Anthropic request:

```bash
deno test supabase/functions/extract-snap/trade-matching.test.ts
```

Deno is the runtime used by Supabase Edge Functions. The tests cover exact and case-insensitive matches, word-stem matching such as “carpet and rug cleaning” → “Carpet Cleaner”, connector words, unknown businesses, and empty values.

## iOS Simulator development build

Log in to EAS:

```bash
npx eas-cli@latest login
```

Build the iOS development profile:

```bash
npx eas-cli@latest build \
  --platform ios \
  --profile development
```

The `development` profile in `eas.json` is configured with:

```json
{
  "developmentClient": true,
  "distribution": "internal",
  "ios": {
    "simulator": true
  }
}
```

After the cloud build completes, install the latest build on the iOS Simulator:

```bash
npx eas-cli@latest build:run --platform ios --latest
```

Start Metro for the development client:

```bash
npx expo start --dev-client
```

Then open the installed SnapIt development build in the simulator.

### One-command helper

The repository includes an interactive helper that checks EAS login, builds, prompts to install the simulator build, and starts Expo:

```bash
./dev-build.sh ios
```

## Preview build

Create an internal preview build for a physical iOS device or QA distribution:

```bash
npx eas-cli@latest build \
  --platform ios \
  --profile preview
```

## Production iOS build

Create a store-ready production build:

```bash
npx eas-cli@latest build \
  --platform ios \
  --profile production
```

The production profile uses remote app versioning and automatic version incrementing.

## Submit a production build to TestFlight

Before submitting, confirm that:

- The iOS app exists in App Store Connect.
- The App Store bundle identifier matches `com.john-nicholas.snapit`.
- Your Apple Developer and App Store Connect access is available to the EAS account.
- The production build completed successfully.

Submit the latest production build to App Store Connect:

```bash
npx eas-cli@latest submit \
  --platform ios \
  --profile production \
  --latest
```

EAS may prompt for Apple/App Store Connect credentials the first time. Follow the prompts to configure or select the required submission credentials.

You can also submit a specific build from the EAS dashboard by omitting `--latest` and selecting the build interactively:

```bash
npx eas-cli@latest submit \
  --platform ios \
  --profile production
```

After submission:

1. Open **App Store Connect → My Apps → SnapIt → TestFlight**.
2. Wait for Apple to finish processing the build. This can take several minutes or longer.
3. Add internal testers under **Internal Testing**, or create an external testing group if required.
4. Install the TestFlight app on the test device and accept the tester invitation.

A successful EAS submission uploads the build to App Store Connect; it does not automatically add testers or publish the build to a testing group.

## Important notes

- A new native build is required after adding native modules such as `expo-crypto`, `expo-maps`, or `expo-image-picker`.
- The configured `assets/snapit.png` splash screen is applied when a new native binary is built; Expo Go does not reproduce the final standalone splash screen exactly.
- The app’s custom URL scheme is `snapit`, used by password recovery links.
- Local `npx expo run:ios` may require a compatible local Xcode version. EAS cloud builds are the preferred path for this project.
