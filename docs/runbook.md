# Runbook (owner)

Everything here is done by the owner, once, in this order. CI never applies Terraform and
holds no secrets.

## 1. Bootstrap (private repo `rolledoff-infra-bootstrap`, PR #9)

Creates the GitHub OIDC provider, the `nityavani-prod-deploy` role (trusted only for this
repo's `main`), its least-privilege policy, and adds the role to the $75 budget action.

```bash
cd ~/github/rolledoff-infra-bootstrap
make login && make plan     # review: 4 to add, 2 to change
make apply
terraform -chdir=infra output nityavani_deploy_role_arn
```

## 2. This stack, first apply (no custom domain yet)

```bash
cp infra/backend.hcl.example infra/backend.hcl          # fill in the shared state bucket
cp infra/terraform.tfvars.example infra/terraform.tfvars # attach_custom_domain = false
make login && make plan && make apply                    # on a clean main
make outputs
```

## 3. DNS in Cloudflare (rolledoff.com zone)

All records **DNS only (grey cloud)**. A proxied record returns Cloudflare's IP: the
certificate never validates and CloudFront sees the wrong host.

1. For each entry in `certificate_validation_records`: a CNAME with that `name` and `value`.
2. Wait until ACM shows the certificate ISSUED (usually minutes).
3. Set `attach_custom_domain = true` in `infra/terraform.tfvars`, `make apply`.
4. Two CNAMEs, both to the `cloudfront_domain_name` output (`dxxxx.cloudfront.net`):
   `nityavani` and `nithyavani`. The second answers with a 301 to the first.

## 4. Pin the deploy role to the distribution

Put `cloudfront_distribution_id` into the bootstrap repo as `nityavani_distribution_id`
(its `terraform.tfvars`) and re-apply the bootstrap. Until then the role may invalidate any
distribution in the account (it can do nothing else to them).

## 5. Alarm subscription

Terraform creates the topic `nityavani-prod-alarms` and never an email subscription (no
address in code or state). AWS console -> SNS -> Topics -> `nityavani-prod-alarms` ->
Create subscription -> Protocol: Email -> your address -> click the link in the
confirmation email. The deploy job fails until at least one subscription is confirmed.

Also: Billing -> Cost allocation tags -> activate `Project`, so the $5 project budget can
see this stack's spend.

## 6. Repository variables (not secrets)

GitHub -> Settings -> Secrets and variables -> Actions -> **Variables**:

| Name | Value |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | bootstrap output `nityavani_deploy_role_arn` |
| `TF_STATE_BUCKET` | the shared state bucket name |

The next push to `main` deploys. Until both are set, each push shows a "Deploy not
configured" warning instead.

## 7. Rollback

The site bucket is versioned (old versions kept 30 days). Fastest rollback: revert the
commit on `main` and let the deploy run. For an emergency without CI, restore the previous
versions with `aws s3api list-object-versions` and invalidate `/*`.

## Costs

At launch scale: S3 and CloudFront within the free tier (1 TB and 10M requests a month),
two CloudWatch alarms about $0.20/month, the project budget $0 to $0.60/month depending on
how many budgets the account already has, access logs cents. No WAF (about $7/month;
revisit on abuse or with the phase 1c suggestion API).
