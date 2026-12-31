# 🪶 Panini

This repository is the home for tools related to spell checking across the
other repositories. It is named after Pāṇini, the ancient Indian Sanskrit
grammarian and linguist.

## 🧩 Module Conventions

This repository is a geo-gaussian capability module. Consumer entry points,
versioning, configuration precedence, and release expectations follow the
[module conventions](https://github.com/geo-gaussian/.github/blob/main/MODULES.md).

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
    uses: geo-gaussian/panini/.github/workflows/check-spelling.yaml@v0.2.0
```

The reusable workflow checks out the exact Panini commit identified by
`job.workflow_repository` and `job.workflow_sha`, so no separate module ref
input is needed. Pin an exact Panini release tag in the `uses:` reference.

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
