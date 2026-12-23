variable "image_version" {
  description = "Which version of our image the servers run. It has to be in ECR already."
  type        = string
  default     = "1.0.5"
}

data "aws_ecr_repository" "app" {
  name = local.name
}

# Stops here with an error if the version was never uploaded.
data "aws_ecr_image" "app" {
  repository_name = local.name
  image_tag       = var.image_version
}

# The newest Amazon Linux.
data "aws_ssm_parameter" "linux" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

resource "aws_cloudwatch_log_group" "app" {
  name              = "/${local.name}/app"
  retention_in_days = 7
}

# The instructions for making a server.
resource "aws_launch_template" "server" {
  name          = local.name
  image_id      = data.aws_ssm_parameter.linux.insecure_value
  instance_type = "t3.micro"

  vpc_security_group_ids = [aws_security_group.servers.id]
  iam_instance_profile { arn = aws_iam_instance_profile.server.arn }

  # Runs once, when a new server starts.
  user_data = base64encode(templatefile("${path.module}/start-server.sh", {
    image         = "${data.aws_ecr_repository.app.repository_url}@${data.aws_ecr_image.app.image_digest}"
    registry      = split("/", data.aws_ecr_repository.app.repository_url)[0]
    log_group     = aws_cloudwatch_log_group.app.name
    database      = local.foundation.database
    report_memory = file("${path.module}/report-memory.sh")
  }))

  # The newer, safer way for a server to get its temporary keys. 2 steps: server, then container.
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  # Lets a server use its full CPU for a while and pay a little extra if it goes on for long.
  # With "standard" it gets only about 10%, and installing Docker took over 3 minutes.
  credit_specification { cpu_credits = "unlimited" }

  # Measure the CPU every minute. The free default is every 5 minutes, too slow for an alarm.
  monitoring { enabled = true }

  tag_specifications {
    resource_type = "instance"
    tags          = { Name = local.name, Project = local.name }
  }
}

# Keeps two to four servers running, spread over both zones, and replaces one that fails.
resource "aws_autoscaling_group" "servers" {
  name                = local.name
  min_size            = 2 # where it starts, and what's left when it's quiet
  max_size            = 4 # the most we're willing to pay for
  vpc_zone_identifier = values(local.foundation.server_subnet_ids)
  target_group_arns   = [aws_lb_target_group.app.arn]

  # Also replaces a server that is on but whose app doesn't answer.
  health_check_type         = "ELB"
  health_check_grace_period = 300 # seconds for a new server to install and start everything

  launch_template {
    id      = aws_launch_template.server.id
    version = aws_launch_template.server.latest_version
  }

  # A new version starts first, and only then an old server stops.
  instance_refresh {
    strategy = "Rolling"
    preferences {
      min_healthy_percentage = 100
      max_healthy_percentage = 150
      instance_warmup        = 30 # seconds to wait after a new server is healthy
    }
  }

  # A new server needs the way out and its permissions from the first second.
  depends_on = [aws_route.out, aws_iam_role_policy.server]
}

# Adds servers when they're busy, and removes them when it's quiet. AWS creates and watches the two
# alarms this needs. A busy group grows after about 3 minutes, and shrinks only after 15 quiet ones.
resource "aws_autoscaling_policy" "busy" {
  name                      = "keep-cpu-near-50"
  autoscaling_group_name    = aws_autoscaling_group.servers.name
  policy_type               = "TargetTrackingScaling"
  estimated_instance_warmup = 180 # a new server is busy installing, so its CPU doesn't count yet

  target_tracking_configuration {
    target_value = 50 # percent, the average of all the servers
    predefined_metric_specification { predefined_metric_type = "ASGAverageCPUUtilization" }
  }
}
