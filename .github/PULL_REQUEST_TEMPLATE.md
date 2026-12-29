## Summary

<!-- Explain the change and the checks you ran. Keep vulnerability details private (SECURITY.md). For abuse, see CODE_OF_CONDUCT.md. -->

## Checks

- [ ] List results and untested platforms. For documentation changes, follow the offline checks in CONTRIBUTING.md. For code changes, include `npm test` results.
- [ ] Check each changed shell script separately with `bash -n`
- [ ] No proprietary `.node` binaries, credentials, tokens, or personal paths are included
- [ ] If modifying `index.mjs`, keep the diff against upstream `@magpie-community/opencode-workbuddy-auth` minimal and documented
