# 📙 Panini Constitution

## 🧱 Core Principles

### 🛡️ I. Safety First

Panini checks consumer repositories without modifying their files or exposing secrets and sensitive content in diagnostics. Treat checked repositories, configuration files, dictionaries and file patterns as untrusted input; validate paths and configuration, fail explicitly on invalid or missing inputs and never write outside the requested repository root. Diagnostic output MUST contain only what is needed to identify the issue.

### 🧩 II. Testable Seams

Configuration lookup, project-overlay merging, dictionary loading and the checker invocation MUST sit behind narrow boundaries that can be tested with isolated fixtures. The CLI, composite actions and reusable workflow MUST remain thin wrappers over the same shared implementation and preserve consistent exit codes. Tests MUST not depend on network access or the state of a developer workspace.

### ✅ III. Evidence Over Assertion (NON-NEGOTIABLE)

Every changed behaviour MUST include focused positive and negative tests, including missing configuration, invalid input and failure exit codes. Included executable packages MUST reach 100% statement coverage unless an explicit exclusion and rationale are recorded. Panini MUST check its own prose and release only after its repository checks pass; published release tags and dependency versions are immutable and verified.

### 📐 IV. Deterministic and Reversible Design

Configuration precedence MUST be deterministic: shared baseline, then project configuration, then invocation options. Diagnostics, rule ordering and exit statuses MUST be stable for identical inputs and pinned dependency versions. Panini MUST NOT modify consumer files automatically, and configuration or checker changes MUST be reviewable and reversible through pinned module releases.

### ⚙️ V. Technology and Platform Constraints

Panini uses pinned Bun 1.5 tooling, strict TypeScript and locked cspell dependencies with lifecycle install scripts disabled. Public module interfaces MUST remain usable by public and private consumers without copied scripts or configuration. Supported runtimes and dependency pins MUST be documented and verified by module checks.

### ♻️ VI. DRY (Don't Repeat Yourself)

The shared spelling baseline, dictionaries, configuration merge logic and checker implementation MUST each have one canonical home in Panini. Consumer repositories contain only project-specific terms, ignore paths and narrow overrides; they MUST NOT copy the shared baseline or checker scripts. Skills MUST reference Panini's documentation and checks rather than duplicating them.

### 🧭 VII. KISS (Keep It Simple and Straightforward)

Keep Panini focused on spelling, orthography and language correctness with a small CLI, predictable configuration and zero-configuration defaults. Do not add noisy grammar or style rules to the default baseline, and prefer native cspell behaviour over custom rule machinery. Additional checks require an explicit scope and clear maintenance owner.

### 🌱 VIII. YAGNI (You Aren't Gonna Need It)

Implement only the checks, configuration features and integration entry points required by reviewed module scope and consumer needs. Do not add speculative grammar engines, prose or redaction checks, output formats or extension points before a real requirement exists. Future ideas belong in module scope, tickets or specifications.

## ⚖️ Governance and Amendment Rules

This constitution governs how work is done in this repository; the module README and reviewed specifications govern required behaviour. Generic SDD, ticket, pull-request, style and quality-check procedures follow the organisation conventions in `geo-gaussian/sdd-template` and `geo-gaussian/.github`; they are not duplicated here.

Merge authority rests with the maintainer. Agents and automation MUST open a pull request and stop there: passing checks make a pull request ready for review, not complete. Agents MUST NOT merge, squash, rebase or otherwise land a pull request, and MUST NOT push to the default branch unless the maintainer explicitly authorises it.

Amendments MUST be proposed by pull request against `.specify/memory/constitution.md`, reviewed and ratified by the maintainer. Version numbers follow semantic versioning: MAJOR for a removed or redefined principle, MINOR for a new principle or materially expanded obligations, and PATCH for clarifications that change no obligation. Every pull request MUST state compliance with these principles and justify any deviation; unresolved violations block merge.

**Version**: 1.0.0 | **Ratified**: 2026-12-31 | **Last Amended**: 2026-12-31
