variable "project_name" {
  type    = string
  default = "nityavani"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "domain_name" {
  description = "Canonical host."
  type        = string
  default     = "nityavani.rolledoff.com"
}

variable "redirect_domain_names" {
  description = "Hosts that 301 to the canonical host (the 'nithyavani' spelling)."
  type        = list(string)
  default     = ["nithyavani.rolledoff.com"]
}

variable "attach_custom_domain" {
  description = <<-EOT
    Two-step launch. First apply with false: the certificate is requested and its DNS
    validation records are output; the distribution answers on its *.cloudfront.net name.
    Add the validation records in Cloudflare (DNS only, grey cloud), wait for the
    certificate to be ISSUED, then apply with true to attach the aliases.
  EOT
  type        = bool
  default     = false
}

variable "requests_alarm_threshold" {
  description = "CloudFront requests per 5 minutes that count as a flood. 30,000 is ~100 req/s sustained; the free tier (10M/month) would last about a day at that rate."
  type        = number
  default     = 30000
}

variable "monthly_budget_usd" {
  description = "Project budget (by the Project cost allocation tag). Notifications go to the alarm topic."
  type        = number
  default     = 5
}

variable "log_retention_days" {
  description = "CloudFront access logs are deleted after this many days."
  type        = number
  default     = 30
}
