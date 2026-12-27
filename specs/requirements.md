# SnapIt — Requirements & Decisions

A running record of product requirements and the decisions behind them.
Last updated: 5 December 2026.

## Tech stack

| Area | Choice | Notes |
| --- | --- | --- |
| App framework | Expo SDK 58 (React Native 0.88) | Mobile-first; also runs on web. |
| Navigation | Expo Router (`src/app/`) | File-based routes. |
| Backend / auth | Supabase (`@supabase/supabase-js`) | Client in `src/lib/supabase.ts`. |
| Session storage | `expo-sqlite` localStorage | Keeps users signed in across launches. |
| File storage | Supabase Storage (private `snaps` bucket) | Chosen over AWS S3 for now — see R19. |
| Font | Geist (`@expo-google-fonts/geist`, `expo-font`) | Loaded at runtime; no new build needed. |
| Photos | `expo-image-picker` (camera + library), `expo-image` (display) | Camera captures one photo; the library supports batches of up to 5 photos. Needs a new development build. |
| Image hashing | `expo-crypto` with a byte-oriented web fallback | Stores a lowercase MD5 of the exact bytes uploaded to Storage. Native hashing requires a new development build. |
| Reading photos | Claude (Anthropic API) via a Supabase Edge Function | See R21. |
| Maps | `expo-maps` (Apple Maps on iOS 17+, Google Maps on Android) | Needs a new development build; Android needs a Google Maps API key. |
| Config | `.env` — `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | See `.env.example`. |

## Look and feel

- **R25.** Visual style: modern and warm, using the **SnapIt logo orange** (`#FF6500`) for primary buttons, selected states, icons, stars and interactive accents (`src/constants/theme.ts`).

  | Role | Light | Dark | Used for |
  | --- | --- | --- | --- |
  | `primary` / `highlight` | `#FF6500` | `#FF6500` | Main buttons, account icons, selected chips and view switch, album checkboxes, stars and map pins |
  | `onPrimary` | `#1F1412` | `#1F1412` | Text on logo-orange buttons |
  | `onPrimaryIcon` | `#FFFFFF` | `#FFFFFF` | Icons and spinners inside logo-orange buttons |
  | `accent` | `#FF6500` | `#FF6500` | Links and interactive icons |
  | `accentSoft` | `#F8E4D5` | `#3A2418` | Album chips on the snap detail screen |
  | `danger` | `#B3261E` | `#F2726B` | Errors and Delete |
  | Backgrounds / text | Warm off-white `#FBF7F4`, cards `#F3EBE5`, text `#1F1412` | Warm near-black `#141011`, cards `#221A19`, text `#F6EEE9` | |

  - All text/background pairs meet WCAG AA (4.5:1), checked for both modes. Dark text is used on the logo-orange buttons for contrast.
  - The logo and splash screen use `#FF6500`; all primary buttons and interactive icons use the same logo orange.
  - Buttons and text fields have 12 pt rounded corners; navigation headers have no shadow and use the app's colours.
- **R27.** The app rotates (portrait and landscape; `"orientation": "default"` in `app.json`, applied by the next build):
  - Login screen scrolls when it doesn't fit, e.g. landscape with the keyboard open.
  - Snaps grid uses 3 columns on narrow screens, 4 from 460 pt and 5 from 640 pt wide.
  - In landscape the Snaps header hides "Signed in as" and the hint line to save height; the map's minimum height is 160 pt.
  - Snap detail, Albums and the pop-up sheets (album form, album picker, type picker) keep content clear of the notch and home indicator in landscape.
- **R26.** Font: **Geist** (Vercel, SIL Open Font License) via `@expo-google-fonts/geist`, loaded in the root layout before any screen is shown. Weights: Regular 400 (body), Medium 500, SemiBold 600 (bold text, links, headers), Bold 700 (titles). If the font can't load, the app carries on with the system font. Titles use slightly tighter letter spacing.

## Screens

### Home / login (`src/app/index.tsx`)

