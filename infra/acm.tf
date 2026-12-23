# One certificate for the canonical host and the redirect host. DNS validation in
# Cloudflare (the rolledoff.com zone): the records must be DNS only (grey cloud), or a
# proxied record answers with Cloudflare's IP and never validates.
resource "aws_acm_certificate" "main" {
  domain_name               = var.domain_name
  subject_alternative_names = var.redirect_domain_names
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
    # Validating a certificate costs a trip to the DNS panel, and a recreated one gets
    # new tokens; make any route to deletion a loud failure.
    prevent_destroy = true
  }
}

# Waits for ISSUED. Only created once the owner has added the records and flipped
# attach_custom_domain, so the first apply never blocks on DNS.
resource "aws_acm_certificate_validation" "main" {
  count           = var.attach_custom_domain ? 1 : 0
  certificate_arn = aws_acm_certificate.main.arn
}
