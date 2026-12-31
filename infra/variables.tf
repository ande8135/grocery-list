variable "project_name" {
  description = "Prefix for resource names."
  type        = string
  default     = "grocery-list"
}

variable "aws_region" {
  description = "Region for the API, Lambda and DynamoDB. (CloudFront is global.)"
  type        = string
  default     = "us-east-1"
}

variable "cloudfront_price_class" {
  description = "CloudFront price class. PriceClass_100 = North America + Europe, the cheapest."
  type        = string
  default     = "PriceClass_100"
}

variable "api_throttle_rate_limit" {
  description = "Steady-state requests/second allowed through API Gateway. A cost/abuse backstop while the app is unauthenticated."
  type        = number
  default     = 20
}

variable "api_throttle_burst_limit" {
  description = "Burst requests allowed through API Gateway."
  type        = number
  default     = 40
}

variable "log_retention_days" {
  description = "CloudWatch log retention for the Lambdas."
  type        = number
  default     = 14
}

variable "custom_domain" {
  description = "Address for the site, e.g. \"groceries.example.com\" (one label below a domain that has a public Route 53 hosted zone in this account). Leave unset to use the cloudfront.net address."
  type        = string
  default     = null

  validation {
    # At least two labels before the TLD, so an apex domain can't be taken over by mistake.
    condition     = var.custom_domain == null || can(regex("^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.){2,}[a-z]{2,}$", var.custom_domain))
    error_message = "custom_domain must be a lowercase subdomain such as groceries.example.com, without https:// or a trailing slash."
  }
}

# ---------- Sign-in ----------
# Google and email + password are on by default. Leave a provider's id empty ("") to disable it.
# Redirect URI to register with each provider: see the `idp_redirect_uri` output.

variable "cognito_domain_prefix" {
  description = <<-EOT
    Prefix of the hosted sign-in domain: https://<prefix>.auth.<region>.amazoncognito.com
    Must be unique within the region. Choose it BEFORE the first apply and you can register the
    provider redirect URI (https://<prefix>.auth.<region>.amazoncognito.com/oauth2/idpresponse)
    up front. Leave empty to get "<project_name>-<random>".
  EOT
  type        = string
  default     = ""

  validation {
    condition     = var.cognito_domain_prefix == "" || can(regex("^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$", var.cognito_domain_prefix))
    error_message = "Use 1-63 lowercase letters, numbers and hyphens, not starting or ending with a hyphen."
  }

  validation {
    condition     = !can(regex("aws|amazon|cognito", var.cognito_domain_prefix))
    error_message = "Cognito doesn't allow \"aws\", \"amazon\" or \"cognito\" in the domain prefix."
  }
}

variable "allow_email_password" {
  description = "Let people register and sign in with an email address and password (Cognito verifies the email with a code)."
  type        = bool
  default     = true
}

variable "google_client_id" {
  description = "Google OAuth client ID (Google Cloud Console > Credentials > OAuth client, type Web)."
  type        = string
  default     = ""
}

variable "google_client_secret" {
  type      = string
  default   = ""
  sensitive = true
}

variable "apple_services_id" {
  description = "Apple Services ID (the identifier you enable Sign in with Apple on). Empty disables Apple."
  type        = string
  default     = ""
}

variable "apple_team_id" {
  type    = string
  default = ""
}

variable "apple_key_id" {
  description = "Key ID of the Sign in with Apple private key."
  type        = string
  default     = ""
}

variable "apple_private_key" {
  description = "Contents of the .p8 private key file."
  type        = string
  default     = ""
  sensitive   = true
}

variable "oidc_providers" {
  description = <<-EOT
    Any other OpenID Connect provider (Microsoft, Auth0, Okta, GitHub via a bridge, ...), keyed by a short name.
    Example: { Microsoft = { issuer = "https://login.microsoftonline.com/<tenant>/v2.0", client_id = "...", label = "Microsoft" } }
    Put each provider's secret in oidc_client_secrets under the same key.
  EOT
  type = map(object({
    issuer    = string
    client_id = string
    label     = optional(string)
  }))
  default = {}
}

variable "oidc_client_secrets" {
  type      = map(string)
  default   = {}
  sensitive = true
}

variable "allow_localhost_signin" {
  description = "Also allow http://localhost:5173 as a sign-in redirect, for local development against the real user pool."
  type        = bool
  default     = true
}
