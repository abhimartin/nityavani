locals {
  prefix = "${var.project_name}-${var.environment}"
  # Every host the distribution answers on: canonical first, redirect hosts after.
  all_domains = concat([var.domain_name], var.redirect_domain_names)
}

data "aws_caller_identity" "current" {}
