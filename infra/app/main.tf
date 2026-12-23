terraform {
  required_version = ">= 1.15"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }

  backend "s3" {
    bucket       = "phishing-check-terraform-5f38c848"
    key          = "app.tfstate"
    region       = "eu-north-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "eu-north-1"

  default_tags {
    tags = { Project = "phishing-check" }
  }
}

# Reads what the foundation project created: the network, the database and the image storage.
data "terraform_remote_state" "foundation" {
  backend = "s3"
  config = {
    bucket = "phishing-check-terraform-5f38c848"
    key    = "foundation.tfstate"
    region = "eu-north-1"
  }
}

locals {
  name       = "phishing-check"
  foundation = data.terraform_remote_state.foundation.outputs
  zones      = toset(["a", "b"])
}

output "website" {
  value = "https://${aws_cloudfront_distribution.main.domain_name}"
}
