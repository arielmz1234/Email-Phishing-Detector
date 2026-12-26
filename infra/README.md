# Infrastructure

Everything runs in `eu-north-1` (Stockholm) and is split into two Terraform projects:

| Project | What it creates | Time |
|---|---|---|
| `foundation` | Network, database, image storage, cost warnings, the address for alarm emails | About 20 minutes, so it's created in advance |
| `app` | A NAT Gateway in each zone, two servers, their permissions, load balancer, CloudFront (HTTPS), alarms, event log, CloudWatch dashboard, Grafana | A few minutes, so it's created during the demo |

## Create everything

Needs [Terraform](https://developer.hashicorp.com/terraform/install), the
[AWS CLI](https://aws.amazon.com/cli/), Docker, and Git Bash on Windows.

**1. Sign in.** First open the AWS Console in your default browser, and then choose that session. The access is temporary, up to 12 hours.

```
aws login --region eu-north-1
```

In any other AWS account than the original one, first follow
[First time in another AWS account](#first-time-in-another-aws-account).

**2. Network and database.** Run from this folder.

```
cd foundation
terraform init
terraform apply
cd ..
```

AWS sends an email to confirm the address for the alarms. Click the link in it, or no alarm emails arrive.

**3. Upload the app's image.** The version can't be used twice. It has to match `image_version` in
`app/servers.tf`.

```
bash push-image.sh 1.0.9
```

**4. Servers and load balancer.** The last line shows the website's address. New servers need a few
minutes to start. The address changes each time this project is deleted and created again, so copy
the Gmail add-on's code from the website again.

```
cd app
terraform init
terraform apply
```

## See how the site is doing

The CloudWatch dashboard shows the servers, requests, errors, database, alarms, logs and what AWS did by
itself on one page. It opens in the browser, in the AWS account you're signed in to. Show its link, run
from `app`:

```
terraform output -raw dashboard
```

It starts almost empty. Open the website and scan a few emails, and the numbers appear after a minute or
two. The page is `app/cloudwatch/dashboard.json`.

## Open Grafana (optional)

Grafana shows the same panels in another tool. It has no public address, so you reach it through a private tunnel. This needs the
[Session Manager plugin](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html)
and an AWS sign-in.

Show the tunnel's command, run from `app`:

```
terraform output -raw grafana
```

Run the command it prints, keep that window open, and open http://localhost:3001. Close the tunnel with
Ctrl+C. The dashboard is `app/grafana/dashboard.json`. Changing it replaces Grafana's server, which takes a
few minutes and loses nothing, because the numbers and logs are in CloudWatch.

## Load test

`load-test/scans.js` sends made-up emails to the site, faster every minute, from 5 to 40 scans per second.
It stops by itself when the slowest 5% take over 2 seconds or more than 5% fail. It runs with
[k6](https://grafana.com/docs/k6/latest/) in Docker. Only run it against your own site.

In PowerShell, from the project's main folder, with the site's address:

```
docker run -it --rm -v "${PWD}/load-test:/project/load-test:ro" -v "${PWD}/app/samples:/project/app/samples:ro" -e SITE=https://YOUR-ADDRESS.cloudfront.net grafana/k6:2.4.0 run /project/load-test/scans.js
```

The results so far are in `load-test/RESULTS.md`.

With these speeds the site stays fast. To get near its limit, add `-e STEPS=300,600,800` before `grafana/k6`, and `-e SECONDS=300` for
5 minutes at each speed. Watch it on the dashboard. Alarm emails about unsaved scans or app errors are expected near the limit.

## Release a new version

Choose a new version, upload it (step 3), change `image_version` in `app/servers.tf`, and run
`terraform apply` in `app`. New servers start before the old ones stop.

## Pause, and keep the history

Delete the servers and stop the database. Only its disk and a few small things still cost money, about $0.18 a day.

```
cd app
terraform destroy
aws rds stop-db-instance --db-instance-identifier phishing-check
```

To continue, start the database, wait a few minutes until it's `available`, and run `terraform apply` in `app`. The site gets a new
address each time. AWS starts a stopped database by itself after 7 days.

```
aws rds start-db-instance --db-instance-identifier phishing-check
aws rds describe-db-instances --db-instance-identifier phishing-check --query "DBInstances[0].DBInstanceStatus" --output text
```

## Delete everything

The servers first, because they use the network.

```
cd app
terraform destroy
cd ../foundation
terraform destroy
```

This leaves the bucket with Terraform's state, because Terraform didn't create it. Delete it by hand
last, in the S3 page: **Empty**, then **Delete**.

## First time in another AWS account

Terraform keeps its state in a private bucket, which has to exist before Terraform runs. The code has the
name of a bucket that only its owner's account can open. These commands create another one and write its
name in both `main.tf` files. Run them together from the project's main folder, on Windows in Git Bash, after `aws login`:

```
BUCKET=phishing-check-terraform-$RANDOM$RANDOM
aws s3api create-bucket --bucket $BUCKET --region eu-north-1 --create-bucket-configuration LocationConstraint=eu-north-1
aws s3api put-public-access-block --bucket $BUCKET --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-versioning --bucket $BUCKET --versioning-configuration Status=Enabled
perl -pi -e "s/phishing-check-terraform-5f38c848/$BUCKET/" infra/foundation/main.tf infra/app/main.tf
```

Create `foundation/terraform.tfvars`, which stays out of Git:

```
alert_email = "you@example.com"
```

The first `apply` in `app` can fail with "Access denied when attempting to assume role
AWSServiceRoleForAutoScaling". AWS creates that role on first use, and it takes a minute to work.
Run `terraform apply` again.
