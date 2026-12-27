#!/usr/bin/env bash
set -euo pipefail

# Deploy Vessel to Google Cloud Run:
#   ./deploy.sh             (default: standalone Blood binary via --no-build on osonly24 — ~14s, no Docker)
#   ./deploy.sh nobuild     (same as default)
#   ./deploy.sh blood       (regular Blood + Node.js 22 container via Cloud Build)
#   ./deploy.sh node        (direct --engine node container via Cloud Build)
#
# Optional env overrides:
#   SERVICE=vessel-cloud-run REGION=us-central1 PROJECT_ID=... ./deploy.sh

MODE="${1:-nobuild}"
REGION="${REGION:-us-central1}"
EXEC_ENV="${EXEC_ENV:-gen2}"
PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "Error: Set PROJECT_ID or run 'gcloud config set project <PROJECT_ID>'." >&2
  exit 1
fi

PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"

case "${MODE}" in
  nobuild|standalone)
    SERVICE="${SERVICE:-vessel-cloud-run}"
    VESSEL_ORIGIN="${VESSEL_ORIGIN:-https://${SERVICE}-${PROJECT_NUMBER}.${REGION}.run.app}"
    echo "Cross-compiling Blood standalone linux-x64 binary..."
    npm run build -- --standalone --target linux-x64
    echo "Deploying ${SERVICE} via --no-build on osonly24 (VESSEL_ORIGIN=${VESSEL_ORIGIN})..."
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
      --set-env-vars "DEPLOY_MODE=standalone,RUNTIME_LABEL=blood,VESSEL_ORIGIN=${VESSEL_ORIGIN}"
    ;;

  blood)
    SERVICE="${SERVICE:-vessel-cloud-run}"
    VESSEL_ORIGIN="${VESSEL_ORIGIN:-https://${SERVICE}-${PROJECT_NUMBER}.${REGION}.run.app}"
    echo "Deploying ${SERVICE} (mode: blood, env: ${EXEC_ENV}) with VESSEL_ORIGIN=${VESSEL_ORIGIN}..."
    gcloud run deploy "${SERVICE}" \
      --project "${PROJECT_ID}" \
      --region "${REGION}" \
      --execution-environment "${EXEC_ENV}" \
      --source . \
      --allow-unauthenticated \
      --memory 512Mi \
      --cpu 1 \
      --args="--engine,blood" \
      --set-env-vars "DEPLOY_MODE=blood-${EXEC_ENV},EXEC_ENV=${EXEC_ENV},RUNTIME_LABEL=blood-node-${EXEC_ENV},VESSEL_ACCESS_LOG=json,VESSEL_ORIGIN=${VESSEL_ORIGIN}"
    ;;

  node)
    SERVICE="${SERVICE:-vessel-cloud-run-node}"
    VESSEL_ORIGIN="${VESSEL_ORIGIN:-https://${SERVICE}-${PROJECT_NUMBER}.${REGION}.run.app}"
    echo "Deploying ${SERVICE} (mode: node, env: ${EXEC_ENV}) with VESSEL_ORIGIN=${VESSEL_ORIGIN}..."
    gcloud run deploy "${SERVICE}" \
      --project "${PROJECT_ID}" \
      --region "${REGION}" \
      --execution-environment "${EXEC_ENV}" \
      --source . \
      --allow-unauthenticated \
      --memory 512Mi \
      --cpu 1 \
      --args="--engine,node" \
      --set-env-vars "DEPLOY_MODE=node-${EXEC_ENV},EXEC_ENV=${EXEC_ENV},RUNTIME_LABEL=node-direct-${EXEC_ENV},VESSEL_ACCESS_LOG=json,VESSEL_ORIGIN=${VESSEL_ORIGIN}"
    ;;

  *)
    echo "Usage: $0 [nobuild|blood|node]" >&2
    exit 1
    ;;
esac