- **R1.** Shows the SnapIt logo (animated icon) and the heading **"Welcome to SnapIt"**.
- **R2.** The Expo starter "get started" panel is removed.
- **R3.** Below the heading is a single form with an **Email** field and a **Password** field.
- **R4.** The login identifier is an **email address only** (no usernames).
  - *Decision:* Supabase Auth signs users in by email, so the original "username" field became "Email". Usernames would need a custom lookup and aren't planned.
- **R5.** Malformed email addresses are rejected with "Enter a valid email address." before any check runs.
- **R6.** When the user finishes the email field (on blur, or pressing Next), the app checks whether an account exists for that email.
  - Account exists → submit button reads **"Log in"**.
  - No account → submit button reads **"Create account"**, with hints that a new password (min. 6 characters) is being chosen.
  - Changing the email resets the form back to "Log in" until it's checked again.
  - If the check fails (e.g. the database function is missing), the form falls back to "Log in".
- **R7.** "Log in" uses `supabase.auth.signInWithPassword`; "Create account" uses `supabase.auth.signUp`.
- **R8.** Errors from Supabase are shown under the form. While submitting, the button shows a spinner and the fields are locked.
- **R9.** If email confirmation is enabled, a successful sign-up shows "Check your email for a confirmation link, then log in" instead of signing in.
- **R10.** The form moves above the keyboard on iOS.

### Snaps (`src/app/snaps.tsx`)

- **R11.** Shown after a successful login or sign-up.
- **R12.** Header shows "Snaps", "Signed in as <email>" and a **Sign out** link. Signing out returns the user to the login screen.
- **R13.** Shows the user's own snaps as a 3-column photo grid, newest first, with pull-to-refresh. With no snaps, shows a "No snaps yet" placeholder. In the snaps list, the first section is **Recently added** with the latest three snaps, followed by **Contacts** containing the remaining snaps.
- **R13a.** **Take photo** (iOS/Android only) opens the camera and creates one snap; **Choose photos** opens the photo library and supports selecting up to 5 images in one batch. Each selected image is uploaded independently, appears in the grid when its upload succeeds, is added to the selected album when possible, and is queued for company-detail extraction. A failed upload or album link does not cancel the other photos, and a summary reports any photos that could not be added.
- **R13a1.** **Add manually** is available from the add-snap action. It opens a new snap form without an image; saving company details or feedback creates a snap with a null `storage_path`.
- **R13aa.** Duplicate photo uploads are detected by the MD5 of the exact uploaded bytes. If the signed-in user already has a snap with that hash, the newly uploaded duplicate object is removed, no second database row is created, and the existing snap ID continues through album assignment and company-detail extraction.
- **R13ab.** Company metadata is maintained in a shared master list separate from user-owned images. When a user selects a photo, the image is temporarily uploaded and Claude extracts the company title, phone number and email before the `public.snaps` row is created. A server-side preflight checks other users' snaps and company records using title + phone or title + email; matching images still create a private user snap but reuse the shared company master. Different users' image files are never merged.
- **R13b.** Press and hold a snap to delete it, after a confirmation. Deleting removes both the file and its database row.
- **R13c.** After upload, each tile shows "Reading…" while its details are being read, then the company name (or "Couldn't read" if reading failed).
  - If the Edge Function can't be called at all (e.g. not deployed), the app records the failure on the snap itself, so it never shows "Reading…" indefinitely.
  - A snap still "processing" after 2 minutes is treated as stuck and shown as not read, with the option to read it again.
  - The sort filter offers **Title A–Z** by default, **Title Z–A**, **Date newest first** and **Date oldest first**. Date sorting compares the snap upload timestamp; title sorting uses the displayed company title.
