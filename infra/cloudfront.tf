resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "${local.prefix}-site-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# Viewer-request: redirect the alternate spelling to the canonical host, route verse
# URLs to their prerendered files and app routes to index.html. See the file's header.
resource "aws_cloudfront_function" "viewer_request" {
  name    = "${local.prefix}-viewer-request"
  runtime = "cloudfront-js-2.0"
  comment = "Canonical-host redirect, verse pages, SPA routing"
  publish = true
  code    = file("${path.module}/functions/viewer-request.js")
}

data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

# tfsec: enable-waf is suppressed on purpose. WAFv2 is about $7/month fixed, several
# times this stack's whole bill, for a static site with no forms. Shield Standard,
# CloudFront caching and the request-spike alarm are the protection; revisit with the
# phase 1c suggestion API or on observed abuse (same call as the other rolledoff sites).
#
# use-secure-tls-policy is suppressed because tfsec cannot see the conditional: on the
# default *.cloudfront.net certificate (before the custom domain is attached) AWS fixes
# the policy at TLSv1 whatever is set; once attached it is TLSv1.2_2021.
# The directive sits on the resource line: any line between an ignore and its resource
# detaches it (see scripts/check-tfsec-ignores.ts).
resource "aws_cloudfront_distribution" "main" { #tfsec:ignore:aws-cloudfront-enable-waf #tfsec:ignore:aws-cloudfront-use-secure-tls-policy
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  default_root_object = "index.html"
  comment             = "${local.prefix} site"
  # PriceClass_200, not 100: it adds the India edge locations, and India is where most
  # readers will be. The price difference at this traffic is cents.
  price_class = "PriceClass_200"

  aliases = var.attach_custom_domain ? local.all_domains : []

  origin {
    origin_id                = "site"
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  default_cache_behavior {
    target_origin_id       = "site"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    # CachingOptimized honours the Cache-Control the deploy sets per object: hashed
    # assets and fonts a year, HTML, data and sw.js `max-age=0, must-revalidate`.
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.viewer_request.arn
    }
  }

  # No custom_error_response: it is distribution-wide and would turn future /api errors
  # into HTML 200s (a lesson from the quiz). Routing is done in the viewer function.

  logging_config {
    bucket          = aws_s3_bucket.logs.bucket_domain_name
    prefix          = "cloudfront/"
    include_cookies = false
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = var.attach_custom_domain ? false : true
    acm_certificate_arn            = var.attach_custom_domain ? aws_acm_certificate_validation.main[0].certificate_arn : null
    ssl_support_method             = var.attach_custom_domain ? "sni-only" : null
    minimum_protocol_version       = var.attach_custom_domain ? "TLSv1.2_2021" : "TLSv1"
  }

  depends_on = [aws_s3_bucket_acl.logs]
}

resource "aws_cloudfront_response_headers_policy" "security" {
  name = "${local.prefix}-security-headers"

  security_headers_config {
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = false
      # Not preload and not includeSubDomains: rolledoff.com hosts other sites whose
      # HSTS policy is theirs to set. This header covers these two hosts only.
      preload  = false
      override = true
    }

    # The strictest policy the app allows, and the structural XSS defence alongside
    # text-only rendering:
    #   - script-src 'self': no inline script, no eval, no third-party script. The build
    #     fails if index.html ever gains an inline <script> (scripts/prerender.ts).
    #   - style-src 'self': no inline <style> or style attributes. React's style props
    #     go through the CSSOM, which CSP does not govern.
    #   - connect-src 'self': the app talks only to /data on this origin.
    #   - img-src adds blob: and data: for the share card drawn on a canvas.
    #   - font-src 'self': fonts are self-hosted (no Google Fonts).
    # Every new origin must be added here deliberately, in review; on the quiz, four
    # features were silently broken by a CSP nobody updated, so the browser suite there
    # loads real pages. Here the page set is small and static.
    content_security_policy {
      override = true
      content_security_policy = join("; ", [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "manifest-src 'self'",
        "worker-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        "upgrade-insecure-requests",
      ])
    }
  }

  custom_headers_config {
    items {
      header   = "Permissions-Policy"
      value    = "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()"
      override = true
    }
    items {
      header   = "Cross-Origin-Opener-Policy"
      value    = "same-origin"
      override = true
    }
  }
}
