# AVL Network edge deployment

`cloudfront-waf.yml` creates two cache-safe CloudFront distributions and one
shared AWS WAF Web ACL. Dynamic site/API traffic is never cached. Only immutable
Next.js static assets use the managed optimized cache policy.

Prerequisites:

1. Request an ACM certificate in `us-east-1` for `aviation-lounge.com` and
   `api.aviation-lounge.com`.
2. Create dedicated direct-origin DNS records such as
   `origin-site.aviation-lounge.com` and
   `origin-api.aviation-lounge.com`, both pointing to the Lightsail instance.
   Then set `AVL_SITE_ORIGIN_ADDRESS` and `AVL_API_ORIGIN_ADDRESS` to those
   hostnames and recreate Caddy so it can obtain their origin certificates.
3. Store a random value of at least 32 bytes in the root-owned,
   mode-600 `/etc/avl-network/secrets/cloudfront_origin_verify` file. Initialize
   `/etc/avl-network/secrets/cloudfront_origin_verify_previous` as an exact copy.
   Supply the current value to the stack as `OriginVerifyHeaderValue`.
4. Deploy the stack in `us-east-1`, supplying that same secret as the
   `OriginVerifyHeaderValue` parameter. Also supply the regional domain name of
   the private, versioned S3 access-log bucket as
   `CloudFrontAccessLogBucketDomainName` and the ARN of the encrypted
   `aws-waf-logs-*` CloudWatch Logs group as `WebAclLogDestinationArn`.
5. Validate HTTPS, API mutation requests and `/ws` WebSocket upgrades through
   the generated CloudFront domains.
6. Set `AVL_EDGE_GUARD_ENABLED=true`, recreate Caddy, and verify direct origin
   requests are rejected while both CloudFront distributions remain healthy.
7. Replace the public site/API DNS records with the distribution targets only
   after validation. Keep the update/download host outside this cutover.

The WAF enables AWS IP reputation, known-bad-input, SQL injection and common
managed protections plus a per-IP rate rule. `SizeRestrictions_BODY` is excluded
because AVL Network separately enforces a 4 MiB edge limit and performs strict
image decoding/re-encoding; the managed rule would otherwise block legitimate
ticket images at a much smaller inspection threshold.

Do not place the origin verification secret in git, CloudFormation outputs,
application logs or browser-visible configuration.

For a zero-downtime rotation, write the new value to the `previous` slot first,
recreate Caddy, update both CloudFront distributions, and wait until both report
`Deployed`. Then copy the new value into the current slot, recreate Caddy, and
verify that the retired value returns `403` while the new value reaches the
origin. Finally leave both files containing the new value. The second slot is a
rotation window, not long-term acceptance of a retired credential.

The template deliberately redacts `Authorization`, `Cookie`,
`X-AVL-Origin-Verify` and `X-AVL-Client-Signature` from WAF logs. CloudFront
standard logs do not include cookies. Keep the CloudWatch log group retention
at 90 days and the access-log bucket lifecycle at 365 days; block all public
access and enable bucket versioning before deployment.

The two logging parameters are required so a stack update cannot silently
disable the logging configured on the live distributions. For an existing
manually configured deployment, verify the supplied destinations match the live
resources before updating the stack. Rollback consists of restoring the prior
stack revision; do not delete the log destinations until their retention period
has elapsed.
