# Validation, Rollout, and Rollback

## 1. Infrastructure validation

For every CloudFormation/SAM stack:

- `aws cloudformation validate-template` succeeds.
- Change set is reviewed before execution.
- Stack outputs are captured and passed to dependent stacks.
- IAM access is least privilege and reviewed with IAM Access Analyzer.
- No secret value is present in templates, logs, CloudFormation outputs, or Git.
- S3 public access checks pass.
- Aurora is encrypted and not publicly reachable.
- CloudWatch alarms exist for Lambda errors, SQS age, DLQ messages, API 5xx, database connections, and storage failures.

## 2. Authentication tests

- Sign-up, confirmation, sign-in, refresh, sign-out, and password reset work.
- A Cognito JWT with a different subject cannot access another user's resources.
- Expired, malformed, and missing tokens return 401.
- Account deletion removes the Cognito user and cannot target another subject.

## 3. Storage tests

- A user can upload only through a presigned URL generated for their own key.
- A presigned URL expires.
- Direct public S3 access fails.
- Unsupported MIME types and files larger than 10 MiB are rejected.
- Signed download URLs require an ownership check.
- Same-user identical MD5 upload reuses the existing snap and deletes the temporary object.
- Cross-user identical MD5 uploads remain separate user-owned objects.
- Failed ingestion cleans up temporary objects or records a retryable cleanup job.

## 4. Database tests

- Migrations run in a clean Aurora database.
- Re-running migrations is safe where stated.
- All user-owned queries are tested with two users.
- Company membership cannot expose source snaps or private metadata.
- Name + phone and name + email matching is deterministic.
- Ambiguous matches do not silently merge companies.
- Album operations remain user-private.
- Account deletion preserves shared companies and removes user-owned records.
- Transaction rollback leaves no half-created snap/company link.

## 5. Worker/API tests

- Upload completion is idempotent.
- SQS retries transient failures.
- The DLQ receives permanently failed jobs.
- Claude timeouts and 5xx responses are retryable.
- Claude secrets are never returned to the client.
- Extraction updates the same snap and preserves user notes.
- Duplicate ingestion does not create duplicate company identifiers.
- API pagination and limit caps are enforced.

## 6. Migration validation

Before production cutover:

1. Export Supabase schema and data to an encrypted, access-controlled staging location.
2. Import users into the Cognito migration plan without copying plaintext passwords.
3. Import profiles, snaps, albums, company masters, links, and identifiers.
4. Copy each private image to its user-scoped S3 key.
5. Compare row counts by table and object counts by user.
6. Compare MD5 values for every copied image.
7. Run deterministic company backfill and produce an ambiguity report.
8. Run representative login, upload, extraction, search, album, sharing, and deletion tests.
9. Obtain a product/data-owner sign-off before cutover.

## 7. Cutover

- Freeze schema-changing Supabase deployments.
- Enable a maintenance/read-only mode or controlled write freeze.
- Run final incremental data export and object sync.
- Verify counts, checksums, and failed-job queues.
- Switch the mobile app's API configuration to the AWS API.
- Monitor for at least one normal traffic cycle.
- Keep Supabase read-only and recoverable until the agreed rollback window expires.

## 8. Rollback

Rollback is safe only before AWS accepts writes that cannot be replayed into Supabase.

- Repoint the client to the Supabase endpoint.
- Preserve AWS writes in an append-only export for reconciliation.
- Do not delete AWS data during the rollback window.
- Reconcile account, snap, company, and album deltas before another cutover.
- Record the reason and owner for every rollback.
