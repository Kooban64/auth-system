# MongoDB Policy
path "database/creds/mongodb-audit" {
  capabilities = ["read"]
}

path "secret/data/mongodb/*" {
  capabilities = ["read"]
}