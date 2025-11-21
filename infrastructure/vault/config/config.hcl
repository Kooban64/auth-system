storage "file" {
  path = "/vault/data"
}

listener "tcp" {
  address     = "0.0.0.0:8200"
  tls_disable = "true"
}

api_addr = "http://0.0.0.0:8200"
cluster_addr = "http://0.0.0.0:8201"

ui = true

# Enable secrets engines
secrets {
  path "secret" {
    type = "kv"
    options = {
      version = "2"
    }
  }
}

secrets {
  path "database" {
    type = "database"
  }
}

secrets {
  path "pki" {
    type = "pki"
  }
}

secrets {
  path "transit" {
    type = "transit"
  }
}

# Enable audit logging
audit {
  type = "file"
  options = {
    file_path = "/vault/logs/audit.log"
  }
}

# Enable telemetry
telemetry {
  prometheus_retention_time = "30s"
  disable_hostname = true
}