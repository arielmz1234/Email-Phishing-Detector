#!/bin/bash
# Builds the app's image and uploads it to ECR. Usage: bash infra/push-image.sh 1.0.0
set -euo pipefail

version=${1:?Say which version, for example 1.0.0}
region=eu-north-1
account=$(aws sts get-caller-identity --query Account --output text)
registry=$account.dkr.ecr.$region.amazonaws.com
image=$registry/phishing-check:$version

# Windows can't store ECR's long password, so the login goes to a folder that is deleted at the end.
export DOCKER_CONFIG=$(mktemp -d)
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
echo '{"auths":{"'"$registry"'":{}}}' > "$DOCKER_CONFIG/config.json"

docker build --platform linux/amd64 --provenance=false --tag "$image" "$(dirname "$0")/../app"
aws ecr get-login-password --region $region | docker login --username AWS --password-stdin "$registry"
docker push "$image"
