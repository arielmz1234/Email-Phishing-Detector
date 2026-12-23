# What the app project needs to know about this one.
output "vpc_id" {
  value = aws_vpc.main.id
}

output "public_subnet_ids" {
  value = { for zone, subnet in aws_subnet.public : zone => subnet.id }
}

output "server_subnet_ids" {
  value = { for zone, subnet in aws_subnet.servers : zone => subnet.id }
}

output "server_route_table_ids" {
  value = { for zone, table in aws_route_table.servers : zone => table.id }
}

output "database" {
  value = {
    host              = aws_db_instance.main.address
    name              = aws_db_instance.main.db_name
    security_group_id = aws_security_group.database.id
    secret_arn        = aws_db_instance.main.master_user_secret[0].secret_arn # its address, not the password
  }
}

output "image_repository" {
  value = aws_ecr_repository.app.repository_url
}

output "alerts_topic_arn" {
  value = aws_sns_topic.alerts.arn
}
