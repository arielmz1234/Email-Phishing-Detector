resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = local.name }
}

# Public: for the load balancer and the NAT Gateway.
resource "aws_subnet" "public" {
  for_each          = local.zones
  vpc_id            = aws_vpc.main.id
  availability_zone = "eu-north-1${each.key}"
  cidr_block        = "10.0.${each.value}.0/24"
  tags              = { Name = "${local.name}-public-${each.key}" }
}

# Private: for our servers.
resource "aws_subnet" "servers" {
  for_each          = local.zones
  vpc_id            = aws_vpc.main.id
  availability_zone = "eu-north-1${each.key}"
  cidr_block        = "10.0.1${each.value}.0/24"
  tags              = { Name = "${local.name}-servers-${each.key}" }
}

# Private, and without any way to the internet: for the database.
resource "aws_subnet" "database" {
  for_each          = local.zones
  vpc_id            = aws_vpc.main.id
  availability_zone = "eu-north-1${each.key}"
  cidr_block        = "10.0.2${each.value}.0/24"
  tags              = { Name = "${local.name}-database-${each.key}" }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = local.name }
}

# This one line is what makes a subnet "public": everything unknown goes to the internet.
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
  tags = { Name = "${local.name}-public" }
}

resource "aws_route_table_association" "public" {
  for_each       = local.zones
  subnet_id      = aws_subnet.public[each.key].id
  route_table_id = aws_route_table.public.id
}

# The servers have no way out yet. The app project adds the NAT Gateway, because it costs money
# every hour.
resource "aws_route_table" "servers" {
  for_each = local.zones
  vpc_id   = aws_vpc.main.id
  tags     = { Name = "${local.name}-servers-${each.key}" }
}

resource "aws_route_table_association" "servers" {
  for_each       = local.zones
  subnet_id      = aws_subnet.servers[each.key].id
  route_table_id = aws_route_table.servers[each.key].id
}

# A free private road to S3. ECR keeps images there, so downloads don't pay for the NAT Gateway.
resource "aws_vpc_endpoint" "s3" {
  vpc_id          = aws_vpc.main.id
  service_name    = "com.amazonaws.eu-north-1.s3"
  route_table_ids = values(aws_route_table.servers)[*].id
  tags            = { Name = "${local.name}-s3" }
}
