# Contributing to W3GENT

Thanks for helping. Please open an issue to discuss a change before sending a large pull request.

## Before you send code

- Run `npm test` from the repository root. It runs the root, `worker/` and `web/` tests.
- Keep changes to the vendored browser runtime inside the patch scripts (`web/agent/patches/`). Never edit the copied runtime files directly.
- Never commit keys, passwords, `.env*` files or `worker/.dev.vars`.

## Contributor licence agreement

By sending a contribution (code, documentation or other material) to this repository, you agree that:

1. You wrote it, or you have the right to submit it, and it doesn't knowingly infringe anyone's rights.
2. You license it to the project owner under the Apache License, Version 2.0.
3. You also grant the project owner a perpetual, worldwide, non-exclusive, royalty-free, irrevocable right to use, modify and relicense your contribution, including under other licences such as the Functional Source License (FSL-1.1-Apache-2.0), as part of W3GENT.

Parts of the repository in `community/` stay under the Apache License, Version 2.0.
