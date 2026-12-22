variable "database_copies_in_two_zones" {
  description = "Keep a standby copy of the database in the second zone (Multi-AZ). Costs double."
  type        = bool
  default     = true
}

resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = values(aws_subnet.database)[*].id
}

# No rules here, so nobody can connect. The app project lets in only our servers.
resource "aws_security_group" "database" {
  name        = "${local.name}-database"
  description = "PostgreSQL, reachable only from the app servers"
  vpc_id      = aws_vpc.main.id
  tags        = { Name = "${local.name}-database" }
}

resource "aws_db_instance" "main" {
  identifier     = local.name
  engine         = "postgres"
  engine_version = "17"
  instance_class = "db.t4g.micro"
  db_name        = "phishing"

  allocated_storage = 20 # GB, the smallest size
  storage_type      = "gp3"
  storage_encrypted = true

  # AWS makes up the password, keeps it in Secrets Manager and changes it every week.
  # We never see it, and it's in neither our code nor Terraform's notes.
  username                    = "phishing_admin"
  manage_master_user_password = true

  multi_az               = var.database_copies_in_two_zones
  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.database.id]
  publicly_accessible    = false

  backup_retention_period         = 1 # days
  enabled_cloudwatch_logs_exports = ["postgresql"]
  depends_on                      = [aws_cloudwatch_log_group.database]

  # Right for a demo that we delete at the end. A real product needs the opposite.
  skip_final_snapshot = true
  deletion_protection = false
  apply_immediately   = true
}

# Without this, AWS creates it by itself and keeps the logs forever.
resource "aws_cloudwatch_log_group" "database" {
  name              = "/aws/rds/instance/${local.name}/postgresql"
  retention_in_days = 7
}
