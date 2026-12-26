# Lets the private servers reach the internet. Nobody outside can start a connection to them.
variable "nat_in_every_zone" {
  description = "One NAT Gateway per zone. Safer if a zone fails, but costs double."
  type        = bool
  default     = false
}

locals {
  nat_zones = var.nat_in_every_zone ? local.zones : toset(["a"])
}

resource "aws_eip" "nat" {
  for_each = local.nat_zones
  domain   = "vpc"
  tags     = { Name = "${local.name}-nat-${each.key}" }
}

resource "aws_nat_gateway" "main" {
  for_each      = local.nat_zones
  allocation_id = aws_eip.nat[each.key].id
  subnet_id     = local.foundation.public_subnet_ids[each.key]
  tags          = { Name = "${local.name}-${each.key}" }
}

resource "aws_route" "out" {
  for_each               = local.zones
  route_table_id         = local.foundation.server_route_table_ids[each.key]
  destination_cidr_block = "0.0.0.0/0"
  nat_gateway_id         = aws_nat_gateway.main[var.nat_in_every_zone ? each.key : "a"].id
}
