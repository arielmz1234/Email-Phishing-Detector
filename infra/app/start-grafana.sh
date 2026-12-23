#!/bin/bash
set -euo pipefail

mkdir -p /opt/grafana
cat > /opt/grafana/data-source.yaml <<'END'
${data_source}
END
cat > /opt/grafana/folder.yaml <<'END'
${folder}
END
cat > /opt/grafana/dashboard.json <<'END'
${dashboard}
END

dnf install -y docker
systemctl enable --now docker

# 127.0.0.1 means only this server itself can open Grafana, and the tunnel ends here.
# So there's no password: whoever gets this far has already signed in to our AWS account.
docker run --detach --name grafana --restart unless-stopped \
  --publish 127.0.0.1:3000:3000 \
  --memory 700m \
  --volume /opt/grafana/data-source.yaml:/etc/grafana/provisioning/datasources/cloudwatch.yaml:ro \
  --volume /opt/grafana/folder.yaml:/etc/grafana/provisioning/dashboards/folder.yaml:ro \
  --volume /opt/grafana/dashboard.json:/opt/dashboards/dashboard.json:ro \
  --env GF_AUTH_ANONYMOUS_ENABLED=true \
  --env GF_AUTH_DISABLE_LOGIN_FORM=true \
  --env GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH=/opt/dashboards/dashboard.json \
  --env GF_ANALYTICS_REPORTING_ENABLED=false \
  grafana/grafana:13.4.1

server="Grafana server"
${report_memory}