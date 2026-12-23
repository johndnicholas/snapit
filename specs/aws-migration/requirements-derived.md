# Derived AWS Migration Requirements

This file turns the six source requirements in `requirements.md` into testable requirements. The source file remains the authoritative input; unresolved assumptions are in `decisions.md`.

## AWS-REQ-001 — Cognito authentication

The migration shall create an Amazon Cognito User Pool named `snapit-dev` and an application client suitable for the Expo mobile application.

Acceptance criteria:

- Email/password sign-up and sign-in work.
- Email confirmation and password reset work.
- Refresh tokens are supported.
- API Gateway validates Cognito JWTs.
- Cognito `sub` maps to one internal application user.
- No Cognito secret or AWS credential is bundled in the app.

## AWS-REQ-002 — Private S3 image storage

The migration shall create the S3 bucket `snapit-user-snaps-dev` for private user-owned images.

Acceptance criteria:

- Public access is blocked at account, bucket, and policy levels.
- Objects use a user-scoped key.
- Images use server-issued presigned URLs.
- Uploads enforce JPEG, PNG, HEIC, WebP, and 10 MiB limits.
- Each user keeps a separate object even when another user uploads the same image.
- S3 encryption, versioning, lifecycle, and TLS-only access are configured.

## AWS-REQ-003 — Aurora PostgreSQL database

The migration shall create one encrypted Aurora PostgreSQL database and an application schema named `snapit-dev` or the approved operational equivalent `snapit_dev`.

Acceptance criteria:

- Database access is private through the Aurora Data API and uses Secrets Manager credentials.
- Credentials are not stored in source code or mobile configuration.
- Existing relational tables, constraints, indexes, matching functions, and transactional behavior are migrated.
- Supabase-specific `auth`, `storage`, and policy dependencies are replaced.
- Every request has a verified application user context.

## AWS-REQ-004 — Lambda snap persistence

Snap persistence shall be performed by Lambda functions behind API Gateway and asynchronous ingestion workers.

Acceptance criteria:

- The API creates upload sessions and presigned S3 URLs.
- A completion request is idempotent.
- The worker calculates authoritative MD5 from the uploaded object.
- Same-user identical images reuse the existing snap.
- A new user-owned snap is created only after required validation and company matching.
- Company metadata is extracted and linked transactionally.
- Failed jobs retry and eventually reach a DLQ.

## AWS-REQ-005 — Lambda account deletion

Account deletion shall be performed by an authenticated Lambda workflow.

Acceptance criteria:

- The target identity comes only from the verified JWT.
- User-owned S3 objects are removed.
- User-owned rows, albums, links, and memberships are removed.
- Shared company records are preserved; ownership is cleared or transferred.
- Cognito account deletion is performed after required cleanup checks.
- The operation is idempotent and observable.

## AWS-REQ-006 — Secrets Manager

All server-side credentials shall be stored in AWS Secrets Manager.

Required secrets:

- Aurora application/database credentials.
- Anthropic API key.
- Any future third-party API credentials.

Acceptance criteria:

- Lambda retrieves secrets through IAM permissions.
- Secrets are encrypted with KMS.
- Secrets are never returned by API responses or written to logs.
- Secret rotation and replacement are documented.

## AWS-REQ-007 — Development naming convention

All explicitly named AWS resources in this profile shall end with `-dev`.

Required names include:

- VPC: `snapit-dev`.
- Cognito user pool: `snapit-dev`.
- S3 bucket: `snapit-user-snaps-dev`.
- Aurora cluster: `snapit-database-dev`.
- API: `snapit-api-dev`.
- Lambda functions and queues: `snapit-{component}-dev`.

The profile is development-only. Production resources must use separate parameters, accounts, and state.


- Use CloudFormation/SAM for every AWS resource group.
- Use least-privilege IAM roles.
- Keep production data in an approved EU region.
- Emit structured CloudWatch logs without image contents, tokens, passwords, or API keys.
- Provide migration validation, rollback, and Supabase retirement gates.
- Preserve the current user's privacy boundary: shared company metadata must not expose private images, notes, albums, favourites, or locations.
