vault {
  address = "http://vault:8200"
  retry {
    num_retries = 5
  }
}

auto_auth {
  method "approle" {
    mount_path = "auth/approle"
    config = {
      role_id_file_path = "/agent/role-id"
      secret_id_file_path = "/agent/secret-id"
      remove_secret_id_file_after_reading = false
    }
  }
}

template {
  source = "/agent/templates/apisix-oidc.tpl"
  destination = "/agent/output/apisix-oidc.env"
}

template {
  source = "/agent/templates/keycloak-db.tpl"
  destination = "/agent/output/keycloak-db.env"
}

template {
  source = "/agent/templates/mongodb-creds.tpl"
  destination = "/agent/output/mongodb-creds.env"
}