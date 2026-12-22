terraform {
  required_version = ">= 1.15"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }

  # Terraform's notes about what it created. The bucket's name is given when running "init".
  backend "s3" {
    key          = "foundation.tfstate"
    region       = "eu-north-1"
    encrypt      = true
    use_lockfile = true # two people can't change the environment at the same moment
  }
}

provider "aws" {
  region = "eu-north-1"

  # Every resource gets this label, so it's easy to find what belongs to this project.
  default_tags {
    tags = { Project = "phishing-check" }
  }
}

locals {
  name  = "phishing-check"
  zones = { a = 1, b = 2 } # two Availability Zones, and the number each one gets in its addresses
}
