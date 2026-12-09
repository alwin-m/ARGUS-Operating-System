# ADR-0002: Capability Registry ("No Fake UI") and Scope Guard Enforcement

- **Status:** Accepted (Stage 2)
- **Date:** 2026-12-01

## Context

Security dashboards frequently decay into mock UIs with placeholder buttons or wrappers that bypass target authorisation checks. We need hard technical guardrails making both impossible by construction.

## Decisions

1. **Capability Registry Contract:**
   - Every UI module and external tool requires a JSON manifest (`docs/specs/capability-manifest.schema.json`) specifying exact dependencies and a runnable, non-destructive `self_test`.
   - The UI queries the Registry at startup and renders controls as active **only** when status is `AVAILABLE`. Missing dependencies display an explicit diagnostic card.
2. **Scope Guard Contract:**
   - Every capability declares `network_mode`: `PASSIVE_LOCAL`, `PASSIVE_PUBLIC`, or `ACTIVE_TARGET`.
   - `ACTIVE_TARGET` invocations are rejected unless an active Case holds a valid, non-expired matching entry in `authorised_scopes` and the global Network Mode is `AUTHORISED_ACTIVE`.
   - All tools run via `execve` `argv` arrays inside `bubblewrap` (`bwrap`), with `PASSIVE_LOCAL` forced offline via `--unshare-net`.

## Consequences

- Adding a new UI feature takes slightly more upfront boilerplate (manifest + self-test + scope classification), which directly prevents unverified or dead UI controls from entering the codebase.
