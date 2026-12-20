locals {
  secrets = {
    DATABASE_URL                    = "postgresql://datasonar:${var.postgres_password}@postgres:5432/datasonar"
    MONGODB_URI                     = "mongodb://datasonar:${var.mongo_password}@mongodb:27017/datasonar?authSource=admin"
    INGESTION_TELEMETRY_MONGODB_URI = "mongodb://datasonar:${var.mongo_password}@mongodb:27017/datasonar?authSource=admin"
    REDIS_PASSWORD                  = var.redis_password
    RABBITMQ_URL                    = "amqp://datasonar:${var.rabbitmq_password}@rabbitmq:5672/datasonar"
    JWT_SECRET                      = var.jwt_secret
    POSTGRES_USER                   = "datasonar"
    POSTGRES_PASSWORD               = var.postgres_password
    POSTGRES_DB                     = "datasonar"
    MONGO_INITDB_ROOT_USERNAME      = "datasonar"
    MONGO_INITDB_ROOT_PASSWORD      = var.mongo_password
    RABBITMQ_DEFAULT_USER           = "datasonar"
    RABBITMQ_DEFAULT_PASS           = var.rabbitmq_password
  }

  service_values = {
    for name, replicas in var.replicas : name => {
      replicas = replicas
    }
  }

  scheme      = var.ingress_tls_enabled ? "https" : "http"
  ws_scheme   = var.ingress_tls_enabled ? "wss" : "ws"
  public_url  = "${local.scheme}://${var.ingress_host}"
  cors_origin = var.cors_origin != "" ? var.cors_origin : local.public_url
}

resource "kubernetes_namespace_v1" "datasonar" {
  metadata {
    name = var.namespace
    labels = {
      "app.kubernetes.io/part-of" = "datasonar"
      environment                 = var.environment
    }
  }
}

resource "kubernetes_secret_v1" "datasonar" {
  metadata {
    name      = "datasonar-secrets"
    namespace = kubernetes_namespace_v1.datasonar.metadata[0].name
    labels = {
      "app.kubernetes.io/part-of" = "datasonar"
    }
  }

  type = "Opaque"
  data = local.secrets
}

resource "helm_release" "datasonar" {
  name       = var.release_name
  namespace  = kubernetes_namespace_v1.datasonar.metadata[0].name
  chart      = var.helm_chart_path
  version    = null
  timeout    = 600
  wait       = false
  depends_on = [kubernetes_secret_v1.datasonar]

  values = [
    yamlencode({
      image = {
        tag = var.image_tag
      }
      ingress = {
        host = var.ingress_host
        tls = {
          enabled    = var.ingress_tls_enabled
          secretName = var.ingress_tls_secret
        }
      }
      secrets = {
        create = false
      }
      config = {
        CORS_ORIGIN                   = local.cors_origin
        FRONTEND_URL                  = local.public_url
        NEXT_PUBLIC_GATEWAY_API_URL   = "${local.public_url}/api/v1"
        NEXT_PUBLIC_INGESTION_API_URL = "${local.public_url}/api/v1"
        NEXT_PUBLIC_DASHBOARD_API_URL = "${local.public_url}/api"
        NEXT_PUBLIC_WS_URL            = "${local.ws_scheme}://${var.ingress_host}"
      }
      services = {
        for name, svc in local.service_values : name => {
          replicas = svc.replicas
        }
      }
    })
  ]
}
