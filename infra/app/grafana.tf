# Grafana has its own small server, so a problem there can't hurt the site. It stores nothing: the numbers
# and logs are in CloudWatch, and the dashboard is a file in this project.
resource "aws_instance" "grafana" {
  ami                    = data.aws_ssm_parameter.linux.insecure_value
  instance_type          = "t3.micro"
  subnet_id              = local.foundation.server_subnet_ids["a"]
  vpc_security_group_ids = [aws_security_group.grafana.id]
  iam_instance_profile   = aws_iam_instance_profile.grafana.name
  tags                   = { Name = "${local.name}-grafana" }

  # Compressed, because user data is limited to 16 KB.
  user_data_base64 = base64gzip(templatefile("${path.module}/start-grafana.sh", {
    data_source   = file("${path.module}/grafana/data-source.yaml")
    folder        = file("${path.module}/grafana/folder.yaml")
    report_memory = file("${path.module}/report-memory.sh")
    dashboard = templatefile("${path.module}/grafana/dashboard.json", {
      load_balancer = aws_lb.main.arn_suffix
      target_group  = aws_lb_target_group.app.arn_suffix
      log_group     = aws_cloudwatch_log_group.app.name
      log_group_arn = aws_cloudwatch_log_group.app.arn
      events        = aws_cloudwatch_log_group.events.name
      # Built from the other ARN, so Terraform knows it before the log group exists.
      events_arn = replace(aws_cloudwatch_log_group.app.arn, aws_cloudwatch_log_group.app.name, aws_cloudwatch_log_group.events.name)
    })
  }))
  user_data_replace_on_change = true # a changed dashboard means a new server

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  # A newer Linux isn't a reason to replace this server.
  lifecycle { ignore_changes = [ami] }

  # It downloads Grafana as soon as it starts, so it needs the internet.
  depends_on = [aws_route.out, aws_vpc_security_group_egress_rule.grafana_to_aws, aws_iam_role_policy.grafana]
}

# No inbound rules. The only access is a Session Manager tunnel.
resource "aws_security_group" "grafana" {
  name        = "${local.name}-grafana"
  description = "The monitoring server. No way in, only out to AWS"
  vpc_id      = local.foundation.vpc_id
  tags        = { Name = "${local.name}-grafana" }
}

resource "aws_vpc_security_group_egress_rule" "grafana_to_aws" {
  security_group_id = aws_security_group.grafana.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}

resource "aws_iam_role" "grafana" {
  name               = "${local.name}-grafana"
  assume_role_policy = aws_iam_role.server.assume_role_policy
}

resource "aws_iam_instance_profile" "grafana" {
  name = "${local.name}-grafana"
  role = aws_iam_role.grafana.name
}

# Reads the monitoring data and reports the server's memory. It has no access to the database password.
resource "aws_iam_role_policy" "grafana" {
  name = "read-monitoring"
  role = aws_iam_role.grafana.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "ReportTheMemory"
        Effect    = "Allow"
        Action    = "cloudwatch:PutMetricData"
        Resource  = "*"
        Condition = { StringEquals = { "cloudwatch:namespace" = local.name } } # only this project's metrics
      },
      {
        Sid    = "ReadNumbersAndAlarms"
        Effect = "Allow"
        Action = [
          "cloudwatch:GetMetricData",
          "cloudwatch:ListMetrics",
          "cloudwatch:DescribeAlarms",
          "cloudwatch:DescribeAlarmHistory",
        ]
        Resource = "*" # AWS doesn't allow limiting most of these actions
      },
      {
        Sid      = "SearchOurLogs"
        Effect   = "Allow"
        Action   = "logs:StartQuery"
        Resource = ["${aws_cloudwatch_log_group.app.arn}:*", "${aws_cloudwatch_log_group.events.arn}:*"]
      },
      {
        Sid      = "GetTheSearchResults"
        Effect   = "Allow"
        Action   = ["logs:GetQueryResults", "logs:StopQuery", "logs:DescribeLogGroups"]
        Resource = "*"
      },
    ]
  })
}

resource "aws_iam_role_policy_attachment" "grafana_session_manager" {
  role       = aws_iam_role.grafana.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

output "grafana" {
  description = "Run this, keep the window open, and open http://localhost:3001"
  value       = "aws ssm start-session --target ${aws_instance.grafana.id} --document-name AWS-StartPortForwardingSession --parameters \"portNumber=3000,localPortNumber=3001\""
}
