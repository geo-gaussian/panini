# 🪶 Panini

This repository is the home for tools related to spell checking across the
other repositories. It is named after Pāṇini, the ancient Indian Sanskrit
grammarian and linguist.

## 🧩 Module Conventions

This repository is a geo-gaussian capability module. Consumer entry points,
versioning, configuration precedence, and release expectations follow the
[module conventions](https://github.com/geo-gaussian/.github/blob/main/MODULES.md).

## 🛠️ Development

This repository is trialling Bun 1.5 as its package manager while keeping
Node.js as the runtime. Dependency lifecycle scripts are disabled by
`trustedDependencies: []` in `package.json` and `install.ignoreScripts` in
`bunfig.toml`.

Install Node.js 24 or later and Bun 1.5.0, then run:

```sh
bun install --frozen-lockfile
bun run lint
bun run test
```

Run `bun pm untrusted` to inspect dependency lifecycle scripts blocked during
installation.