- **R13d.** Tap a snap to open its detail screen.
- **R13p.** **Favourite star:** every snap has a ☆/★ toggle — top-right of each grid tile, a column in the list and favourites tables, and in the snap detail screen's header. Tapping it updates straight away and is saved in the background; if saving fails the star reverts and an error is shown.
- **R13k.** An **album bar** above the view switch: **All snaps**, one chip per album (name and snap count), and **Manage albums** (or **+ New album** when there are none). Choosing an album shows only its snaps in grid, list and map, with the album's description underneath. Photos added while an album is selected go straight into it. `/snaps?album=<id>` opens the page filtered to that album.
- **R13j.** A **Grid / List / Map / ★ Favourites** switch under the header changes how snaps are shown. The choice is remembered between launches.
  - **List view:** a table with columns **Company**, **Type** and **Phone**, and a sticky header row. Missing values show "—"; a snap still being read shows "Reading…" as its company.
  - Each row opens that snap's detail screen; press and hold a row to delete it (same as the grid). Pull to refresh works in grid and list.
  - **Map view** (`src/components/snaps-map.tsx`): every snap with a location is a pin (Apple Maps on iOS, Google Maps on Android), titled with the company name. The map centres and zooms to fit all pins. Tapping a pin opens the snap (needs iOS 18+ on iPhone).
  - Under the map, a list of the mapped snaps (company and type) also opens each snap, so it works on iOS 17 too, plus a count of snaps without a location.
  - Not available on the web. If the installed app build doesn't include maps yet, or no snaps have a location, the view explains this instead of showing a map.
  - **Favourites view:** the same table as the list view (Company, Type, Phone), showing only favourite snaps, newest first. Rows open the snap; the star unfavourites it (it then leaves the view). Respects the selected album. Shows "No favourites yet — tap the ☆ on any snap" when empty.

### Snap detail (`src/app/snap/[id].tsx`)

- **R13e.** Shows the photo, the upload date/time, and editable fields: company name, type, website, phone number, email, description, notes, I've used them (Yes/No), Would you use them again? (No/Unsure/Yes), and How did I find them? (Recommendation, Personal network, Snapped, Found online, Advert or Other).
  - **Type** opens a searchable picker of trades grouped by category. Search matches names, categories and keywords (e.g. "boiler" finds Heating Engineer). Users can also enter a custom type ("Use '…'") or clear it; custom values are labelled as not in the list. **Save** is enabled only when something has changed.
  - **Phone number** accepts mobile and landline formats, including country codes, spaces, parentheses and hyphens. **Email** must use a valid email format before the form can be saved.
- **R13f.** An **Open website** link appears once a website is saved. (Calling moved to the contact buttons, R13q.)
- **R13l.** **Albums** card: shows the albums this snap is in, with **Add to album** / **Change**. This opens a checklist of all the user's albums (tick any number) with **+ New album**; a newly created album is ticked automatically. Changes are saved when the user taps **Done**.
- **R13q.** Next to **Share**, contact buttons appear only when the saved details support them:
  - **Email** if the snap has a valid email address: opens the email app with a new message to the company.
  - **Text** if the phone number is a UK mobile (07…, +44 7…, 0044 7…; "+44 (0)7…" is handled): opens Messages with a new text to it.
  - **Call** if any phone number is set: opens the phone's call screen.
  - Buttons use the saved values, so edits must be saved first. If the device can't open the app (e.g. the iOS Simulator), a message explains why. Logic in `src/lib/contact.ts`.
  - *Decision:* only UK mobiles get **Text**, because landlines and numbers like 0800 can't receive texts; international numbers can still be called.
