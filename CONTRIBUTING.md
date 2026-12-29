# Contributing

Use the bug form for reproducible, non-sensitive problems and the feature form for proposals. Include the version or commit, OS and architecture, expected result, observed result and a minimal synthetic example. Mark native Windows x64 findings as experimental.

Keep vulnerability details private and follow [SECURITY.md](SECURITY.md). For abuse or harassment, use the [Code of Conduct](CODE_OF_CONDUCT.md).

## Documentation and packaging checks

From a source checkout with Node.js 22 and npm, run these offline checks without installing dependencies.

```sh
node --test test/public-docs.test.mjs
node --test --test-name-pattern="^npm archive contains" test/skill-plugin.test.mjs
```

Review both [English](README.md) and [Chinese](README.zh.md) pages at narrow and desktop widths, in light and dark modes. Check the image fallback and alt text. Preserve the [license](LICENSE) and [upstream notices](THIRD_PARTY_NOTICES.md), and document the source and redistribution terms for any new material.

## Pull requests

- Keep changes small. Explain any divergence from the upstream provider and keep integrations separate where possible.
- Use fictional data. Omit private paths, account details, raw logs and compiled binaries.
- State exactly which checks ran and what remains untested. For code changes, include relevant regression tests and run `npm test` in an isolated environment. Use a separate `bash -n` invocation per shell script.
- The [CI workflow](https://github.com/wscffaa/magpie-workbuddy-turing/actions/workflows/ci.yml) runs the Node.js 22 test suite on Ubuntu and Windows. It also checks native builds on macOS and Windows and parses PowerShell scripts with `pwsh`. A green run alone cannot establish compatibility with a particular desktop, Windows 11 build or Windows PowerShell 5.1.
