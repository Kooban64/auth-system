# Keycloak Policy
path "secret/data/keycloak/*" {
  capabilities = ["read"]
}

path "database/creds/keycloak" {
  capabilities = ["read"]
}

path "transit/sign/jwt-key" {
  capabilities = ["create", "update"]
}