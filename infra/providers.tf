terraform {
  # 1.9+: older CLIs fail provider install on HashiCorp's rotated signing key.
  required_version = ">= 1.9.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }

  # Partial backend. The bucket name carries the AWS account id, and this repo is
  # public, so the values live in a gitignored backend.hcl (see backend.hcl.example):
  #   terraform init -backend-config=backend.hcl
  # The state object is nityavani/prod/terraform.tfstate in the shared rolledoff state
  # bucket, with S3 native locking (use_lockfile), so no DynamoDB lock table.
  backend "s3" {}
}

# Credentials come from the standard chain: AWS_PROFILE locally (the Makefile sets it),
# never a `profile` here. CI never runs Terraform; the owner applies with MFA.
provider "aws" {
  # Everything in us-east-1: CloudFront's certificate and metrics must be there anyway,
  # and one region keeps the stack simple.
  region = "us-east-1"

  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
      Repo        = "abhimartin/nityavani"
      # Activate "Project" as a cost allocation tag in Billing once, so the project
      # budget below can filter on it (Billing -> Cost allocation tags).
    }
  }
}
