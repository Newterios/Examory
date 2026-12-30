---
paths:
  - "docker-compose*.yml"
  - "**/Dockerfile"
  - "gateway/**"
  - "deploy/**"
  - ".github/**"
  - "Makefile"
---

# Infrastructure

- Images are distroless or minimal, run as a normal user, read-only, without capabilities, with memory and process limits and a health check. Versions are pinned; third-party images by digest.
- GitHub Actions are pinned by commit, `permissions` is minimal, untrusted text never reaches a shell line, secrets are not available to forks. Run zizmor on workflow changes.
- Rate limits count accounts and tokens first. A whole class shares one campus IP address, so a limit by IP alone locks everybody out.
- Admin interfaces, databases and brokers are never published to the internet.
- In shared files (`docker-compose.yml`, `Makefile`, `ci.yml`, `nginx.conf`) add your own block and leave the others as they are.
- A deploy, a change of DNS or Cloudflare, and anything that costs money needs the user's yes.
- Expert help when needed, all in `.agents/library/devops/`: `docker-build-strategies`, `docker-compose-patterns`, `docker-destructive-guardrails` before any clean-up, `harden-github-actions`.
