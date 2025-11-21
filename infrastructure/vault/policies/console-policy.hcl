# Console Policy
path "secret/data/console/*" {
  capabilities = ["read"]
}

path "secret/data/workflow-sync/*" {
  capabilities = ["read"]
}