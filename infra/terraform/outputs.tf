output "namespace" {
  description = "Namespace that holds the DataSonar release"
  value       = kubernetes_namespace_v1.datasonar.metadata[0].name
}

output "release_name" {
  description = "Helm release name"
  value       = helm_release.datasonar.name
}

output "ingress_host" {
  description = "Ingress host name"
  value       = var.ingress_host
}

output "secret_name" {
  description = "Name of the Kubernetes secret with app credentials"
  value       = kubernetes_secret_v1.datasonar.metadata[0].name
}
