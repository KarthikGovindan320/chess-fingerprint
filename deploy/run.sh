#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
npm run build
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
cp deploy/Dockerfile deploy/default.conf index.html assets/icon.svg "$stage/"
gcloud run deploy chessprint --source="$stage" --region="${REGION:-asia-south1}" \
  --port=8080 --min-instances=0 --max-instances=3 --memory=512Mi --cpu=1 \
  --allow-unauthenticated --quiet
