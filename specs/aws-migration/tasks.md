# Spec-Driven Implementation Tasks

Task IDs map to `AWS-REQ-*` in `requirements-derived.md` and the decisions in `decisions.md`.

## Phase 0 — Approvals and inventory

- [ ] `AWS-TASK-001` Approve region, account layout, Aurora engine/version, schema naming, Cognito password migration, company search visibility, retention, and Anthropic DPA.
  - Depends on: none
  - Done when: `decisions.md` has no unresolved production-blocking decisions.
- [ ] `AWS-TASK-002` Inventory the Supabase schema, functions, storage objects, users, shared companies, album links, and existing migration status.
  - Depends on: `AWS-TASK-001`
  - Done when: a repeatable encrypted export and row/object inventory exists.
- [ ] `AWS-TASK-003` Define a versioned internal API package and client environment switch.
  - Depends on: `AWS-TASK-001`
  - Done when: the mobile client can target Supabase or AWS without changing business UI code.

## Phase 1 — CloudFormation foundation

- [ ] `AWS-TASK-010` Deploy `infrastructure/aws/cloudformation/01-foundation.yaml`.
  - Creates VPC/private subnets, routing, KMS keys, logging, IAM boundaries, and Secrets Manager placeholders.
  - Depends on: `AWS-TASK-001`.
- [ ] `AWS-TASK-011` Apply IAM review and least-privilege policy checks.
  - Depends on: `AWS-TASK-010`.
- [ ] `AWS-TASK-012` Configure CloudWatch log retention, alarms, and audit trails.
  - Depends on: `AWS-TASK-010`.

## Phase 2 — Cognito

- [ ] `AWS-TASK-020` Deploy `infrastructure/aws/cloudformation/02-auth.yaml` with the `snapit-dev` user pool and app client.
  - Depends on: `AWS-TASK-010`.
- [ ] `AWS-TASK-021` Implement Cognito sign-up, confirmation, sign-in, refresh, forgot-password, and sign-out adapter.
  - Depends on: `AWS-TASK-020`, `AWS-TASK-003`.
- [ ] `AWS-TASK-022` Implement the Supabase-to-Cognito user migration plan.
  - Default: force password reset for migrated users.
  - Depends on: `AWS-TASK-002`, `AWS-TASK-020`.

## Phase 3 — S3

- [ ] `AWS-TASK-030` Deploy `infrastructure/aws/cloudformation/03-storage.yaml` with bucket `snapit-user-snaps-dev`.
  - Depends on: `AWS-TASK-010`.
- [ ] `AWS-TASK-031` Implement upload-session and signed-download Lambdas.
  - Enforce MIME, size, owner prefix, expiry, and object-key validation.
  - Depends on: `AWS-TASK-030`, `AWS-TASK-020`.
- [ ] `AWS-TASK-032` Copy existing Supabase objects and verify MD5 values.
  - Depends on: `AWS-TASK-002`, `AWS-TASK-030`.

## Phase 4 — Aurora

- [ ] `AWS-TASK-040` Deploy `infrastructure/aws/cloudformation/04-database.yaml`.
  - Creates Aurora PostgreSQL, subnet group, Data API endpoint, and encrypted database credentials.
  - Lambda functions use the Data API and do not attach to the database VPC.
  - Depends on: `AWS-TASK-010`.
- [ ] `AWS-TASK-041` Convert Supabase migrations into Aurora migrations.
  - Replace `auth.uid()` with the transaction-local application user context.
  - Remove Supabase Storage schemas and policies.
  - Quote `"snapit-dev"` or use approved `snapit_dev`.
  - Depends on: `AWS-TASK-040`, `AWS-TASK-001`.
- [ ] `AWS-TASK-042` Add Cognito-to-application-user mapping tables and ownership policies.
  - Depends on: `AWS-TASK-020`, `AWS-TASK-041`.
- [ ] `AWS-TASK-043` Import profiles, snaps, albums, companies, links, and identifiers.
  - Depends on: `AWS-TASK-032`, `AWS-TASK-041`, `AWS-TASK-042`.

## Phase 5 — Lambda/API/workers

- [ ] `AWS-TASK-050` Deploy `infrastructure/aws/cloudformation/05-serverless.yaml`.
  - Creates API Gateway HTTP API, Cognito JWT authorizer, Lambda roles, SQS ingestion queue, DLQ, and extraction worker resources.
  - Depends on: `AWS-TASK-010`, `AWS-TASK-020`, `AWS-TASK-030`, `AWS-TASK-040`.
- [ ] `AWS-TASK-051` Implement the compatibility API contracts in `api-contracts.md`.
  - Depends on: `AWS-TASK-050`, `AWS-TASK-041`.
- [ ] `AWS-TASK-052` Implement the snap ingestion worker.
  - Streams S3 bytes, computes MD5, performs same-user deduplication, runs company preflight, persists the snap, and links the company in a transaction.
  - Depends on: `AWS-TASK-031`, `AWS-TASK-041`, `AWS-TASK-050`.
- [ ] `AWS-TASK-053` Implement Claude extraction in the worker using Secrets Manager.
  - Depends on: `AWS-TASK-052`.
- [ ] `AWS-TASK-054` Implement account deletion Lambda.
  - Deletes user S3 objects, private rows, memberships, and Cognito account while preserving shared companies.
  - Depends on: `AWS-TASK-031`, `AWS-TASK-041`, `AWS-TASK-050`.
- [ ] `AWS-TASK-055` Implement company search, matching, sharing, album, favourite, location, and snap-detail APIs.
  - Depends on: `AWS-TASK-051`, `AWS-TASK-052`.

## Phase 6 — Client cutover

- [ ] `AWS-TASK-060` Implement the mobile API adapter behind an environment flag.
  - Depends on: `AWS-TASK-051`, `AWS-TASK-055`.
- [ ] `AWS-TASK-061` Test the existing UI against AWS without changing user-visible flows.
  - Depends on: `AWS-TASK-060`.
- [ ] `AWS-TASK-062` Add Cognito deep-link and password-reset configuration.
  - Depends on: `AWS-TASK-021`, `AWS-TASK-060`.

## Phase 7 — Verification and cutover

- [ ] `AWS-TASK-070` Run all tests in `validation.md` against staging.
  - Depends on: all Phase 1–6 tasks.
- [ ] `AWS-TASK-071` Run migration rehearsal and produce discrepancy report.
  - Depends on: `AWS-TASK-043`, `AWS-TASK-070`.
- [ ] `AWS-TASK-072` Execute production cutover with rollback readiness.
  - Depends on: `AWS-TASK-071`, owner approval.
- [ ] `AWS-TASK-073` Keep Supabase read-only through the rollback window, then retire credentials and resources.
  - Depends on: `AWS-TASK-072`.
