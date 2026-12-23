#!/bin/bash
set -euo pipefail

dnf install -y docker
systemctl enable --now docker

aws ecr get-login-password --region eu-north-1 |
  docker login --username AWS --password-stdin ${registry}

docker run --detach --name app --restart unless-stopped \
  --publish 3000:3000 \
  --memory 700m \
  --log-driver awslogs \
  --log-opt awslogs-region=eu-north-1 \
  --log-opt awslogs-group=${log_group} \
  --log-opt tag="$(ec2-metadata --instance-id --quiet)" \
  --env AWS_REGION=eu-north-1 \
  --env PGHOST=${database.host} \
  --env PGDATABASE=${database.name} \
  --env PGUSER=phishing_admin \
  --env DATABASE_SECRET=${database.secret_arn} \
  ${image}

# This comes last, so a problem here can't stop the app.
server="Server 1-$(ec2-metadata --availability-zone | tail -c 2)" # the zone's letter, like "Server 1-a"
${report_memory}