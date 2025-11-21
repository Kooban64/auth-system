MONGODB_ROOT_PASSWORD="{{ with secret "secret/data/mongodb/root" }}{{ .Data.data.password }}{{ end }}"
MONGODB_AUDIT_USER="{{ with secret "database/creds/mongodb-audit" }}{{ .Data.username }}{{ end }}"
MONGODB_AUDIT_PASSWORD="{{ with secret "database/creds/mongodb-audit" }}{{ .Data.password }}{{ end }}"