# Changelog

## Unreleased

- Rename the unpublished npm candidate from `sun-trypane` to `trypane`; update public imports, consumer fixtures and artifact verification. The GitHub repository and deployed URLs retain their existing names.
- Select `sunsurfer` as the intended npm publishing account and license TryPane source under Apache-2.0, with the full license and notice retained in npm and current standalone runtime candidates. Upstream terms remain separate.
- Registry publication remains disabled pending account verification and release approval.

## 0.2.0-dev.0 (private candidate)

- Public ESM core, pane and adapter exports with TypeScript declarations and optional scoped styles.
- Runtime manifest provisioning CLI with asset integrity and explicit compatibility checks.
- JavaScript library capability guide and installed-package API/pane acceptance across 18 script, diagnostic and limit cases.
- Clean tarball installation and standalone JavaScript runtime consumption proof; registry publication remains disabled.

## 0.1.0

- Embeddable TypeScript pane with host-owned input, run status, cancellation, and result rendering.
- C# Regex adapter with a .NET 10 WebAssembly worker, first and all matches, numbered and named captures, and a 100-match result limit.
- Versioned static bundle with a source commit manifest, compiled JavaScript, TypeScript declarations, and worker assets.
- Verified in Chromium, including a mobile viewport and a host integration preview. Formal iPhone Safari validation was not performed.
