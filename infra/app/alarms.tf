# Each alarm watches one number and sends an email when it's bad, and another when it's fine again.
locals {
  load_balancer = { LoadBalancer = aws_lb.main.arn_suffix }
  servers       = merge(local.load_balancer, { TargetGroup = aws_lb_target_group.app.arn_suffix })

  alarms = {
    app-errors = {
      about      = "Our app answered with an error (5xx). Look in the logs for level = error."
      namespace  = "AWS/ApplicationELB"
      metric     = "HTTPCode_Target_5XX_Count"
      dimensions = local.servers
      statistic  = "Sum"
      is         = ">="
      limit      = 1
      minutes    = 1
    }
    no-answer = {
      about      = "The load balancer got no proper answer from our servers (502, 503 or 504)."
      namespace  = "AWS/ApplicationELB"
      metric     = "HTTPCode_ELB_5XX_Count"
      dimensions = local.load_balancer
      statistic  = "Sum"
      is         = ">="
      limit      = 1
      minutes    = 1
    }
    server-down = {
      about      = "Fewer than two servers answer /health. Auto Scaling should replace the broken one."
      namespace  = "AWS/ApplicationELB"
      metric     = "HealthyHostCount"
      dimensions = local.servers
      statistic  = "Minimum"
      is         = "<"
      limit      = 2
      minutes    = 2
      no_data    = "breaching" # no servers at all means no number, and that's bad too
    }
    slow = {
      about      = "The slowest 5% of requests take over 2 seconds."
      namespace  = "AWS/ApplicationELB"
      metric     = "TargetResponseTime"
      dimensions = local.servers
      percentile = "p95"
      is         = ">"
      limit      = 2
      minutes    = 3
    }
    high-cpu = {
      about      = "The servers' average CPU is over 80%, even after Auto Scaling had time to add servers."
      namespace  = "AWS/EC2"
      metric     = "CPUUtilization"
      dimensions = { AutoScalingGroupName = aws_autoscaling_group.servers.name }
      statistic  = "Average"
      is         = ">"
      limit      = 80
      minutes    = 5
    }
    history-not-saved = {
      about      = "The site works, but scans aren't saved. Check the database."
      namespace  = local.name
      metric     = "HistoryNotSaved"
      dimensions = {}
      statistic  = "Sum"
      is         = ">="
      limit      = 1
      minutes    = 1
    }
  }

  comparisons = {
    ">=" = "GreaterThanOrEqualToThreshold"
    ">"  = "GreaterThanThreshold"
    "<"  = "LessThanThreshold"
  }
}

resource "aws_cloudwatch_metric_alarm" "main" {
  for_each = local.alarms

  alarm_name          = "${local.name}-${each.key}"
  alarm_description   = each.value.about
  namespace           = each.value.namespace
  metric_name         = each.value.metric
  dimensions          = each.value.dimensions
  statistic           = try(each.value.statistic, null)
  extended_statistic  = try(each.value.percentile, null)
  comparison_operator = local.comparisons[each.value.is]
  threshold           = each.value.limit
  period              = 60 # look once a minute
  evaluation_periods  = each.value.minutes
  treat_missing_data  = try(each.value.no_data, "notBreaching") # no visitors, so no errors

  alarm_actions = [local.foundation.alerts_topic_arn]
  ok_actions    = [local.foundation.alerts_topic_arn]
}

# Without a database the site still answers 200, so the load balancer sees nothing wrong.
# This counts the app's own log line, and turns it into a number that an alarm can watch.
resource "aws_cloudwatch_log_metric_filter" "history_not_saved" {
  name           = "history-not-saved"
  log_group_name = aws_cloudwatch_log_group.app.name
  pattern        = "{ $.message = \"history not saved\" }"

  metric_transformation {
    namespace = local.name
    name      = "HistoryNotSaved"
    value     = "1"
  }
}
