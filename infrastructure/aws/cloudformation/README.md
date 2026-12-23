# CloudFormation/SAM templates

These templates are deployment specifications, not a completed production stack. Review parameters, IAM policies, network costs, retention, and account boundaries before execution.

## Deployment order

```bash
aws cloudformation deploy \
  --template-file 01-foundation.yaml \
  --stack-name snapit-foundation-dev \
  --capabilities CAPABILITY_NAMED_IAM

aws cloudformation deploy \
  --template-file 02-auth.yaml \
  --stack-name snapit-auth-dev

aws cloudformation deploy \
  --template-file 03-storage.yaml \
  --stack-name snapit-storage-dev

aws cloudformation deploy \
  --template-file 04-database.yaml \
  --stack-name snapit-database-dev \
  --capabilities CAPABILITY_NAMED_IAM

sam build --template-file 05-serverless.yaml
sam deploy \
  --template-file .aws-sam/build/template.yaml \
  --stack-name snapit-serverless-dev \
  --capabilities CAPABILITY_IAM \
  --resolve-s3
```

Use environment-specific parameter files for staging and production. Do not copy the development bucket name or Cognito pool name into production.

## Required post-stack work

- Replace the generated Anthropic secret placeholder with the real API key.
- Store stack outputs in the deployment parameter store used by the serverless template.
- Run Aurora schema migrations, including the quoted `"snapit-dev"` schema if that exact name is approved.
- Verify the Aurora Data API HTTP endpoint is enabled and the Lambda roles can use `rds-data` with the database secret.
- Build and upload Lambda artifacts from the paths referenced by `05-serverless.yaml`.
- Review and tighten wildcard CORS origins before production.
- Test deletion protection, backups, KMS access, and rollback behavior.
