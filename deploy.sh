#!/usr/bin/env bash
set -euo pipefail

# Deploy Vessel to Google Cloud Run:
#   ./deploy.sh            (Recommended: standalone Blood binary via --no-build on osonly24, ~14 s)
#   ./deploy.sh container  (Full Vessel server container via Cloud Build + Gen2)
#
# Optional env overrides:
#   SERVICE=vessel-cloud-run REGION=us-central1 PROJECT_ID=... ./deploy.sh

MODE="${1:-nobuild}"
SERVICE="${SERVICE:-vessel-cloud-run}"
REGION="${REGION:-us-central1}"
PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "Error: Set PROJECT_ID or run 'gcloud config set project <PROJECT_ID>'." >&2
  exit 1
fi

PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
VESSEL_ORIGIN="${VESSEL_ORIGIN:-https://${SERVICE}-${PROJECT_NUMBER}.${REGION}.run.app}"

case "${MODE}" in
  nobuild)
    npm run build -- --standalone --target linux-x64
    gcloud beta run deploy "${SERVICE}" \
      --project "${PROJECT_ID}" \
      --region "${REGION}" \
      --source dist \
      --no-build \
      --base-image=osonly24 \
      --command=./vessel-cloud-run \
      --args="--host,0.0.0.0" \
      --allow-unauthenticated \
      --memory 512Mi \
      --cpu 1 \
      --min-instances 0 \
      --set-env-vars "DEPLOY_MODE=standalone,VESSEL_ORIGIN=${VESSEL_ORIGIN}"
    ;;

  container)
    gcloud run deploy "${SERVICE}" \
      --project "${PROJECT_ID}" \
      --region "${REGION}" \
      --source . \
      --execution-environment=gen2 \
      --allow-unauthenticated \
      --memory 512Mi \
      --cpu 1 \
      --min-instances 0 \
      --set-env-vars "DEPLOY_MODE=blood,VESSEL_ACCESS_LOG=json,VESSEL_ORIGIN=${VESSEL_ORIGIN}"
    ;;

  *)
    echo "Usage: $0 [nobuild|container]" >&2
    exit 1
    ;;
esac
