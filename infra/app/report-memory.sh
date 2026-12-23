# AWS can't see a server's memory from outside, so this small AWS program reports it every minute.
# "server" is the name it gets in Grafana. The backslash leaves the server's ID for the program to fill in.
dnf install -y amazon-cloudwatch-agent
cat > /opt/memory.json <<END
{
  "metrics": {
    "namespace": "phishing-check",
    "append_dimensions": { "InstanceId": "\${aws:InstanceId}" },
    "metrics_collected": {
      "mem": {
        "measurement": ["mem_used_percent"],
        "metrics_collection_interval": 60,
        "append_dimensions": { "Server": "$server" }
      }
    }
  }
}
END
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -s -c file:/opt/memory.json
