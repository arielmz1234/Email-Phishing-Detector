# Keeps AWS's own events in a log, like a replaced server or a switch to the standby database, so the
# dashboards can show them next to the graphs.
resource "aws_cloudwatch_event_rule" "events" {
  name        = "${local.name}-events"
  description = "Server changes, alarms and database events"
  event_pattern = jsonencode({
    source = ["aws.autoscaling", "aws.cloudwatch", "aws.rds"]
    resources = [
      { wildcard = "*:autoScalingGroupName/${local.name}" },
      { wildcard = "*:alarm:${local.name}-*" },
      { wildcard = "*:db:${local.name}" },
    ]
  })
}

resource "aws_cloudwatch_event_target" "events" {
  rule = aws_cloudwatch_event_rule.events.name
  arn  = aws_cloudwatch_log_group.events.arn
}

resource "aws_cloudwatch_log_group" "events" {
  name              = "/aws/events/${local.name}"
  retention_in_days = 7
}

# Without this permission EventBridge drops the events silently.
resource "aws_cloudwatch_log_resource_policy" "events" {
  policy_name = "${local.name}-events"
  policy_document = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = ["events.amazonaws.com", "delivery.logs.amazonaws.com"] }
      Action    = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource  = "${aws_cloudwatch_log_group.events.arn}:*"
    }]
  })
}
