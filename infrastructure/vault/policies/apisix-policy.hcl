# APISIX Gateway Policy
path "secret/data/apisix/*" {
  capabilities = ["read"]
}

path "pki/cert/ca" {
  capabilities = ["read"]
}

path "pki/issue/internal" {
  capabilities = ["create", "update"]
}

path "transit/sign/jwt-key" {
  capabilities = ["create", "update"]
}

path "transit/verify/jwt-key" {
  capabilities = ["create", "update"]
}