# Infrastructure

Everything runs in `eu-north-1` (Stockholm) and is split into two Terraform projects:

| Project | What it creates | When |
|---|---|---|
| `foundation` | Network, database, image storage, cost warnings | In advance, because the database is slow to create |

## First time only

Terraform keeps its notes (the state) in a private bucket, which has to exist before Terraform runs.
Bucket names are unique in the whole world, so choose another one and write it in `state.s3.tfbackend`.

```
aws s3api create-bucket --bucket NAME --region eu-north-1 --create-bucket-configuration LocationConstraint=eu-north-1
aws s3api put-public-access-block --bucket NAME --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-versioning --bucket NAME --versioning-configuration Status=Enabled
```

Create `foundation/terraform.tfvars`, which stays out of Git:

```
alert_email = "you@example.com"
```

## Create

```
aws login
cd foundation
terraform init -backend-config="../state.s3.tfbackend"
terraform apply
```

The first run takes about 20 minutes, almost all of it for the database and its standby copy.

## Delete everything

```
cd foundation
terraform destroy
```

This leaves the bucket with Terraform's notes, because Terraform didn't create it. Delete it by hand
last, in the S3 page: **Empty**, then **Delete**.
