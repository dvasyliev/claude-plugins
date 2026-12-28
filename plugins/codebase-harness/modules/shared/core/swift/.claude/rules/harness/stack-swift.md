<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Stack: Swift

- **Install:** nothing; the build fetches packages
- **One test:** with `swift-test`, `bash .claude/checks/swift-check.sh test` and `-only-testing:<target>/<suite>` (an Xcode project) or `--filter <name>` (a package)
- **Lint rules:** `.swift-format`, when the project has one
- **Version:** `MARKETING_VERSION` in the Xcode project, an `.xcconfig` or `project.yml`; a package has only its git tags
- **License:** only the `LICENSE` file
