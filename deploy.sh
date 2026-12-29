#!/usr/bin/env bash
# Build everything, show the Terraform plan, apply it, then publish the site.
#
#   ./deploy.sh          build, show the plan, ask before applying
#   ./deploy.sh --plan   build and show the plan only
#   ./deploy.sh --yes    build and apply without asking
#
# Needs: Node 22.12+, npm, Terraform 1.6+, the AWS CLI with credentials, and
# infra/terraform.tfvars (copy infra/terraform.tfvars.example). Put google_client_secret in
# that file or set TF_VAR_google_client_secret.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
TF="$ROOT/infra"
VARS="$TF/terraform.tfvars"
PLAN_FILE="$TF/.tfplan" # contains secrets; removed on exit

AUTO_APPROVE=0
PLAN_ONLY=0
for arg in "$@"; do
  case "$arg" in
    -y|--yes) AUTO_APPROVE=1 ;;
    --plan) PLAN_ONLY=1 ;;
    -h|--help) sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

bold() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }
die() { printf '\033[31merror:\033[0m %s\n' "$1" >&2; exit 1; }
trap 'rm -f "$PLAN_FILE"' EXIT
cd "$ROOT"

# ---- preflight -----------------------------------------------------------
for tool in node npm terraform aws; do
  command -v "$tool" >/dev/null || die "$tool not found (install it with Homebrew)"
done
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)' \
  || die "Node 22.12+ required (found $(node -v))"
[ -f "$VARS" ] || die "infra/terraform.tfvars is missing (copy infra/terraform.tfvars.example)"
if [ -z "${TF_VAR_google_client_secret:-}" ] \
  && grep -Eq '^[[:space:]]*google_client_id[[:space:]]*=[[:space:]]*"[^"]+"' "$VARS" \
  && ! grep -Eq '^[[:space:]]*google_client_secret[[:space:]]*=[[:space:]]*"[^"]+"' "$VARS"; then
  die "google_client_id is set but there is no secret: add google_client_secret to infra/terraform.tfvars or export TF_VAR_google_client_secret"
fi
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)" || die "no working AWS credentials"
echo "AWS account: $ACCOUNT"

# ---- 1. build ------------------------------------------------------------
bold "Installing dependencies"
npm ci --no-audit --no-fund
bold "Type checks and tests"
npm run typecheck
npm test
bold "Building Lambda bundles and static site"
npm run build

# ---- 2. plan -------------------------------------------------------------
bold "Planning infrastructure changes"
terraform -chdir="$TF" init -input=false >/dev/null
terraform -chdir="$TF" plan -input=false -out="$PLAN_FILE"

PLAN_TEXT="$(terraform -chdir="$TF" show -no-color "$PLAN_FILE")"
DESTROYS="$(grep -E '^ *# .*(will be destroyed|must be replaced|will be replaced)' <<<"$PLAN_TEXT" || true)"
if [ -n "$DESTROYS" ]; then
  printf '\n\033[33mThese resources will be DESTROYED or REPLACED:\033[0m\n%s\n' "$DESTROYS"
else
  printf '\nNothing will be destroyed or replaced.\n'
fi

if [ "$PLAN_ONLY" -eq 1 ]; then
  bold "Plan only; nothing applied"
  exit 0
fi

# ---- 3. apply ------------------------------------------------------------
if [ "$AUTO_APPROVE" -eq 0 ]; then
  printf '\nApply this plan? [y/N] '
  read -r answer
  case "$answer" in
    y|Y|yes|YES) ;;
    *) echo "Cancelled; nothing applied."; exit 1 ;;
  esac
fi

bold "Applying (the first deploy with a custom domain takes 5-20 minutes)"
terraform -chdir="$TF" apply -input=false "$PLAN_FILE"

# ---- 4. publish the site -------------------------------------------------
BUCKET="$(terraform -chdir="$TF" output -raw site_bucket)"
DIST_ID="$(terraform -chdir="$TF" output -raw cloudfront_distribution_id)"

bold "Uploading site to s3://$BUCKET"
# Hashed assets can be cached forever; index.html and the manifest must be revalidated.
# config.json is managed by Terraform, so the sync leaves it alone.
aws s3 sync frontend/dist "s3://$BUCKET" --delete \
  --exclude "index.html" --exclude "manifest.webmanifest" --exclude "config.json" \
  --cache-control "public,max-age=31536000,immutable"
aws s3 cp frontend/dist/index.html "s3://$BUCKET/index.html" --cache-control "no-cache"
aws s3 cp frontend/dist/manifest.webmanifest "s3://$BUCKET/manifest.webmanifest" \
  --cache-control "no-cache" --content-type "application/manifest+json"

bold "Invalidating CloudFront cache"
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" >/dev/null

bold "Done"
echo "Site: $(terraform -chdir="$TF" output -raw site_url)"
