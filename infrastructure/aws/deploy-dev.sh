#!/usr/bin/env bash
# Deploy SnapIt's AWS development CloudFormation/SAM stacks in dependency order.
# Usage: AWS_REGION=eu-west-2 AWS_ARTIFACT_BUCKET=snapit-artifacts-dev ./infrastructure/aws/deploy-dev.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_DIR="$SCRIPT_DIR/cloudformation"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
PROJECT_NAME="snapit"
ENVIRONMENT_NAME="dev"
STACK_SUFFIX="${PROJECT_NAME}-${ENVIRONMENT_NAME}"
AWS_REGION="${AWS_REGION:-eu-west-2}"
AWS_PROFILE="${AWS_PROFILE:-}"
AWS_ARTIFACT_BUCKET="${AWS_ARTIFACT_BUCKET:-}"

if ! command -v aws >/dev/null 2>&1; then
  echo "AWS CLI is required. Install it before running this script." >&2
  exit 1
fi

if [ -z "$AWS_ARTIFACT_BUCKET" ]; then
  echo "AWS_ARTIFACT_BUCKET is required for packaging the Lambda/SAM template." >&2
  echo "Example: AWS_ARTIFACT_BUCKET=snapit-artifacts-dev $0" >&2
  exit 1
fi

if [[ "$AWS_ARTIFACT_BUCKET" != *-dev ]]; then
  echo "AWS_ARTIFACT_BUCKET must end with -dev for this development deployment." >&2
  exit 1
fi

AWS_ARGS=(--region "$AWS_REGION")
if [ -n "$AWS_PROFILE" ]; then
  AWS_ARGS+=(--profile "$AWS_PROFILE")
fi

aws "${AWS_ARGS[@]}" sts get-caller-identity >/dev/null

echo "Deploying SnapIt AWS development resources in order"
echo "  Region: $AWS_REGION"
echo "  Project: $PROJECT_NAME"
echo "  Environment: $ENVIRONMENT_NAME"

deploy_stack() {
  local stack_name="$1"
  local template_file="$2"
  local capabilities="${3:-}"
  local command=(aws "${AWS_ARGS[@]}" cloudformation deploy
    --stack-name "$stack_name"
    --template-file "$template_file"
    --parameter-overrides
      "ProjectName=$PROJECT_NAME"
      "EnvironmentName=$ENVIRONMENT_NAME"
    --no-fail-on-empty-changeset)

  if [ -n "$capabilities" ]; then
    command+=(--capabilities "$capabilities")
  fi

  echo "==> Deploying $stack_name"
  "${command[@]}"
}

deploy_stack \
  "${PROJECT_NAME}-foundation-${ENVIRONMENT_NAME}" \
  "$TEMPLATE_DIR/01-foundation.yaml" \
  CAPABILITY_NAMED_IAM

deploy_stack \
  "${PROJECT_NAME}-auth-${ENVIRONMENT_NAME}" \
  "$TEMPLATE_DIR/02-auth.yaml"

deploy_stack \
  "${PROJECT_NAME}-storage-${ENVIRONMENT_NAME}" \
  "$TEMPLATE_DIR/03-storage.yaml"
deploy_stack \
  "${PROJECT_NAME}-database-${ENVIRONMENT_NAME}" \
  "$TEMPLATE_DIR/04-database.yaml" \
  CAPABILITY_NAMED_IAM

LAMBDA_DIR="$SCRIPT_DIR/lambdas"
if [ ! -d "$LAMBDA_DIR" ]; then
  echo "Missing Lambda source directory: $LAMBDA_DIR" >&2
  echo "Implement the Lambda handlers from specs/aws-migration/tasks.md before deploying the serverless stack." >&2
  exit 1
fi

PACKAGED_TEMPLATE="$(mktemp "${TMPDIR:-/tmp}/snapit-serverless-dev.XXXXXX.yaml")"
trap 'rm -f "$PACKAGED_TEMPLATE"' EXIT

echo "==> Packaging the serverless template"
aws "${AWS_ARGS[@]}" cloudformation package \
  --template-file "$TEMPLATE_DIR/05-serverless.yaml" \
  --s3-bucket "$AWS_ARTIFACT_BUCKET" \
  --output-template-file "$PACKAGED_TEMPLATE"

echo "==> Deploying ${PROJECT_NAME}-serverless-${ENVIRONMENT_NAME}"
aws "${AWS_ARGS[@]}" cloudformation deploy \
  --stack-name "${PROJECT_NAME}-serverless-${ENVIRONMENT_NAME}" \
  --template-file "$PACKAGED_TEMPLATE" \
  --parameter-overrides \
    "ProjectName=$PROJECT_NAME" \
    "EnvironmentName=$ENVIRONMENT_NAME" \
  --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset

echo
echo "Deployment complete. Apply Aurora schema migrations before using the API."
echo "The requested PostgreSQL schema is \"snapit-dev\" and must be quoted in SQL."