- **R13m.** A **Share** button opens the standard iPhone/Android share sheet, so the user can send the snap with Messages, Mail, WhatsApp, AirDrop, Notes or any other app:
  - The message includes the company name and type, description, phone, email, website, the user's notes, a map link (if the snap has a location) and a link to the photo. Fields that are empty are left out. Apps that use a subject line (e.g. Mail) get "<company> — from SnapIt".
  - The photo link is a signed URL that **works for 7 days**; anyone with the link can view the photo until then. The photo itself isn't attached.
  - Sharing is blocked while the snap has unsaved edits, so what's shared matches what's saved.
  - *Decision:* use the system share sheet (React Native's built-in `Share`) instead of separate Email and Text message buttons. It's familiar, covers every installed app, and needs no new native module or build. Attaching the image file itself would need `expo-sharing` and a new build.
- **R13i.** If the snap has a location, a **Location** card shows the coordinates and a **Show on map** button, which opens Apple Maps on iOS and Google Maps elsewhere. Otherwise it says "No location saved for this photo."
- **R13g.** A status card under the photo shows progress while the photo is being read, the error if reading failed, or "Details haven't been read yet". Once details have been read, the card disappears.
- **R13h.** A round **↻** button in the top-right corner of the photo re-reads the details (it shows a spinner while reading). It replaces company name, type, website, phone, email and description, but keeps the user's notes. It's blocked while there are unsaved edits.
- **R13n.** Lists the user's albums alphabetically with name, description and number of snaps, and pull-to-refresh. **New** (header) or **Create an album** (when empty) opens the album form.
- **R13o.** Tap an album to go back to Snaps filtered to it. **Edit** changes its name and description; **Delete** removes the album after confirmation. Its snaps are kept.

## Navigation & access

- **R14.** The root layout (`src/app/_layout.tsx`) is a stack navigator gated on the Supabase session (`Stack.Protected`):
  - Signed out → only the login screen is reachable.
  - Signed in → Snaps (and Explore) are reachable; the login screen isn't.
- **R15.** Session state comes from `src/lib/auth-context.tsx` (`AuthProvider` / `useSession`). The saved session is restored on launch before any screen is shown, so returning users skip the login screen.
- *Decision:* The starter Home/Explore tab bar was removed when login was added. `explore.tsx` still exists for signed-in users but nothing links to it.

## Supabase setup

- **R16.** Email-existence check uses a database function, `public.email_exists(p_email text) → boolean`
  (`supabase/migrations/20261128210000_email_exists.sql`). **Must be run in the Supabase SQL Editor.**
  - *Decision:* Supabase Auth deliberately has no client API for "does this email exist?" (to prevent account enumeration). The function is `SECURITY DEFINER` and returns only true/false.
  - *Trade-off accepted:* anyone can find out whether an email is registered. Mitigated by keeping Supabase's auth rate limits on.
  - *Alternative considered:* try to log in first, then offer "Create account" on "Invalid login credentials". This needs no database function, but the button can only change after a password is entered. Not chosen.
- **R17.** Every user has a unique ID and a profile row in the database:
  - The ID is the UUID Supabase Auth assigns at sign-up (`auth.users.id`).
  - `public.profiles` (`id`, `email`, `nickname`, `postcode_first`, `created_at`, `updated_at`) has one row per user, with `id` referencing `auth.users(id)` (deleted when the user is deleted). `nickname` is optional; `postcode_first` is optional and stores up to the first four characters of the user's postcode.
  - A database trigger creates the profile automatically on sign-up and keeps `email` in sync if it changes. Existing users are backfilled.
  - Row-level security: users can only read and update their own profile. The account page lets users edit the optional nickname and four-character `postcode_first` value.
  - Other app data (e.g. snaps) should reference `public.profiles(id)`.
  - Migration: `infrastructure/supabase/migrations/20261128212500_profiles.sql`; `postcode_first` is added by `infrastructure/supabase/migrations/20261224190000_snap_usage_and_recommendation.sql`, and `nickname` is added by `infrastructure/supabase/migrations/20261224220000_profile_nickname.sql`. **All must be run in the Supabase SQL Editor.**
  - *Decision:* reuse Supabase's auth ID rather than generating a separate one, so the ID is the same everywhere (sessions, row-level security, foreign keys).
- **R18.** Email delivery:
  - Supabase's built-in email service only sends to members of the Supabase organisation and is heavily rate-limited, so confirmation emails to other addresses (e.g. Hotmail) aren't delivered.
  - *During development:* turn off **Authentication → Sign In / Providers → Email → Confirm email**, or confirm test users manually under **Authentication → Users**.
  - *Before real users:* set up custom SMTP (e.g. Resend, Brevo, Postmark, SendGrid) under **Authentication → Emails → SMTP Settings**.

- **R19.** Snaps are stored in **Supabase Storage**:
  - Private bucket `snaps`; images only (JPEG, PNG, HEIC, WebP), max 10 MB each.
  - Files are stored at `snaps/<user id>/<snap id>.<ext>`. Storage policies only let users upload, view and delete files in their own folder.
  - Table `public.snaps`, with row-level security so users only see and manage their own snaps (see R20 for its fields).
  - Photos are shown with signed URLs that expire after 1 hour; nothing in the bucket is public.
  - If saving the database row fails after an upload, the uploaded file is removed so no orphaned files are left.
  - Every new snap stores `image_md5`, a lowercase 32-character MD5 of the exact bytes uploaded to Storage. The value is written with the initial row and is not editable; existing rows remain null until an optional backfill.
  - After Storage accepts an upload, the client computes that byte hash and looks for a matching `image_md5` among the signed-in user's snaps. The hash is scoped to the user because snap rows and Storage objects are private; identical images belonging to different users remain separate snaps.
  - When a matching row exists, the newly uploaded duplicate Storage object is deleted and the existing row is reused. The upload does not insert another `public.snaps` row; the existing snap ID is passed to album assignment and extraction.
  - When no matching row exists, the uploaded object and its `image_md5` are inserted as a new snap.
  - Each snap may link to one shared company master through `snap_company_links`; this link does not grant other users access to the snap's private Storage object, notes, albums, favourites or location.
  - New uploads use a temporary Storage object for preflight extraction and matching. If the preflight function is unavailable, the image is still persisted and the existing background extraction retry path is used.
  - Migration: `infrastructure/supabase/migrations/20261128213000_snaps_storage.sql` creates the bucket/table; `infrastructure/supabase/migrations/20261128234000_snap_image_md5.sql` adds the hash column; `infrastructure/supabase/migrations/20261128234500_snap_image_md5_lookup.sql` indexes user-scoped hash lookups; `infrastructure/supabase/migrations/20261205090000_company_master.sql` adds shared company metadata and membership; `infrastructure/supabase/migrations/20261205100000_company_match_preflight.sql` adds title/phone/email preflight matching; `infrastructure/supabase/migrations/20261224190000_snap_usage_and_recommendation.sql` adds snap feedback fields and `profiles.postcode_first`. **All must be run in the Supabase SQL Editor.**
  - *Decision:* use Supabase Storage for now instead of the AWS S3 test bucket. It already works with Supabase sign-in and access rules, so no AWS keys, IAM user, CORS rule or Edge Function are needed.
  - *Possible later move to S3:* keep the AWS keys server-side in a Supabase Edge Function that issues short-lived pre-signed upload/download URLs; the app uploads directly to S3 and stores the object key in `snaps`. AWS keys must never be put in `EXPO_PUBLIC_` variables.

- **R20.** Information stored for every snap (`public.snaps`):

  | # | Field | Column | Type | Notes |
  | --- | --- | --- | --- | --- |
  | 1 | Unique ID | `id` | uuid | Generated by the app; also used in the image's file name. |
  | 2 | User ID reference | `user_id` | uuid → `profiles.id` | Snap is deleted if the user is deleted. |
  | 3 | Date uploaded | `uploaded_at` | timestamptz | Set automatically on upload. |
  | 4 | Name of company | `company_name` | text | Empty until filled in. |
  | 4a | Type of company | `company_type` | text | A trade from the list (R23), e.g. Plumber, Builder, Gardener; or a custom type. Empty until filled in. |
  | 5 | Website of company | `company_website` | text | Empty until filled in. |
  | 6 | Phone number of company | `company_phone` | text | Empty until filled in. Stored as text to keep formatting/leading zeros. |
  | 6a | Email of company | `company_email` | text | Read by Claude (kept only if it looks like an email address) and editable. Used by the Email button. |
  | 7 | Description | `description` | text | Empty until filled in. |
  | 8 | Free-form notes | `notes` | text | Written by the user. |
  | 9 | Favourite | `is_favourite` | boolean | Default false. Toggled with the star (R13p). |
  | 9a | I've used them | `personally_used` | boolean | Default false. Edited with a Yes/No toggle. |
  | 9b | Would use again | `would_use_again` | smallint | Optional enum: `0` No, `2` Unsure, `3` Yes. |
  | 9c | Recommendation source | `recommendation_source` | smallint | Optional enum: `0` Recommendation, `1` Personal network, `2` Snapped, `3` Found online, `4` Advert, `5` Other. |
  | 10 | Image MD5 | `image_md5` | text | Lowercase 32-character MD5 of the exact bytes stored in Supabase Storage; immutable after upload and null for legacy snaps. |

  - Also stored: `storage_path` (where the image is in Storage, or null for manual snaps), `image_md5` (the exact uploaded-byte hash) and `updated_at` (set automatically on every edit). `image_md5` is a lookup value, not a globally unique key; duplicate detection is scoped to the signed-in user's rows.
  - Shared company metadata is stored in `public.companies`, with `public.company_identifiers`, `public.snap_company_links` and `public.company_members` controlling matching, links and metadata access. These tables never replace the user-owned image row.
  - Location (R22): `latitude`, `longitude`, `location_source`.
  - Fields 4–7 (including type, 4a) are **read from the image by Claude** after upload (see R21). They start empty and can be corrected by the user.
  - *Decision:* type normally comes from a fixed list of UK trades (R23) so values are consistent and can be filtered; the column stays free text so users can enter a custom type and older snaps keep their values.
  - Users can edit fields 4–8 (and 4a), personally_used, would_use_again and recommendation_source on their own snaps; `id`, `user_id`, `uploaded_at`, `storage_path` and `image_md5` can't be changed from the app.
  - App helper: `updateSnapDetails()` in `src/lib/snaps.ts`.
  - Table permissions are granted explicitly to signed-in users (`table_grants` migration), because not every Supabase project grants them automatically. Signed-out users have no table access.

- **R21.** Reading company details from photos:
  - Edge Function `extract-snap` (`supabase/functions/extract-snap/index.ts`), called by the app after each upload with the snap's ID. For a duplicate image, the existing snap ID is used, so extraction re-reads the existing Storage object and updates that row rather than creating or extracting into a new row.
  - The Edge Function also supports a preflight request with a temporary user-owned Storage path. It extracts metadata, calls `preview_company_match`, and returns details before the client inserts the user's `public.snaps` row.
  - After the row is inserted, the transactional `link_extracted_company` RPC updates the owned snap, normalizes identifiers, creates or matches the shared company master, adds the current user as a company member, and creates the snap-company link. Ambiguous identifier matches are reported without silently merging companies.
  - The function checks the user's sign-in and runs as that user, so row-level security limits it to their own snaps.
  - It creates a 10-minute signed URL for the image and sends it to Claude (Anthropic Messages API) with a prompt and a JSON schema (structured outputs), so the response always has `company_name`, `company_type`, `company_website`, `company_phone`, `company_email` and `description`. Every field is a plain required string; `company_type` accepts natural wording and is normalized to the nearest supported trade. Empty strings and "Unknown" are stored as null; unrelated wording becomes "Other".
  - Claude may return natural business-type wording rather than an exact trade-list value. The Edge Function maps that wording to the nearest supported trade using normalized word stems (for example, “carpet and rug cleaning” becomes “Carpet Cleaner”); unrelated wording becomes “Other”.
  - Model: `claude-haiku-5-5` by default (fast and low-cost), changeable with the `ANTHROPIC_MODEL` secret.
  - Progress is tracked on the snap: `extraction_status` (`pending` → `processing` → `done` / `failed`), `extraction_error` and `extracted_at` (migration `20261128221000_snap_extraction.sql`).
  - Secrets: `ANTHROPIC_API_KEY` (required) is stored only as a Supabase Edge Function secret, never in the app.
  - *Decision:* use Claude via an Edge Function rather than a dedicated business-card OCR service or on-device text recognition, because photos may be signs, vans, flyers etc. (not just business cards) and the description needs understanding, not just text reading.

- **R22.** Photo location:
  - Stored per snap as `latitude`, `longitude` (decimal degrees) and `location_source` (`photo` or `device`). All three are set together or all left empty (migration `20261128222800_snap_location.sql`).
  - Read from the photo's own GPS (EXIF) data at upload (`src/lib/photo-location.ts`), so it's where the photo was **taken**. Handles both iOS and Android EXIF formats; ignores missing or 0,0 positions.
  - Known limits: iOS removes GPS from photos taken with the in-app camera, and on iOS 17+ the user can choose not to share location in the photo picker. Android may also omit it. These snaps have no location.
  - *Decision:* use the photo's EXIF location only for now, as it needs no new native module or rebuild. `location_source = 'device'` is reserved for a possible fallback: the phone's current location at upload (needs `expo-location` and a new build).

- **R23.** Trades list (`src/data/trades.json`):
  - 87 everyday UK trades and business types (e.g. Plumber, Electrician, Builder, Gardener, Café, Estate Agent), each with an `id`, `name`, `category`, `sicCode` and optional search `keywords`. Includes "Other".
  - 12 categories: Building & Trades, Home Services, Outdoor & Garden, Motor & Transport, Food & Drink, Health & Beauty, Professional Services, Tech & Repairs, Shops & Retail, Pets & Animals, Education & Childcare, Other.
  - `sicCode` is the nearest UK SIC 2007 code from the Companies House condensed list, where one clearly applies (80 of 87; checked against the official CSV). A trade can span several codes, so it's a guide, not a legal classification.
  - Claude is asked for the closest business type; the Edge Function normalizes natural wording to the nearest trade, uses "Other" when no supported trade fits, and stores null when the type is unclear.
  - The Edge Function keeps its own copy of the names because it's deployed as one file. After editing `trades.json`, run `npm run sync:trades` (or `node scripts/sync-trades.mjs`) and redeploy the function; `node scripts/sync-trades.mjs --check` reports if they've drifted.
  - *Decision:* a short custom list rather than the official classifications. SIC 2007 (600+ codes) describes industries in formal wording ("Plumbing, heat and air-conditioning installation"), and SOC 2020 (30,000+ job titles) is far too detailed; neither suits a quick picker. Linking each trade to a SIC code keeps a path to official data.

- **R24.** Albums:
  - An album has a **name** (required, 1–100 characters, unique per user ignoring case) and an optional **description** (up to 1,000 characters).
  - Table `public.albums` (`id`, `user_id` → `profiles.id`, `name`, `description`, `created_at`, `updated_at`).
  - A snap can be in **any number of albums**, and an album can hold any number of snaps: join table `public.album_snaps` (`album_id`, `snap_id`, `added_at`), primary key on both IDs.
  - Deleting an album removes its links but keeps the snaps; deleting a snap removes it from all albums.
  - Row-level security: users only see and change their own albums, and can only link their own snaps to their own albums. Signed-in users can update only `name` and `description`.
  - Albums default to **Title A–Z** and support **Title Z–A**, **Date newest first** and **Date oldest first** sorting. Date sorting uses `created_at`.

### Server-side audit logging

- **R25.** User actions are recorded in `public.user_logs` with `id`, `created_at`, `user_id`, numeric `action` and a human-readable `message`. All logs associated with a user are deleted when that account is closed.
- Actions are logged server-side:
  - `0` `USER_LOGIN`: `Login (<user id>)`
  - `1` `USER_LOGOUT`: `Logout (<user id>)`
  - `2` `SNAP_CREATED`: `Snap created (<user id>, <snap id>)`
  - `3` `SNAP_UPDATED`: `Snap updated (<user id>, <snap id>)`
  - `4` `SNAP_DELETED`: `Snap deleted (<user id>, <snap id>)`
  - `5` `ALBUM_CREATED`: `Album created (<user id>, <album id>)`
  - `6` `ALBUM_UPDATED`: `Album updated (<user id>, <album id>)`
  - `7` `ALBUM_DELETED`: `Album deleted (<user id>, <album id>)`
  - `8` `ACCOUNT_CLOSED`: `Account closed (<user id>)`
  - `9` `OTHER`: `Other (<user id>)`, optionally with a length-limited detail.
- Snap and album records are logged by database triggers. Login, logout and other client events use the restricted `public.log_user_action` RPC. Account closure is logged by the protected account-deletion Edge Function before the Auth user is removed.
- The log table is not readable or writable by the client. Account closure deletes every log for the user, including the `ACCOUNT_CLOSED` record, before the Auth user is removed.
- The client endpoint is Supabase's authenticated PostgREST RPC endpoint:
  - `POST /rest/v1/rpc/log_user_action`
  - JSON body: `{ "p_action": 0, "p_detail": null }`
  - The request uses the user's Supabase access token. The `SECURITY DEFINER` function obtains the actor ID from `auth.uid()` and formats the message; the client cannot supply a user ID or log snap/album action codes.
  - Client helper: `src/lib/user-logs.ts` (`logUserAction`). The app calls it after a successful login and before logout.
- Snap and album CRUD events do not use a client endpoint. The database triggers `snaps_user_log` and `albums_user_log` write them inside the database transaction.
- Account closure is logged inside `infrastructure/supabase/functions/delete-account/index.ts`, called through:
  - `POST /functions/v1/delete-account`
  - The request must include the signed-in user's `Authorization: Bearer <access token>` header.
  - The Edge Function writes `ACCOUNT_CLOSED`, deletes all `user_logs` rows for the user, then deletes the Auth user.


- [ ] Run the migrations in Supabase, in order: `email_exists`, `profiles`, `snaps_storage`, `table_grants`, `snap_extraction`, `snap_location`, `snap_company_type`, `albums`, `snap_favourite`, `snap_company_email`, `snap_image_md5`, `snap_image_md5_lookup`, `company_master`, `company_match_preflight`, `account_deletion`, `snap_usage_and_recommendation`, `user_logs`, `manual_snaps`, `profile_nickname`.
- [ ] Backfill existing snaps into the company master after reviewing ambiguous name/phone/email matches.
- [x] Implement the shared company master, normalized matching, company search, metadata sharing, and extraction linking.
- [x] Implement post-upload `image_md5` lookup so duplicate uploads reuse the existing snap row and delete the temporary duplicate object.
- [ ] Make a new development build after adding `expo-crypto` for native image hashing.
- [ ] Decide whether to backfill `image_md5` for snaps uploaded before the hash migration.
- [ ] Redeploy the `extract-snap` Edge Function after each change to its code (latest change: company email).
- [ ] Deploy the `delete-account` Edge Function after running the account deletion migration.
- [ ] Deploy the `extract-snap` Edge Function and set the `ANTHROPIC_API_KEY` secret.
- [x] Install the photo picker (`expo-image-picker`) and make a new development build (EAS cloud build, because the local Xcode 26.3 is older than the 26.4 that SDK 58 needs).
- [ ] Decide on email confirmation for production and configure custom SMTP.
- [ ] Add a "Resend confirmation email" option when login fails with "Email not confirmed".
- [ ] Decide whether signed-in users get a tab bar (e.g. Snaps + Explore).
- [ ] Set up ESLint (`npx expo lint` once on a machine with network access).
- [ ] Decide whether to move snap storage to AWS S3 later.
- [x] Install `expo-maps`.
- [ ] Install the Geist font package: `npx expo install @expo-google-fonts/geist`.
- [ ] Make a new development build so the map view works (also applies the new splash screen colour and rotation).
- [ ] For Android: create a Google Maps API key and add it at `android.config.googleMaps.apiKey` in `app.json`.
- [ ] Decide whether to add the phone's location as a fallback for photos without GPS (`expo-location`, new build).
