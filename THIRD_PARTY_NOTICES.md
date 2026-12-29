# Third-party notices

## Upstream software

This project adapts `@magpie-community/opencode-workbuddy-auth` from [magpie-community/plugins](https://github.com/magpie-community/plugins) (`packages/workbuddy`). The derived files are `index.mjs`, `opencode.mjs` and `opencode2.mjs`. The integration changes `index.mjs`. The two adapter files match both upstream versions.

| Source version | Project record | Upstream license at the published revision |
| --- | --- | --- |
| 0.2.91 | [Initial attribution](https://github.com/wscffaa/magpie-workbuddy-turing/blob/18b532cd94edec74b69a62580358395ddd52f569/THIRD_PARTY_NOTICES.md) | [MIT · f8350d4](https://github.com/magpie-community/plugins/blob/f8350d407943e4ce5fc2c49ff3f3b46a9006d26e/LICENSE) |
| 0.2.92 | [Upstream update](https://github.com/wscffaa/magpie-workbuddy-turing/blob/2c1365b9de17c8dc1d00c8938fbd4447aad22f10/CHANGELOG.md) | [MIT · bab2d78](https://github.com/magpie-community/plugins/blob/bab2d78ed4e94d31565ef9caf7a1a8e1387e3d4e/LICENSE) |

Both revisions carry the same MIT notice.

> Copyright (c) 2026 magpie-community contributors

The [MIT license](LICENSE) retains that notice, the package attribution and the existing credit to wscffaa for integration work. Include the copyright and permission notices with copies or substantial portions of the software. Keep this attribution with distributions.

## Visual materials

The light and dark platform diagrams in both languages are project documentation under the [MIT license](LICENSE). They use text and geometric shapes. Product names identify the platforms shown.

Existing icons, the interface screenshot, the header artwork and the social preview may contain third-party branding or interface elements. This repository makes no claim to third-party marks or interface artwork. Check the applicable rights before reusing those materials separately.

## Runtime-Only External Software (Not Bundled)

- **WorkBuddy Desktop** — proprietary software published by Tencent, **not** distributed, mirrored, or bundled by this repository. macOS, native Windows and WSL2 use an installed copy. Standalone Linux setup downloads the SDK from Tencent and verifies it locally.
- **CoreFoundation (`CoreFoundation.framework`)** — Apple macOS system framework linked dynamically on the user's machine during local compilation of `cfpump.node`.
- **Win32 User32** — Windows system library linked during local compilation of the optional `winpump.node` (`shim/winpump.c`); N-API symbols are resolved dynamically from the running Node host.
