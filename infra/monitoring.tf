# ─── Alarm topic ─────────────────────────────────────────────────────────────
#
# Terraform creates the topic and nothing else. Subscriptions are made by the owner in
# the SNS console (owner decision 2026-12-22): no email address in code, variables,
# examples, comments or state. Because nothing re-creates a subscription that
# disappears (one "unsubscribe" click is enough), the deploy workflow fails unless this
# topic has at least one CONFIRMED subscription (A10: on vcard, alarms fired into an
# empty topic for weeks). Runbook: docs/runbook.md, "Alarm subscription".
#
# Not KMS-encrypted, deliberately: CloudWatch alarms and AWS Budgets cannot publish to
# a topic encrypted with the AWS-managed aws/sns key (its key policy does not admit
# those services), and they fail silently when they try. A customer-managed key would
# work for about $1/month; alarm text here is "requests spiked", nothing secret.
resource "aws_sns_topic" "alarms" { #tfsec:ignore:aws-sns-enable-topic-encryption
  name = "${local.prefix}-alarms"
}

data "aws_iam_policy_document" "alarms" {
  statement {
    sid       = "CloudWatchAlarms"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alarms.arn]
    principals {
      type        = "Service"
      identifiers = ["cloudwatch.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
  statement {
    sid       = "Budgets"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alarms.arn]
    principals {
      type        = "Service"
      identifiers = ["budgets.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_sns_topic_policy" "alarms" {
  arn    = aws_sns_topic.alarms.arn
  policy = data.aws_iam_policy_document.alarms.json
}

# ─── CloudFront alarms (metrics live in us-east-1 under Region=Global) ───────

# A flood of valid requests is not an error and nothing else would notice it until the
# bill. About $0.10/month per alarm.
resource "aws_cloudwatch_metric_alarm" "requests_spike" {
  alarm_name          = "${local.prefix}-cloudfront-requests-spike"
  alarm_description   = "CloudFront requests above ${var.requests_alarm_threshold} in 5 minutes: possible flood or a viral share. Check the access logs."
  namespace           = "AWS/CloudFront"
  metric_name         = "Requests"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = var.requests_alarm_threshold
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  dimensions = {
    DistributionId = aws_cloudfront_distribution.main.id
    Region         = "Global"
  }
}

# Sustained 5xx means the origin or a deploy is broken for everyone (a bad bucket
# policy, deleted objects). Two periods so one blip does not page.
resource "aws_cloudwatch_metric_alarm" "errors_5xx" {
  alarm_name          = "${local.prefix}-cloudfront-5xx"
  alarm_description   = "CloudFront 5xx error rate above 5% for 10 minutes: the site is failing for readers."
  namespace           = "AWS/CloudFront"
  metric_name         = "5xxErrorRate"
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 2
  threshold           = 5
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  dimensions = {
    DistributionId = aws_cloudfront_distribution.main.id
    Region         = "Global"
  }
}

# ─── Project budget ──────────────────────────────────────────────────────────
#
# A per-project early warning under the account's $75 hard-limit budget action (which
# lives in the bootstrap repo and also freezes this project's deploy role). Filters on
# the Project cost allocation tag, which must be activated once in Billing. Notifies the
# same topic, so again no email here. Budgets cost $0.02/day each beyond the account's
# free allowance.
resource "aws_budgets_budget" "project" {
  name         = "${local.prefix}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = [format("user:Project$%s", var.project_name)] # TagKeyValue is "user:<key>$<value>"
  }

  notification {
    comparison_operator       = "GREATER_THAN"
    threshold                 = 80
    threshold_type            = "PERCENTAGE"
    notification_type         = "FORECASTED"
    subscriber_sns_topic_arns = [aws_sns_topic.alarms.arn]
  }

  notification {
    comparison_operator       = "GREATER_THAN"
    threshold                 = 100
    threshold_type            = "PERCENTAGE"
    notification_type         = "ACTUAL"
    subscriber_sns_topic_arns = [aws_sns_topic.alarms.arn]
  }

  depends_on = [aws_sns_topic_policy.alarms]
}
