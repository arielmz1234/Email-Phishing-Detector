# AWS reports what it does by itself, like adding a server or switching to the spare database. This
# keeps those reports in a log, so Grafana can show what happened and why, next to the graphs.
resource "aws_cloudwatch_event_rule" "happened" {
  name        = "${local.name}-happened"
  description = "Server changes, alarms and database events"
  event_pattern = jsonencode({
    source = ["aws.autoscaling", "aws.cloudwatch", "aws.rds"]
    resources = [
      { wildcard = "*:autoScalingGroupName/${local.name}" },
      { wildcard = "*:alarm:${local.name}-*" }, # only our six, not the two that scaling uses
      { wildcard = "*:db:${local.name}" },
    ]
  })
}

resource "aws_cloudwatch_event_target" "happened" {
  rule = aws_cloudwatch_event_rule.happened.name
  arn  = aws_cloudwatch_log_group.happened.arn
}

resource "aws_cloudwatch_log_group" "happened" {
  name              = "/aws/events/${local.name}"
  retention_in_days = 7
}

# Lets the events in. Without this they're dropped, and nobody is told.
resource "aws_cloudwatch_log_resource_policy" "happened" {
  policy_name = "${local.name}-happened"
  policy_document = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = ["events.amazonaws.com", "delivery.logs.amazonaws.com"] }
      Action    = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource  = "${aws_cloudwatch_log_group.happened.arn}:*"
    }]
  })
}
