# Lets the private servers reach the internet. Nobody outside can start a connection to them.
# Each zone has its own NAT Gateway. If a zone fails, the other one still has a way out, so its
# server can read the database password and send logs, and a new server can start there.
resource "aws_eip" "nat" {
  for_each = local.zones
  domain   = "vpc"
  tags     = { Name = "${local.name}-nat-${each.key}" }
}

resource "aws_nat_gateway" "main" {
  for_each      = local.zones
  allocation_id = aws_eip.nat[each.key].id
  subnet_id     = local.foundation.public_subnet_ids[each.key]
  tags          = { Name = "${local.name}-${each.key}" }
}

resource "aws_route" "out" {
  for_each               = local.zones
  route_table_id         = local.foundation.server_route_table_ids[each.key]
  destination_cidr_block = "0.0.0.0/0"
  nat_gateway_id         = aws_nat_gateway.main[each.key].id
}
