# Release

JellyChat release assets are built, tested, packaged, and published by GitHub Actions. The operator does not build or upload the ZIP locally.

## Version Formats

- **Release version**: `MAJOR.MINOR.PATCH`, for example `2.1.2`. Used by the Git tag, GitHub Release, ZIP name, and frontend package metadata.
- **Plugin version**: `MAJOR.MINOR.PATCH.0`, for example `2.1.2.0`. Used by the assembly, `build.yaml`, and `manifest.json`.

## 1. Run the Release Workflow

From GitHub:

1. Open **Actions** → **🚀 Release** → **Run workflow**.
2. Select `main`.
3. Enter the three-part `version` without `v`, such as `2.1.2`.
4. Enter a concise user-facing `changelog`. It is the one paragraph the Jellyfin catalog shows, and the summary at the top of the GitHub Release notes.
5. Enable `prerelease` only when required.
6. Run the workflow.

The workflow validates its inputs and checks that the tag does not already exist. It then:

- updates `Directory.Build.props`, `build.yaml`, `web-src/package.json`, and `web-src/package-lock.json` from the workflow inputs;
- uses the changelog input for `build.yaml` and the new `manifest.json` version entry;
- copies `overview` and `description` from `build.yaml` into `manifest.json`, so the catalog text follows `build.yaml`;
- writes the GitHub Release notes, titled `vX.Y.Z`, as described below;
- builds and verifies the frontend assets;
- runs the .NET release tests;
- publishes and ZIPs the plugin on a GitHub-hosted runner;
- computes the ZIP MD5 checksum;
- creates a draft GitHub Release and uploads the ZIP;
- opens the `automation/update-manifest-<plugin-version>` PR;
- publishes the release after that PR exists.

Only one release workflow can run at a time.

## Release Notes

The workflow writes the notes from the pull requests merged into `main` since the previous release. A stable release compares with the previous stable release, and a prerelease compares with the release just before it. The changelog input comes first, then how to install or update, then one line per pull request, so write PR titles for people running JellyChat.

| PR | Section |
| --- | --- |
| `feat(area): …` | ✨ New features |
| `perf(area): …` | 🏎️ Performance |
| `fix(area): …` | 🐛 Bug fixes |
| `security` label | 🔒 Security |
| `docs: …` | 📖 Documentation, folded |
| Opened by Renovate or Dependabot | 📦 Dependencies, folded |
| `chore`, `ci`, `build`, `test`, `refactor`, no type, or the areas `ci`, `deps`, `release` and `tooling` | 🧹 Maintenance, folded |

Lines are sorted by area and end with the PR number and its author. Performance and Bug fixes fold when they have more than 15 lines. `release:` metadata PRs are left out. The notes end with ❤️ Contributors and a Full changelog link. After publication, edit the notes to add a picture of the biggest change, and say who should update when it matters.

## 2. Merge the Release Metadata PR

1. Wait for the generated PR checks to pass.
2. Confirm the version files and `manifest.json` entry use the expected version, release URL, checksum, and changelog.
3. Merge the PR.
4. Verify the raw `main` manifest includes the new version.

The plugin catalog has no test versions. Once this PR is merged, every server gets the new version, also when it is marked as a prerelease. For a test version, leave the PR open and install the ZIP by hand. When it is good, clear the prerelease mark and merge the PR.

`RELEASE_PR_TOKEN` is optional. When it is absent, the workflow uses `GITHUB_TOKEN`, and GitHub may require a maintainer to approve the generated PR checks.

## Failure Recovery

- Failures before draft creation leave no tag or release.
- Failures after draft creation leave a non-public draft. A draft has no tag until it is published. Inspect the failed step, delete the draft from the GitHub Releases UI, then rerun the workflow.
- Published `v*` tags are protected by a ruleset and cannot be moved or deleted.
- Existing public releases and tags are never overwritten; use a new patch version instead.

## Local Validation

Local validation is optional because the release workflow repeats it on a clean runner:

```bash
cd web-src
npm ci
npm run build
cd ..
node --test scripts/release-notes.test.mjs
dotnet test --solution Jellyfin.Plugin.JellyChat.sln -c Release
git diff --check
```
