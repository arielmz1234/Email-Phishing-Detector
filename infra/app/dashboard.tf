# The same panels as in Grafana, on a CloudWatch page. It needs no server and no tunnel, only an AWS sign-in.
resource "aws_cloudwatch_dashboard" "main" {
  dashboard_name = local.name
  dashboard_body = templatefile("${path.module}/cloudwatch/dashboard.json", {
    name          = local.name
    load_balancer = aws_lb.main.arn_suffix
    target_group  = aws_lb_target_group.app.arn_suffix
    log_group     = aws_cloudwatch_log_group.app.name
    events        = aws_cloudwatch_log_group.happened.name
    alarms        = jsonencode([for alarm in aws_cloudwatch_metric_alarm.main : alarm.arn])
  })
}

output "dashboard" {
  description = "Open this while signed in to AWS"
  value       = "https://eu-north-1.console.aws.amazon.com/cloudwatch/home?region=eu-north-1#dashboards/dashboard/${local.name}"
}
