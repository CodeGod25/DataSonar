# DataSonar Terraform

This stack deploys DataSonar to a Kubernetes cluster with the Helm chart in
`../helm/datasonar`.

## What it creates

- Namespace for the release
- Kubernetes secret `datasonar-secrets` with database, Redis, RabbitMQ, and JWT values
- Helm release `datasonar` with the application services and ingress

The chart does not deploy Postgres, MongoDB, Redis, Kafka, or RabbitMQ.
Use the manifests in `../k8s/base` or managed services for those.

## Usage

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
# edit terraform.tfvars and set jwt_secret and passwords
terraform init
terraform plan
terraform apply
```

Pass secrets as environment variables instead of files when you can:

```bash
export TF_VAR_jwt_secret="..."
export TF_VAR_postgres_password="..."
terraform apply
```

## Destroy

```bash
terraform destroy
```
