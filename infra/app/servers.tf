variable "image_version" {
  description = "The version of the app's image. It has to be in ECR already."
  type        = string
  default     = "1.0.9"
}

data "aws_ecr_repository" "app" {
  name = local.name
}

# Fails early if this version was never uploaded.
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

resource "aws_launch_template" "server" {
  name          = local.name
  image_id      = data.aws_ssm_parameter.linux.insecure_value
  instance_type = "t3.micro"

  vpc_security_group_ids = [aws_security_group.servers.id]
  iam_instance_profile { arn = aws_iam_instance_profile.server.arn }

  user_data = base64encode(templatefile("${path.module}/start-server.sh", {
    image         = "${data.aws_ecr_repository.app.repository_url}@${data.aws_ecr_image.app.image_digest}"
    registry      = split("/", data.aws_ecr_repository.app.repository_url)[0]
    log_group     = aws_cloudwatch_log_group.app.name
    database      = local.foundation.database
    report_memory = file("${path.module}/report-memory.sh")
  }))

  # IMDSv2 only. Two hops, because the app asks for its keys from inside a container.
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  # Full CPU when needed, for a small extra cost. With "standard", installing Docker took over 3 minutes.
  credit_specification { cpu_credits = "unlimited" }

  # CPU numbers every minute. The free default is every 5 minutes, which is too slow for an alarm.
  monitoring { enabled = true }

  tag_specifications {
    resource_type = "instance"
    tags          = { Name = local.name, Project = local.name }
  }
}

# Keeps two servers running, one in each zone, and replaces one that fails.
resource "aws_autoscaling_group" "servers" {
  name                = local.name
  min_size            = 2
  desired_capacity    = 2
  max_size            = 3 # room for a new server during an update, nothing else adds one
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

  # A new server needs the internet and its permissions as soon as it starts.
  depends_on = [aws_route.out, aws_iam_role_policy.server]
}
