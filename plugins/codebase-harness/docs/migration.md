# Migration from frontend-harness

**frontend-harness is the previous version of this plugin,** from before it supported Python and Node. It is now codebase-harness, in the marketplace `dvasyliev`. If you use frontend-harness, run these, in order (`<scope>` is the scope the plugin is installed in: `user`, `project` or `local`):

```bash
claude plugin uninstall frontend-harness@frontend-harness --scope <scope>
claude plugin marketplace remove frontend-harness
claude plugin marketplace add dvasyliev/claude-plugins
claude plugin install codebase-harness@dvasyliev --scope <scope>
```

Then, in `~/.claude/settings.json` and in the project's `.claude/settings.json`, replace the `enabledPlugins` key `frontend-harness@frontend-harness` with `codebase-harness@dvasyliev` (keep its `true` or `false` value). Last, run `/reload-plugins`, then `/codebase-harness:update`. The harness files already in the project stay and keep working.
