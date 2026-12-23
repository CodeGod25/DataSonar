variable "kubeconfig_path" {
  description = "Path to the kubeconfig file"
  type        = string
  default     = "~/.kube/config"
}

variable "kube_context" {
  description = "kubeconfig context to use. Null uses the current context."
  type        = string
  default     = null
}

variable "namespace" {
  description = "Kubernetes namespace for DataSonar"
  type        = string
  default     = "datasonar"
}

variable "environment" {
  description = "Environment label (dev, staging, prod)"
  type        = string
  default     = "dev"
}

variable "release_name" {
  description = "Helm release name"
  type        = string
  default     = "datasonar"
}

variable "helm_chart_path" {
  description = "Path to the DataSonar Helm chart"
  type        = string
  default     = "../helm/datasonar"
}

variable "image_tag" {
  description = "Container image tag for all DataSonar services. Use a fixed tag, not latest."
  type        = string
  default     = "1.0.4"

  validation {
    condition     = var.image_tag != "latest"
    error_message = "Set image_tag to a fixed tag, not latest."
  }
}

variable "ingress_host" {
  description = "Ingress host name. Use your real domain for staging and prod."
  type        = string
  default     = "datasonar.local"
}

variable "ingress_tls_enabled" {
  description = "Enable TLS on the Ingress. Requires a TLS Secret in the namespace."
  type        = bool
  default     = false
}

variable "ingress_tls_secret" {
  description = "Name of the TLS Secret used when ingress_tls_enabled is true"
  type        = string
  default     = "datasonar-tls"
}

variable "cors_origin" {
  description = "Allowed CORS origin for the gateway and dashboard API. Empty derives it from ingress_host."
  type        = string
  default     = ""
}

variable "replicas" {
  description = "Replica count per service"
  type        = map(number)
  default = {
    gateway          = 1
    dashboard-api    = 1
    ingestion        = 1
    quality-engine   = 1
    anomaly-detector = 1
    alert-service    = 1
    frontend         = 1
  }
}

variable "jwt_secret" {
  description = "JWT signing secret for the gateway"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.jwt_secret) >= 16 && var.jwt_secret != "change-me-in-production"
    error_message = "Set jwt_secret to a strong value (at least 16 characters, not a placeholder)."
  }
}

variable "postgres_password" {
  description = "PostgreSQL password"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.postgres_password) >= 16 && var.postgres_password != "datasonar_secret"
    error_message = "Set postgres_password to a strong value (at least 16 characters, not a placeholder)."
  }
}

variable "mongo_password" {
  description = "MongoDB root password"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.mongo_password) >= 16 && var.mongo_password != "datasonar_secret"
    error_message = "Set mongo_password to a strong value (at least 16 characters, not a placeholder)."
  }
}

variable "redis_password" {
  description = "Redis password"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.redis_password) >= 16 && var.redis_password != "datasonar_secret"
    error_message = "Set redis_password to a strong value (at least 16 characters, not a placeholder)."
  }
}

variable "rabbitmq_password" {
  description = "RabbitMQ password"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.rabbitmq_password) >= 16 && var.rabbitmq_password != "datasonar_secret"
    error_message = "Set rabbitmq_password to a strong value (at least 16 characters, not a placeholder)."
  }
}
