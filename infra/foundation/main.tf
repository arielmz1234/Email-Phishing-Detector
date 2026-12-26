terraform {
  required_version = ">= 1.15"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }

  # Terraform's state. infra/README.md explains how to create the bucket.
  backend "s3" {
    bucket       = "phishing-check-terraform-5f38c848"
    key          = "foundation.tfstate"
    region       = "eu-north-1"
    encrypt      = true
    use_lockfile = true # only one change at a time
  }
}

provider "aws" {
  region = "eu-north-1"

  # Marks every resource, so it's easy to find what belongs to this project.
  default_tags {
    tags = { Project = "phishing-check" }
  }
}

locals {
  name  = "phishing-check"
  zones = { a = 1, b = 2 } # two Availability Zones, and the number each one gets in its addresses
}
