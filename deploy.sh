#!/usr/bin/env bash
set -euo pipefail

# Deploy this Vessel app to Google Cloud Run in one of three modes:
#   ./deploy.sh blood       (default: Blood HTTP engine + Node.js 22 renderer)
#   ./deploy.sh node        (direct Node.js 22 HTTP engine, single process)
#   ./deploy.sh standalone  (experimental Blood + embedded V8 single binary)
#
# Optional env overrides:
#   SERVICE=vessel-cloud-run REGION=us-central1 PROJECT_ID=... ./deploy.sh blood

MODE="${1:-blood}"
REGION="${REGION:-us-central1}"
EXEC_ENV="${EXEC_ENV:-gen2}"
PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "Error: Set PROJECT_ID or run 'gcloud config set project <PROJECT_ID>'." >&2
  exit 1
fi

PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"

case "${MODE}" in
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

  standalone)
    SERVICE="${SERVICE:-vessel-cloud-run-standalone}"
    VESSEL_ORIGIN="${VESSEL_ORIGIN:-https://${SERVICE}-${PROJECT_NUMBER}.${REGION}.run.app}"
    IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/cloud-run-source-deploy/${SERVICE}:standalone"
    echo "Building standalone image ${IMAGE} via Cloud Build..."
    gcloud builds submit \
      --project "${PROJECT_ID}" \
      --region "${REGION}" \
      --config cloudbuild.standalone.yaml \
      --substitutions="_IMAGE=${IMAGE}" .
    echo "Deploying ${SERVICE} (mode: standalone, env: ${EXEC_ENV}) with VESSEL_ORIGIN=${VESSEL_ORIGIN}..."
    gcloud run deploy "${SERVICE}" \
      --project "${PROJECT_ID}" \
      --region "${REGION}" \
      --execution-environment "${EXEC_ENV}" \
      --image "${IMAGE}" \
      --allow-unauthenticated \
      --memory 512Mi \
      --cpu 1 \
      --set-env-vars "DEPLOY_MODE=standalone-${EXEC_ENV},EXEC_ENV=${EXEC_ENV},RUNTIME_LABEL=blood-v8-${EXEC_ENV},VESSEL_ORIGIN=${VESSEL_ORIGIN}"
    ;;

  *)
    echo "Usage: $0 [blood|node|standalone]" >&2
    exit 1
    ;;
esac
