variable "alert_email" {
  description = "Where to send the cost warnings. Goes in terraform.tfvars, which isn't in Git."
  type        = string
}

resource "aws_budgets_budget" "monthly" {
  name         = local.name
  budget_type  = "COST"
  limit_amount = "40"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Count what we use even though the credit pays for it. Otherwise it would always show 0.
  cost_types {
    include_credit = false
  }

  dynamic "notification" {
    for_each = [25, 50, 100] # percent, so $10, $20 and $40
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = [var.alert_email]
    }
  }
}
