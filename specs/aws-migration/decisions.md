# Architecture Decisions and Open Questions

## ADR-001 — Cognito replaces Supabase Auth

**Decision:** Use one Cognito User Pool named `snapit-dev` with an application client.

**Reason:** It satisfies the migration requirement and provides managed email/password authentication, confirmation, reset, and JWTs.

**Migration impact:** Supabase password hashes must not be assumed portable. Use a forced reset migration unless a tested Cognito migration trigger can validate the existing hash format.

## ADR-002 — Aurora PostgreSQL with Data API replaces Supabase PostgreSQL

**Decision:** Use Aurora PostgreSQL Serverless v2 with the Aurora Data API and Secrets Manager credentials. Do not use RDS Proxy for this profile.

**Reason:** Data API gives Lambda an HTTPS SQL interface without persistent database connections or VPC attachment, while Aurora retains relational joins, transactions, PL/pgSQL functions, matching identifiers, ownership rules, and migrations.

**Schema name:** `snapit-dev` is valid only as a quoted PostgreSQL identifier. Prefer `snapit_dev`; if the requested name is mandatory, every migration must use `"snapit-dev"`.

## ADR-003 — S3 remains private and user-scoped

**Decision:** Store each user image in `snapit-user-snaps-dev` under a user-scoped key.

**Reason:** The product requires each user to retain their own image, even if the image represents a shared company or has the same MD5 as another user's upload.

## ADR-004 — Authoritative MD5 is calculated server-side

**Decision:** The ingestion worker streams the uploaded S3 object and calculates MD5 before creating the visible user snap row.

**Reason:** S3 ETags are not reliable MD5 values for multipart uploads, and the client must not be trusted as the only source of integrity data.

## ADR-005 — SQS plus Lambda for extraction

**Decision:** Use SQS with a dead-letter queue and an ingestion/extraction Lambda.

**Reason:** Claude calls and image processing are asynchronous and retryable. This avoids API Gateway timeout limits and provides durable failure handling.

## ADR-006 — Shared companies do not imply image access

**Decision:** Company master records may be shared/searchable, while source images remain user-private.

**Reason:** The product explicitly requires images to remain stored for each user and prevents notes, albums, favourites, and locations leaking through company membership.

## ADR-007 — CloudFormation delivery format

**Decision:** Use AWS SAM templates, which are CloudFormation templates with Lambda/API conveniences, plus plain CloudFormation resources for networking, Cognito, S3, Aurora, and secrets.

**Reason:** The project needs repeatable Lambda packaging and API declarations without inventing a second deployment format.

## Open decisions requiring approval

1. AWS region and data residency boundary.
2. Exact Aurora PostgreSQL engine version and Serverless v2 min/max ACUs.
3. Whether to use `snapit-dev` with quoted SQL or approve `snapit_dev`.
4. Cognito password migration versus mandatory password reset.
5. Whether the company directory is globally searchable by all authenticated users or only company members.
6. Whether users can share images in a later phase, separate from company metadata.
7. AWS account/environment layout: one account with dev/staging/prod stacks or separate accounts.
8. Retention period for deleted S3 object versions, ingestion jobs, and CloudWatch logs.
9. GDPR data-processing agreements and approved Anthropic data-processing region.
10. Aurora Data API regional/engine-version availability and API limits for the selected development region.
