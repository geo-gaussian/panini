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

## 🎛️ Reusable Workflow

Consumers call the spelling workflow from a workflow job:

```yaml
jobs:
  spelling:
    uses: geo-gaussian/panini/.github/workflows/check-spelling.yaml@v0.3.0
```

The reusable workflow checks out the exact Panini commit identified by
`job.workflow_repository` and `job.workflow_sha`, so no separate module ref
input is needed. Pin an exact Panini release tag in the `uses:` reference. This
repository is public, so the workflow can be called from both public and
private consumer repositories.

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
```

`bun run lint` runs the Bun formatter check, the built-in code linter,
Panini's spelling check and `bun check --no-script` for type checking.

Run `bun pm untrusted` to inspect dependency lifecycle scripts blocked during
installation.
