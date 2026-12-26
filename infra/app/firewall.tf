# CloudFront -> load balancer -> servers -> database. Each one accepts connections only from the one before it.

resource "aws_security_group" "load_balancer" {
  name        = "${local.name}-load-balancer"
  description = "The only public entrance"
  vpc_id      = local.foundation.vpc_id
  tags        = { Name = "${local.name}-load-balancer" }
}

resource "aws_security_group" "servers" {
  name        = "${local.name}-servers"
  description = "The app servers, reachable only from the load balancer"
  vpc_id      = local.foundation.vpc_id
  tags        = { Name = "${local.name}-servers" }
}

resource "aws_vpc_security_group_ingress_rule" "cloudfront_to_load_balancer" {
  security_group_id = aws_security_group.load_balancer.id
  prefix_list_id    = data.aws_ec2_managed_prefix_list.cloudfront.id
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}

resource "aws_vpc_security_group_egress_rule" "load_balancer_to_servers" {
  security_group_id            = aws_security_group.load_balancer.id
  referenced_security_group_id = aws_security_group.servers.id
  ip_protocol                  = "tcp"
  from_port                    = 3000
  to_port                      = 3000
}

resource "aws_vpc_security_group_ingress_rule" "load_balancer_to_servers" {
  security_group_id            = aws_security_group.servers.id
  referenced_security_group_id = aws_security_group.load_balancer.id
  ip_protocol                  = "tcp"
  from_port                    = 3000
  to_port                      = 3000
}

resource "aws_vpc_security_group_egress_rule" "servers_to_database" {
  security_group_id            = aws_security_group.servers.id
  referenced_security_group_id = local.foundation.database.security_group_id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}

resource "aws_vpc_security_group_ingress_rule" "servers_to_database" {
  security_group_id            = local.foundation.database.security_group_id
  referenced_security_group_id = aws_security_group.servers.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}

# For AWS's services (image, password, logs) and for the list of phishing sites. Port 443 only.
resource "aws_vpc_security_group_egress_rule" "servers_to_aws" {
  security_group_id = aws_security_group.servers.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}
