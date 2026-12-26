resource "aws_lb" "main" {
  name                       = local.name
  load_balancer_type         = "application"
  security_groups            = [aws_security_group.load_balancer.id]
  subnets                    = values(local.foundation.public_subnet_ids)
  drop_invalid_header_fields = true
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app.arn
  }
}

# The Auto Scaling Group adds and removes the servers in this list.
resource "aws_lb_target_group" "app" {
  name                 = local.name
  vpc_id               = local.foundation.vpc_id
  port                 = 3000
  protocol             = "HTTP"
  deregistration_delay = 20 # seconds to finish open requests before a server leaves

  # A server that fails twice in a row gets no more requests.
  health_check {
    path                = "/health"
    interval            = 10
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 2
  }
}
