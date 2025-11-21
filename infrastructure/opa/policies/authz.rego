package authz

import future.keywords.in
import future.keywords.if

default allow := false

# Allow health checks
allow if {
  input.http_method == "GET"
  input.uri == "/healthz"
}

# Allow authenticated users with sufficient KYC tier
allow if {
  input.request.authenticated == true
  input.request.kyc_level >= input.route.required_kyc
}

# Allow super-admin full access
allow if {
  input.request.authenticated == true
  "super-admin" in input.request.roles
}

# Allow tenant-admin access within their tenant
allow if {
  input.request.authenticated == true
  "tenant-admin" in input.request.roles
  input.request.tenant_id == input.route.tenant_id
}

# Allow compliance-analyst access to compliance endpoints
allow if {
  input.request.authenticated == true
  "compliance-analyst" in input.request.roles
  startswith(input.uri, "/api/compliance")
}

# Device trust and geo fencing checks
allow if {
  input.request.authenticated == true
  input.request.device_trust_score >= 70
  input.request.geo_zone in ["allowed", "trusted"]
  input.request.kyc_level >= input.route.required_kyc
  not is_suspicious_activity(input)
}

# Enhanced KYC tier requirements
allow if {
  input.request.authenticated == true
  input.request.kyc_level >= 2  # Require at least ID verification
  input.http_method in ["POST", "PUT", "DELETE"]
  input.request.device_trust_score >= 80
}

# Geo fencing for high-risk operations
allow if {
  input.request.authenticated == true
  input.request.kyc_level >= 3  # Enhanced due diligence
  input.request.geo_zone == "trusted"
  input.request.device_trust_score >= 90
  input.route.sensitivity == "high"
}

# MFA requirement for privileged operations
allow if {
  input.request.authenticated == true
  input.request.mfa_verified == true
  input.route.requires_mfa == true
}

# Deny with detailed messages
deny[msg] if {
  not allow
  msg := get_deny_message(input)
}

get_deny_message(input) := msg if {
  not input.request.authenticated
  msg := "Authentication required"
}

get_deny_message(input) := msg if {
  input.request.authenticated
  input.request.kyc_level < input.route.required_kyc
  msg := sprintf("Insufficient KYC level. Required: %d, Current: %d", [input.route.required_kyc, input.request.kyc_level])
}

get_deny_message(input) := msg if {
  input.request.authenticated
  input.request.device_trust_score < 70
  msg := sprintf("Device trust score too low: %d", [input.request.device_trust_score])
}

get_deny_message(input) := msg if {
  input.request.authenticated
  not (input.request.geo_zone in ["allowed", "trusted"])
  msg := sprintf("Access denied from geo zone: %s", [input.request.geo_zone])
}

get_deny_message(input) := msg if {
  input.request.authenticated
  input.route.requires_mfa == true
  not input.request.mfa_verified
  msg := "MFA verification required for this operation"
}

get_deny_message(input) := msg if {
  input.request.authenticated
  is_suspicious_activity(input)
  msg := "Suspicious activity detected"
}

get_deny_message(input) := msg if {
  msg := "Access denied"
}

is_suspicious_activity(input) if {
  input.request.anomaly_score > 0.8
}

is_suspicious_activity(input) if {
  input.request.login_attempts > 5
  input.request.time_window_minutes < 10
}

is_suspicious_activity(input) if {
  input.request.device_fingerprint_changed == true
  input.request.kyc_level < 2
}
