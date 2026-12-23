# SnapIt AWS Migration SDD

This directory defines the migration of SnapIt's server-side functionality from Supabase to AWS.

## Source requirements

The source requirements are in `requirements.md`. They define:

1. Cognito authentication with a user pool named `snapit-dev` and an app client.
2. S3 image storage in `snapit-user-snaps-dev`.
3. Aurora PostgreSQL with one database and a `snapit-dev` schema.
4. Lambda-based snap persistence.
5. Lambda-based account deletion.
6. Secrets Manager storage for database and Claude credentials.

The AWS resources are currently scoped to the development profile. All explicitly named resources must end in `-dev`.

Naming examples:

- VPC: `snapit-dev`.
- Cognito user pool: `snapit-dev`.
- S3 bucket: `snapit-user-snaps-dev`.
- Aurora cluster: `snapit-database-dev`.
- API: `snapit-api-dev`.
- Lambda functions: `snapit-{function}-dev`.

The templates use `ProjectName=snapit` and `EnvironmentName=dev` parameters to enforce this convention.

The hyphenated PostgreSQL schema name must be quoted everywhere:

```sql
CREATE SCHEMA "snapit-dev";
```

The design records `snapit_dev` as the recommended operational name, but the templates expose the schema name as a parameter so the exact requested name can be used.

## Generated files

- `requirements-derived.md` — Testable AWS requirements derived from the source file.
- `design.md` — AWS target architecture, data flows, and security model.
- `api-contracts.md` — Compatibility API between the mobile app and AWS.
- `decisions.md` — Architecture decisions and unresolved approvals.
- `validation.md` — Acceptance tests, migration checks, rollout gates, and rollback.
- `tasks.md` — Ordered spec-driven implementation tasks.
- `infrastructure/aws/cloudformation/01-foundation.yaml` — Network, encryption, logging, and secrets foundation.
- `infrastructure/aws/cloudformation/02-auth.yaml` — Cognito user pool and app client.
- `infrastructure/aws/cloudformation/03-storage.yaml` — Private S3 snap bucket.
- `infrastructure/aws/cloudformation/04-database.yaml` — Aurora PostgreSQL cluster with Data API enabled.
- `infrastructure/aws/cloudformation/05-serverless.yaml` — API Gateway, Lambda, SQS, DLQ, and extraction worker resources.

The templates create AWS resources. Database schema objects and Lambda source packages are applied by the migration tasks defined in `tasks.md`.

## Deployment order

1. Foundation
2. Authentication
3. Storage
4. Aurora database
5. Database schema migrations and seed/configuration
6. Serverless API and extraction workers
7. Data migration
8. Client endpoint cutover
9. Production validation and Supabase retirement
