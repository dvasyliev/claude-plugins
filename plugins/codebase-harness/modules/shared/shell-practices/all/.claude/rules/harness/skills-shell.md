---
paths:
  - "**/*.{sh,bash}"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Skills (shell)

Invoke `bash-defensive-patterns` before writing or changing a shell script. These come before it:

- Keep the script's shebang and style. In an `sh` script use only POSIX syntax: no `[[ ]]`, arrays or `local`.
- macOS ships Bash 3.2. A script that may run there uses no `mapfile` or `readarray`, no associative arrays (`declare -A`), no `${x,,}`, and expands an array that may be empty under `set -u` as `${a[@]+"${a[@]}"}`. Its `sed`, `date`, `stat` and `readlink` are the BSD ones.
- Match the size of the script: no logging, dry-run mode or argument parser that the task did not ask for.
- After the change run `bash -n <file>` (`sh -n` for an `sh` script), and `shellcheck <file>` when it is installed; fix what it says about your lines only.
