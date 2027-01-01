# 📙 Panini

This repository is the home for tools related to spell checking across the
other repositories. It is named after Pāṇini, the ancient Indian Sanskrit
grammarian and linguist.

## 🧩 Module Contract

This repository is a geo-gaussian capability module. Consumer entry points,
versioning, configuration precedence and release expectations follow the
[module conventions](https://github.com/geo-gaussian/.github/blob/main/MODULES.md).
Module principles are recorded in the [constitution](./.specify/memory/constitution.md).

[`module.yaml`](./module.yaml) declares the machine-readable contract:

```yaml
schema-version: 1
name: panini
actions:
  spell-check: actions/spell-check
local-command:
  name: panini
```

The composite action is the canonical CI entry point. The reusable workflow
remains available as a compatibility entry point for unconverted consumers and
is not part of the declarative module contract.

## 🔧 Configuration

Panini ships a shared baseline for British English, technical dictionaries,
common exclusions, repository-wide identifier rules and shared vocabulary.
Project-specific configuration belongs in the consumer repository.

### 📦 Consumer Declaration

Declare Panini in the root `project.yaml`:

```yaml
modules:
  panini:
    version: v0.5.0
    configuration:
      files:
        - panini.yaml
      settings:
        # Panini-owned settings
      spell-overrides:
        words:
          - projectterm
        ignore-paths:
          - testdata/**
        ignore-patterns:
          - '/customidentifier/g'
        dictionaries:
          chemistry: .panini/chemistry.txt
```

`configuration` is optional. `files` is an ordered list of Panini configuration
files relative to the repository root. `settings` holds Panini-owned options
and is validated strictly; Panini currently defines no module-specific settings,
so unknown keys are rejected. `spell-overrides` supports inline project
overrides with the same keys accepted by a `panini.yaml` file:

- `words`: additional accepted words.
- `ignore-paths`: paths or glob patterns excluded from checking.
- `ignore-patterns`: regular-expression patterns ignored in checked text.
- `dictionaries`: named vocabulary files relative to the repository root.

Large dictionaries and other Panini data files belong under `.panini/`. Panini
ignores `.panini/**` during checks and validates that dictionary and
configuration paths stay inside the repository.

### 📄 Configuration Files

A file-based configuration uses the same `settings` and `spell-overrides`
sections:

```yaml
# panini.yaml
settings:
  # Panini-owned settings

spell-overrides:
  words:
    - projectterm
  dictionaries:
    biology: .panini/biology.txt
  ignore-paths:
    - testdata/**
  ignore-patterns:
    - '/customidentifier/g'
```

When a repository declares `modules.panini.configuration` in `project.yaml`,
Panini loads the listed `files` in order and then applies the inline sections.
When there is no project declaration, Panini auto-detects `panini.yaml` at the
repository root. An explicit `--config` path or action `config` input is applied
as the final configuration overlay.

Configuration precedence is deterministic:

1. the shared baseline shipped with the pinned Panini release;
2. declared configuration files in order;
3. inline `project.yaml` configuration;
4. invocation inputs such as `--config`, `--root` and file patterns.

Mappings merge with later values winning. `words`, `ignore-paths` and
`ignore-patterns` combine in order, and `dictionaries` merge by name with later
definitions replacing earlier ones.

## 🚀 Local Usage

Install Bun 1.5.0 and Panini's locked dependencies, then link the package once
from a Panini checkout:

```sh
bun install --frozen-lockfile
bun link
```

The package `bin` entry exposes the `panini` command:

```sh
panini check --root ../some-repository
```

The command uses Bun and Panini's locked dependencies and shares the same CLI,
configuration handling and exit codes as the composite action. An explicit
configuration file can be supplied with `--config <path>` relative to the
checked repository root. Run `panini check --help` for usage details. The
command can also be invoked directly from a checkout with
`bun src/cli.mts check --root ../some-repository`.

## 🎬 Composite Action

The step-level composite action is the preferred CI entry point. Check out the
consumer repository first, then call the action in an existing job:

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: geo-gaussian/panini/actions/spell-check@v0.5.0
    with:
      root: .
      config: panini.yaml
```

`root` defaults to `.` relative to the GitHub workspace and `config` is optional;
when omitted, configuration is loaded from `project.yaml` or auto-detected from
`panini.yaml`. The action sets up Bun, installs Panini's pinned dependencies
from the action release and runs the same local CLI implementation and exit
codes. It does not require a separate Panini checkout. Pin an exact Panini
release tag in the `uses:` reference. This repository is public, so the action
can be called from both public and private consumer repositories.

## 🔁 Reusable Workflow Compatibility

The reusable workflow remains available as a job-level compatibility entry
point for existing consumers:

```yaml
jobs:
  spelling:
    uses: geo-gaussian/panini/.github/workflows/check-spelling.yaml@v0.5.0
```

The reusable workflow checks out the exact Panini commit identified by
`job.workflow_repository` and `job.workflow_sha`, so no separate module ref
input is needed. Pin an exact Panini release tag in the `uses:` reference.
Consumers should migrate to the step-level action; the reusable workflow shares
the same CLI implementation and adds no separate configuration.

## 🧑‍🏫 Agent Skills

Panini publishes professor-style skills from `skills/<skill-name>/SKILL.md`
following the shared [module conventions](https://github.com/geo-gaussian/.github/blob/main/MODULES.md#-agent-skills).
The initial British English and Latin American Spanish skills are tracked in
[PAN-016](https://github.com/geo-gaussian/panini/issues/16). Consumer skills
install under `.agents/skills/panini-<skill-name>/`. The two language profiles
are mutually exclusive unless a consumer explicitly declares bilingual or
multilingual requirements and requests both.

## 🧪 Prose and Grammar Checks

Panini checks spelling only. Grammar, style or prose tools can be noisy and
must not be added to the default baseline. A future prose checker belongs in an
explicit opt-in entry point that reuses Panini's `--root` convention,
configuration precedence and exit-code behaviour; repositories that only want
spelling remain unaffected.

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

`bun run lint` runs the Bun formatter check, the built-in code linter, Panini's
own spelling check and `bun check --no-script` for type checking.
`bun run validate:actions` validates the composite action manifest and
exercises its command path; the full test suite includes the same checks.

Run `bun pm untrusted` to inspect dependency lifecycle scripts blocked during
installation.
