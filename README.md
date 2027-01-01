# 📙 Panini

This repository is the home for tools related to spell checking across the
other repositories. It is named after Pāṇini, the ancient Indian Sanskrit
grammarian and linguist.

## 🧩 Module Conventions

This repository is a geo-gaussian capability module. Consumer entry points,
versioning, configuration precedence, and release expectations follow the
[module conventions](https://github.com/geo-gaussian/.github/blob/main/MODULES.md).
Module principles are recorded in the
[constitution](./.specify/memory/constitution.md).

## 📖 Shared Baseline

`config/cspell.yaml` is the shared baseline for spelling checks across
geo-gaussian repositories. It configures British English, shared technical
dictionaries, common exclusions, repository-wide identifier rules and a shared
vocabulary file at `config/dictionaries/geo-gaussian.txt`.

Project-specific words and exceptions belong in a `cspell.config.yaml` file in
the consumer repository. Panini merges that file after the shared baseline;
auto-detects `cspell.config.yaml`, `cspell.config.yml`, `.cspell.yaml`,
`.cspell.yml` and the other standard cSpell names at the repository root; and
uses the same check implementation for the workflow and local CLI.

Typical project override:

```yaml
version: '0.2'
words:
  - projectterm
ignorePaths:
  - testdata/**
overrides:
  - filename: README.md
    ignoreRegExpList:
      - '/customidentifier/g'
```

A repository-specific terms dictionary is declared in the same project
configuration, for example:

```yaml
version: '0.2'
dictionaryDefinitions:
  - name: project-terms
    path: .cspell/project-terms.txt
    addWords: true
dictionaries:
  - project-terms
```

## 🎛️ Configuration Precedence and Suppressions

Panini applies configuration in this order:

1. the shared baseline shipped with the pinned Panini release;
2. the repository configuration found by auto-detection or passed with
   `--config`;
3. invocation options such as `--root` and positional file patterns.

Keep shared vocabulary in Panini and project-specific terms in the consumer
repository. Use `ignorePaths` for generated or ignored files, `overrides` for
scoped ignore expressions and inline cspell comments for narrow one-off
suppressions.

## 🚀 Local Usage

Install Bun 1.5.0 and Panini's locked dependencies, then link the package once
from a Panini checkout:

```sh
bun install --frozen-lockfile
bun link
```

The package `bin` entry exposes the `panini` command, which can then be run from
any repository:

```sh
panini check --root ../some-repository
```

The command uses Bun and Panini's locked cSpell dependency and shares the same
CLI, configuration merging and exit codes as the reusable workflow. An explicit
project configuration can be supplied with `--config <path>` relative to the
checked repository root. Run `panini check --help` for usage details. The
command can also be invoked directly from a checkout with
`bun src/cli.mts check --root ../some-repository`.

## 🎬 Composite Action

The step-level composite action is the preferred CI entry point. Check out the
consumer repository first, then call the action in an existing job:

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: geo-gaussian/panini/actions/spell-check@v0.4.0
    with:
      root: .
      config: cspell.config.yaml
```

`root` defaults to `.` relative to the GitHub workspace and `config` is optional;
when omitted, project configuration is auto-detected. The action sets up Bun,
installs Panini's pinned dependencies from the action release and runs the same
local CLI implementation and exit codes. It does not require a separate Panini
checkout. Pin an exact Panini release tag in the `uses:` reference. This
repository is public, so the action can be called from both public and private
consumer repositories.

## 🎛️ Reusable Workflow Compatibility

The reusable workflow remains available as a job-level compatibility entry
point:

```yaml
jobs:
  spelling:
    uses: geo-gaussian/panini/.github/workflows/check-spelling.yaml@v0.3.0
```

The reusable workflow checks out the exact Panini commit identified by
`job.workflow_repository` and `job.workflow_sha`, so no separate module ref
input is needed. Pin an exact Panini release tag in the `uses:` reference.
Consumers migrating to the step-level action should add a repository checkout
step and replace the job-level `uses:` with the action step; both entry points
share the same CLI implementation.

## 🧑‍🏫 Agent Skills

Panini publishes professor-style skills from `skills/<skill-name>/SKILL.md`
following the shared [module conventions](https://github.com/geo-gaussian/.github/blob/main/MODULES.md#-agent-skills).
The initial British English and Latin American Spanish skills are tracked in
[PAN-016](https://github.com/geo-gaussian/panini/issues/16). Consumer skills
install under `.agents/skills/panini-<skill-name>/`. The two language profiles
are mutually exclusive unless a consumer explicitly declares bilingual or
multilingual requirements and requests both.

## 🧪 Prose and Grammar Checks

`panini check` and the shared baseline intentionally cover spelling only.
Grammar, style or prose tools can be noisy and must not be added to the default
baseline. A future prose checker belongs in an explicit opt-in entry point that
reuses Panini's `--root` convention, configuration precedence and exit-code
behaviour; repositories that only want spelling remain unaffected.

## 🛠️ Development

This repository uses Bun 1.5 as its package manager and runtime. Dependency
lifecycle scripts are disabled by `trustedDependencies: []` in `package.json`
and `install.ignoreScripts` in `bunfig.toml`.

Install Bun 1.5.0, then run:

```sh
bun install --frozen-lockfile
bun run lint
bun run test
bun run test:coverage
```

`bun run lint` runs the Bun formatter check, the built-in code linter,
Panini's spelling check and `bun check --no-script` for type checking.
`bun run validate:actions` validates the composite action manifest and
exercises its command path; the full test suite includes the same checks.

Run `bun pm untrusted` to inspect dependency lifecycle scripts blocked during
installation.
