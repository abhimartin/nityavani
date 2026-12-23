# The deploy workflow reads these straight from the state file (read-only role), so
# nothing here is copied into repository settings where it could go stale.

output "site_bucket" {
  value = aws_s3_bucket.site.bucket
}

output "cloudfront_distribution_id" {
  description = "Set this as nityavani_distribution_id in the bootstrap repo to pin the deploy role's invalidation permission."
  value       = aws_cloudfront_distribution.main.id
}

output "cloudfront_domain_name" {
  description = "CNAME target for both hosts in Cloudflare (DNS only, grey cloud)."
  value       = aws_cloudfront_distribution.main.domain_name
}

output "alarm_topic_arn" {
  value = aws_sns_topic.alarms.arn
}

output "certificate_validation_records" {
  description = "Add each as a CNAME in Cloudflare (DNS only, grey cloud), then apply with attach_custom_domain = true."
  value = {
    for o in aws_acm_certificate.main.domain_validation_options : o.domain_name => {
      name  = o.resource_record_name
      type  = o.resource_record_type
      value = o.resource_record_value
    }
  }
}

output "site_dns_records" {
  description = "After the certificate is issued and attach_custom_domain is true."
  value = {
    for d in local.all_domains : d => { type = "CNAME", value = aws_cloudfront_distribution.main.domain_name, proxied = false }
  }
}
