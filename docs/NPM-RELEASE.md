# npm release preparation

The owner selected these release settings on December 4, 2026:

| Setting | Selected value | State |
| --- | --- | --- |
| npm package | `trypane` (unscoped) | Applied to package/lockfile, public imports, fixtures and candidate artifact verification. |
| npm publishing account | `sunsurfer` | Intended account recorded; authenticated account/control is not yet verified. |
| Source license | Apache-2.0 | Complete root LICENSE and NOTICE retained in npm and current standalone execution runtime candidates. |
| Candidate version | `0.2.0-dev.0` | Development version retained; stable release version/tag still needs review. |
| Publication | Disabled (`private: true`) | No registry publication or release automation has been authorized by these metadata decisions. |

The repository remains `sunstriker2009/sun-trypane`. Existing Pages/Sites URLs, runtime protocols, artifact provenance and historical tags retain their existing identities. npm ownership is established by registry permissions and publication, not the package's `author` field. The metadata records `sunsurfer` as author; it does not transfer GitHub ownership or prove access to an npm account.

A public registry read for `trypane` returned E404 during preparation. That is an observation, not a reservation or guarantee that publication will be permitted. Before a release, the publisher must authenticate through npm's supported flow and verify `npm whoami --registry=https://registry.npmjs.org` returns exactly `sunsurfer`. Verify name availability and existing owner permissions again immediately before publishing. Keep credentials out of GitHub source, logs and package contents. Account setup/publication is a later release step.

## Migration from the unpublished candidate

Replace imports from `sun-trypane` or `sun-trypane/...` with `trypane` or the same `trypane/...` subpath. Exports and runtime protocols are unchanged. The tarball is now `trypane-0.2.0-dev.0.tgz`. Remove the old file dependency/install and install the new tested tarball with scripts disabled:

```sh
npm uninstall sun-trypane
npm install --ignore-scripts /absolute/path/trypane-0.2.0-dev.0.tgz
```

Rebuild the consumer and run the installed API/pane checks. The package name change does not rename the GitHub repository, independently hosted runtime origins, manifest bundle IDs or the provisioning CLI (`trypane-runtime-manifest`). Old retained artifacts remain evidence for the candidate that produced them; rebuild and retain new evidence for a release using the renamed package. The historic v0.1.0 Regex bundle uses its original source-pinned integration instructions.

## Remaining release work

1. Review the exact language/environment claims in [consumer acceptance](CONSUMER-ACCEPTANCE.md). Browser Go remains unsupported; local JavaScript remains a prototype. C# browser numeric parsing compiles but fails at invocation on the existing hosted runtime; resolve it or explicitly retain that limitation in release claims. Chromium/Linux evidence does not certify Safari/phones/other hosts. Python's isolated browser runtime is separately provisioned and has not had a new HTTPS deployment acceptance.
2. Review runtime distribution, upstream licenses/notices, pinned compiler/SDK provenance and durable availability of matching runtime archives. Apache-2.0 applies to TryPane source, not a replacement license for dependencies or a blanket approval of third-party redistribution. Existing candidate artifact retention is not permanent release hosting.
3. Select the stable SemVer version, finalize changelog and migration documentation, and build a fresh package/runtime set. Require repository validation and all-language local suites plus complete consumer aggregates from the exact release source; compare package SHA-256, source and version across browser/local evidence. Preserve the tested bytes.
4. Verify the publishing account/name and review the proposed publication method and permissions. Obtain explicit approval for npm publication/release automation before enabling it or removing the private guard. Metadata/licensing approval does not authorize publishing, credentials changes or new hosting.
5. After approved publication, verify actual registry metadata, package integrity, LICENSE/NOTICE contents and clean registry installation with API/pane and separately provisioned matching runtimes. Record the immutable version, source, package digest, runtime artifacts and validation evidence before closing M47.

The existing [GitHub Regex release guide](operations/RELEASE.md) describes v0.1.0 assets. It is not an npm publishing workflow. No new publishing workflow or deployment is introduced by this preparation.

The [standalone local CsvHelper candidate](https://github.com/sunstriker2009/sun-trypane/blob/main/docs/CSHARP-CSVHELPER-CANDIDATE.md) has its own archive and clean-consumer check. It stays opt-in and does not change the registry publication gates or the package-free default.

The [local C# handoff rehearsal](https://github.com/sunstriker2009/sun-trypane/blob/main/docs/CSHARP-RELEASE-HANDOFF.md) tests packaged instructions and both images in a fresh consumer. It uses the private development tarball. A stable version, pinned SDK image provenance, durable runtime artifact distribution, and the full release validation in step 3 remain separate from this C# rehearsal.
