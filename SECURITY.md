# Security Policy

We take security reports seriously. This document explains how to report a
vulnerability, what to expect, and what is in scope.

## Reporting a Vulnerability

- Please report suspected vulnerabilities **privately** using the repository's
  private vulnerability reporting (security advisory) channel rather than a
  public issue.
- Do not publish exploit details or open a public report until a fix or
  mitigation is available and a coordinated disclosure date is agreed.
- Include enough detail to reproduce the issue: affected version, environment,
  steps to reproduce, expected versus actual behavior, and any proof of concept
  (sanitized where possible).

## Response Timeline

| Stage | Target |
| --- | --- |
| Acknowledgement | within 48 hours |
| Initial assessment and severity | within 7 days |
| Fix or mitigation plan | communicated after assessment |
| Public disclosure | coordinated after a fix is released |

We will keep you informed of progress and credit reporters who wish to be named
once the issue is resolved.

## Scope

**In scope:** the code in `src/` of this package, including the tiered decay
rules, the PinPolicy contract and built-in policies, serialization, and search.

**Out of scope:**

- Custom `PinPolicy` implementations provided by integrators.
- Encryption and storage choices made in the layer above (this package does not
  manage encryption or keys).
- The host operating system, Node.js runtime, or third-party deployments.
- Reports requiring physical access or already-public, unpatched runtime flaws.

## Built-in Security Design

- **Fail-closed:** invalid input, contract violations, or internal errors are
  rejected rather than allowed by default.
- **Zero runtime dependencies:** only Node.js built-ins are used, reducing the
  supply-chain surface.
- **No network and no credentials:** the library does not make outbound
  connections and never holds access keys or tokens.
- **Input validation and deterministic behavior:** non-empty content, type
  checks, and idempotent time processing make results reproducible and auditable.
- **Auditable counts:** promotion, decay, pinning, and forgetting counts are
  exposed for compliance logging.

## Supported Versions

Security fixes are provided for the latest released minor version. When a
release is superseded, the prior stable version remains identifiable by its tag
and archive hash for rollback.
