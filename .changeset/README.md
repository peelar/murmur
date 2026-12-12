# Release notes

Run `pnpm changeset` for a user-visible change and select `@fonoteka/cli`. Use patch for fixes and documentation corrections, minor for new features, and major for incompatible changes. These private workspace packages ship as one self-host application; do not select internal packages.

Internal refactors, tests, CI, and contributor documentation that preserve application behavior may use the `skip changeset` PR label instead. Label changes rerun the PR check.

Merging changesets into `main` opens or updates **Release Fonoteka**. Review and merge that version PR after all changes for the release have landed. `pnpm run version` generates the changelog and synchronizes release versions; `pnpm check:version` rejects drift. GitHub's workflow token does not trigger PR workflows, so run CI on `changeset-release/main` with the CI workflow's manual trigger before merging a bot-created version PR.

Create and push `v<version>` at the merged version commit. The Release workflow checks the version, builds and tests, and creates a draft GitHub release with a Linux x64 archive and checksum. Inspect the artifacts before publishing. The package requires Linux x64 compatible with Ubuntu 24.04 and Node >=24.18.0. Extract it, set server configuration, then run `node fonoteka/dist/cli.js serve`. It includes production dependencies and the browser assets when available.

GitHub Actions must be allowed to create pull requests in repository settings. Nothing is published to npm, and releases do not deploy infrastructure.
