terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

variable "aws_region" {
  type    = string
  default = "ap-south-1" # AWS Mumbai, India
}

variable "environment" {
  type    = string
  default = "staging"
}

resource "aws_kms_key" "rprg_data" {
  description             = "RPRG Portal ATFMS KMS key for S3 and field envelope encryption (${var.environment})"
  deletion_window_in_days = 30
  enable_key_rotation     = true
}

resource "aws_s3_bucket" "rprg_media" {
  bucket = "rprg-portal-atfms-media-${var.environment}"
}

resource "aws_s3_bucket_public_access_block" "rprg_media_block" {
  bucket                  = aws_s3_bucket.rprg_media.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "rprg_media_versioning" {
  bucket = aws_s3_bucket.rprg_media.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "rprg_media_sse" {
  bucket = aws_s3_bucket.rprg_media.id
  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.rprg_data.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

resource "aws_cloudwatch_log_group" "rprg_api" {
  name              = "/rprg-portal/${var.environment}/api"
  retention_in_days = 90
}
