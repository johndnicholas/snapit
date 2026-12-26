# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.



Notes:


1) Github is me@john-nicholas.co.uk
2) Supabase is me@john-nicholas.co.uk
3) Expo is....?
4) Apple appstore is john_d_nicholas@hotmail.com

## Closing an account

The account page includes **Close my account**. The action first shows an **Are you sure?** confirmation modal before it can run.

After confirmation, SnapIt calls the protected `delete-account` Supabase Edge Function. The function verifies the signed-in user and permanently removes:

- The Supabase Auth login account.
- The user’s profile record.
- The user’s private snap database rows.
- The user’s private snap image files in Supabase Storage.
- The user’s albums and album-to-snap links.
- The user’s company memberships and snap-company links.

Shared company master records and metadata are retained for other users. If the deleted user created a shared company, ownership is cleared rather than deleting the shared company.

This action cannot be undone. The account deletion migration must be applied before deploying the function:

```text
supabase/migrations/20261205110000_account_deletion.sql
```

Deploy the function with:

```bash
npx supabase functions deploy delete-account --project-ref YOUR_PROJECT_REF
```

The function uses Supabase’s server-side `SUPABASE_SERVICE_ROLE_KEY`, which remains inside the Edge Function environment and is never included in the mobile app.

The server-side audit logging schema, action codes and endpoint details are documented in [`documentation/LOGGING.md`](documentation/LOGGING.md).


### v1 — Core private snaps

- My Snaps list, favourites, albums, locations and snap management.
- Company search, shared company linking and related navigation links are hidden for this release.
- The Search and Locations routes remain in the codebase for later re-enablement.
- Authenticated users open directly on the Snaps list rather than the two-option interstitial menu.

### v2 — Company search and linking

- Re-enable company search and the shared company directory.
- Re-enable company metadata matching and cross-account company linking.
- Re-enable Search and Locations navigation links when the v2 experience is ready.
