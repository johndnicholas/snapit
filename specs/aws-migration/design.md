# AWS Target Design

## 1. Target architecture

```text
Expo app
  │ Cognito JWT
  ▼
API Gateway HTTP API
  │ JWT authorizer
  ▼
Lambda compatibility API ── Aurora Data API ── Aurora PostgreSQL
  │                         └─ "snapit-dev" schema
  │
  ├─ S3 presigned upload/download URLs
  ├─ SQS snap-ingestion queue ── ingestion Lambda ── Anthropic API
  ├─ delete-account Lambda ── Cognito Admin API + S3 cleanup
  └─ CloudWatch logs, metrics, alarms

Cognito User Pool: snapit-dev
S3 bucket: snapit-user-snaps-dev
Secrets Manager: database and Anthropic credentials
```

## 1.1 Development naming convention

All explicitly named resources in this initial environment end in `-dev`. The VPC and Cognito pool are both named `snapit-dev`; component names use `snapit-{component}-dev`. The S3 bucket is `snapit-user-snaps-dev`.

## 2. AWS services

| AWS service | Responsibility |
| --- | --- | --- |
| Authentication | Amazon Cognito User Pool | Email/password accounts, confirmation, reset, JWTs |
| API | API Gateway HTTP API | Public HTTPS API with Cognito JWT authorization |
| Compute | AWS Lambda | API handlers, upload finalization, account deletion, extraction orchestration |
| Database | Aurora PostgreSQL Serverless v2 | Relational application data, matching, search, transactions |
| Database API | Aurora Data API | HTTPS SQL access using Secrets Manager credentials; no Lambda database connections |
| Images | Amazon S3 | Private per-user image objects and presigned URLs |
| Async work | Amazon SQS + DLQ | Durable snap ingestion and extraction retries |
| Secrets | AWS Secrets Manager | Anthropic API key, DB application credentials, encryption configuration |
| Encryption | AWS KMS | S3, Secrets Manager, and database encryption keys |
| Observability | CloudWatch | Logs, metrics, alarms, dashboards |
| Deployment | AWS CDK/SAM + GitHub OIDC | Reproducible infrastructure and deployments |

## 2.1 Aurora Data API execution model

Aurora remains in private VPC subnets, but API and worker Lambdas use the HTTPS Data API rather than database sockets. Lambda functions therefore do not need VPC attachment, RDS Proxy, NAT for database access, or connection pooling. Each function receives the Aurora cluster ARN and database secret ARN through environment configuration and uses IAM-authorized `rds-data` actions.

Data API transactions should be used for snap/company linking. The database secret remains in Secrets Manager. Check Data API regional and engine-version availability before deploying the selected Aurora version.


Keep the existing logical separation:

- `users`: internal application user mapped to Cognito `sub`.
- `snaps`: user-owned image metadata, private notes, favourites, location, and S3 key.
- `companies`: shared company master records.
- `company_identifiers`: normalized name, phone, and email keys.
- `snap_company_links`: link from a private snap to a shared company.
- `company_members`: metadata access only.
- `albums` and `album_snaps`: user-private organization.
- `upload_sessions` / `ingestion_jobs`: temporary server-side workflow state.

Company membership must never grant access to source image objects. Image access requires the snap owner or a future explicit snap grant.

## 4. Authentication replacement

Cognito replaces Supabase Auth.

- Cognito `sub` is the external identity.
- `users.cognito_sub` is unique.
- The API maps the verified JWT subject to an internal user ID.
- API Gateway validates the JWT before Lambda execution.
- Lambda handlers must still enforce resource ownership in SQL and application code.
- Password reset redirects to the existing app route.
- Password hashes are not assumed portable from Supabase. The migration defaults to forced password reset or Cognito migration-trigger migration; see `decisions.md`.

## 5. Storage design

S3 key format:

```text
users/{internalUserId}/snaps/{snapId}.{extension}
```

Required controls:

- Block all public access.
- SSE-KMS encryption.
- Bucket versioning.
- Lifecycle rules for incomplete multipart uploads and old object versions.
- Bucket policy denies non-TLS requests.
- API issues short-lived presigned URLs only after ownership checks.
- Clients never receive AWS credentials.

## 6. Snap ingestion flow

1. Client calls `POST /v1/snaps/uploads` with MIME type and size.
2. API validates the Cognito user, MIME type, size, and generates `snapId` and S3 key.
3. API creates an `upload_sessions` row and returns a presigned S3 PUT URL.
4. Client uploads directly to S3.
5. Client calls `POST /v1/snaps/uploads/{uploadId}/complete`.
6. API verifies the session and performs an S3 `HeadObject` check.
7. API sends an ingestion message to SQS and returns `202` with job status.
8. Ingestion Lambda streams the object, computes authoritative MD5, and checks same-user duplicate hashes.
9. If an exact same-user image exists, the temporary object is deleted and the existing snap ID is reused.
10. Otherwise, the worker creates a private ingestion record, obtains a short-lived internal object URL, extracts company metadata, performs title + phone/email matching, creates the user snap row, and links it to the shared company.
11. The worker marks the job complete or failed and emits a status event/log.

The compatibility API may support a short synchronous wait for fast jobs, but the durable contract is asynchronous polling.

## 7. Extraction worker

The ingestion worker replaces the `extract-snap` Supabase Edge Function.

- Reads the Anthropic key from Secrets Manager.
- Reads the S3 object through the AWS SDK, without making it public.
- Sends only the required image data to Anthropic.
- Validates and normalizes Claude output.
- Matches supported trade wording using the existing deterministic trade matcher.
- Runs company matching and snap persistence in one Aurora transaction.
- Retries transient Anthropic, S3, and database failures through SQS.
- Sends permanently failed jobs to the DLQ.

## 8. Account deletion

The delete-account Lambda:

1. Validates the Cognito JWT.
2. Enumerates and deletes the user's S3 prefix.
3. Deletes user-owned database rows in a transaction.
4. Removes memberships and private links.
5. Nulls ownership of shared company records rather than deleting shared records.
6. Calls `AdminDeleteUser` in Cognito.
7. Returns success only after all required steps complete.

Because S3 deletion, Aurora transactions, and Cognito deletion cannot share one transaction, the workflow records an idempotent deletion job and supports safe retry. Deletion failures must be observable and must not expose service credentials.

## 9. Database compatibility

Standard PostgreSQL functions, triggers, constraints, indexes, and PL/pgSQL can be migrated. Supabase-specific code must be replaced:

| Supabase behavior | AWS replacement |
| --- | --- |
| `auth.uid()` | Transaction-local `app.user_id` set by Lambda |
| `auth.users` | Cognito plus `users` table |
| `storage.objects` | S3 SDK and IAM |
| Storage policies | API ownership checks and S3 presigned URL policy |
| Edge Functions | Lambda |
| Supabase RPC calls | API Lambda calls to Aurora functions or SQL repositories |

The application DB role must not own the tables if PostgreSQL RLS is used. RLS policies should read `current_setting('app.user_id', true)`. Lambda must set this value with `SET LOCAL` inside every transaction.

## 10. Search

Use Aurora PostgreSQL for the initial company directory search. Add normalized columns and indexes for name, phone, email, and type. Use `pg_trgm` or PostgreSQL full-text search only after confirming the extension is approved in the selected Aurora version.

OpenSearch is not required for the first migration. It can be added later if result volume or ranking requirements exceed PostgreSQL capabilities.
