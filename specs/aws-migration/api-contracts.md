# AWS Compatibility API Contracts

All routes are under `/v1` and require a Cognito JWT unless marked public. API Gateway supplies the authenticated subject to Lambda. Response shapes should be kept close to the current Supabase client helpers so the mobile migration is incremental.

## Authentication

Authentication is handled directly by Cognito SDK/API flows. The app uses the Cognito user pool client configured by CloudFormation:

- Sign up
- Confirm sign up
- Sign in
- Refresh session
- Forgot password
- Confirm forgot password
- Delete account through the protected application API

The API never accepts a user ID from the client for ownership decisions.

## Snap upload

### `POST /v1/snaps/uploads`

Request:

```json
{
  "mimeType": "image/jpeg",
  "sizeBytes": 1234567,
  "extension": "jpg"
}
```

Response `201`:

```json
{
  "uploadId": "uuid",
  "snapId": "uuid",
  "objectKey": "users/user-id/snaps/snap-id.jpg",
  "uploadUrl": "https://signed-s3-url",
  "expiresAt": "2026-12-23T12:00:00Z"
}
```

Rules:

- Accept only JPEG, PNG, HEIC, and WebP.
- Enforce the 10 MiB maximum.
- Generate the object key server-side.
- Do not create the visible snap row yet.

### `POST /v1/snaps/uploads/{uploadId}/complete`

Response `202`:

```json
{
  "jobId": "uuid",
  "snapId": "uuid",
  "status": "processing"
}
```

The endpoint is idempotent. Repeating it returns the existing job for the upload session.

### `GET /v1/snaps/ingestion/{jobId}`

Response:

```json
{
  "jobId": "uuid",
  "snapId": "uuid",
  "status": "pending|processing|done|failed",
  "existingSnapId": "uuid|null",
  "companyId": "uuid|null",
  "error": "string|null"
}
```

## Snap reads

### `GET /v1/snaps`

Returns only the current user's snaps, with signed image URLs. Supports pagination, album filtering, favourites, and optional company search.

### `GET /v1/snaps/{snapId}`

Returns one private snap only if the current user owns it or an approved future snap grant permits it.

### `PATCH /v1/snaps/{snapId}`

Updates editable user-owned fields such as notes and user corrections. Immutable fields include user ID, Storage key, MD5, and upload time.

### `DELETE /v1/snaps/{snapId}`

Deletes the user's snap and its S3 object. The operation is idempotent.

### `POST /v1/snaps/{snapId}/extract`

Queues re-extraction for an owned snap and returns a job ID.

## Companies

### `GET /v1/companies?q={query}&limit={limit}`

Returns shared, non-image company metadata. The initial policy follows the current global directory behavior. The endpoint must not return source image keys, private notes, favourites, album data, or user locations.

### `GET /v1/companies/{companyId}`

Returns the shared company master record and safe summary fields.

### `GET /v1/companies/{companyId}/members`

Returns membership information allowed by the current user role.

### `POST /v1/companies/{companyId}/members`

Request:

```json
{
  "email": "person@example.com",
  "role": "viewer|editor"
}
```

The endpoint must authorize the current owner/editor and must not use a public user lookup endpoint.

## Albums

### `GET /v1/albums`

Returns only the current user's albums.

### `POST /v1/albums`

Creates an album owned by the current user.

### `PATCH /v1/albums/{albumId}`

Updates the current user's album name and description.

### `DELETE /v1/albums/{albumId}`

Deletes the album and private membership links but does not delete snaps.

## Account deletion

### `POST /v1/account/delete`

Request body is empty. The endpoint returns `202` with a deletion job ID if deletion is asynchronous, or `200` only after completion if the selected workflow is synchronous.

Response:

```json
{
  "status": "accepted|deleted",
  "jobId": "uuid|null"
}
```

The route is authenticated, idempotent, and never accepts a target user ID.
