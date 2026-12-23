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

# AWS can't see a server's memory from outside, so this small AWS program reports it every minute.
# It comes last, so a problem here can't stop the app.
dnf install -y amazon-cloudwatch-agent
cat > /opt/memory.json <<'END'
{
  "metrics": {
    "namespace": "phishing-check",
    "append_dimensions": { "InstanceId": "$${aws:InstanceId}" },
    "metrics_collected": {
      "mem": { "measurement": ["mem_used_percent"], "metrics_collection_interval": 60 }
    }
  }
}
END
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -s -c file:/opt/memory.json
