---
paths:
  - ".claude/skills/**"
  - ".claude/agents/**"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Skills and subagents

Before creating, changing or splitting a skill or a subagent, fetch the full current page from the Claude Code docs (WebFetch or `curl -sL`; each page is plain markdown). Read whole pages, not Context7 snippets: snippets drop rows of the frontmatter tables and the limits, such as the 1024 characters of a skill's description. Never guess a frontmatter field or how a skill or subagent is invoked.

| Page | When |
| --- | --- |
| https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices.md | A skill: writing it, patterns, frontmatter, the checklist before sharing |
| https://code.claude.com/docs/en/skills.md | A skill in Claude Code: frontmatter fields, invocation, permissions, `skillOverrides` |
| https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview.md | A skill: loading levels, files, security |
| https://code.claude.com/docs/en/sub-agents.md | A subagent: frontmatter, scopes, models, tools, permissions |
| https://code.claude.com/docs/en/agents.md | Choosing between subagents, agent teams and workflows |
| https://code.claude.com/docs/en/agent-teams.md | Agent teams |

Any other Claude Code page (hooks, settings, plugins): https://code.claude.com/docs/llms.txt lists them all.

The Anthropic guide comes first. Use `superpowers:writing-skills` only when an agent breaks a rule that is already written, or when the user asks for it.

## Structure

- Group instructions under headings and bullets, never in dense paragraphs.
- One step, one action, in the order they are done.
- Put the condition or the goal before the action: "If X: do Y".
- Show a choice between three or more options as a table.
- Keep one instruction (a list item, a paragraph, a table cell) under 500 characters. The `format-lint-file.sh` hook checks the ones you touch.
- Give a new rule its own item, never a sentence inside an existing one.
- Give a process with many dependent steps a checklist.

## Splitting into files

- `SKILL.md` holds what every run needs: the steps, and which file to read when.
- Move a part needed only in some cases (one mode, one platform, a long reference) to its own file.
- Link each file from `SKILL.md` with the condition: "For a new course: read `new-course.md`". A file reached only through another file may be read in part.
- Keep a file under 20,000 characters, about 5,000 tokens. The hook asks to split a longer one that grows.

## No contradictions

- Before you add a rule, search the skill's folder, the rules and `CLAUDE.md` for the same topic.
- If a rule on it exists: rewrite that one. Never add a second one that says something else.
- Write each rule in one place and link to it from the others.
- After a restructure, compare with the old text: every rule is still there once.

## Review of a new one

After creating a skill or a subagent, before its first use:

1. Run the `codebase-harness:skill-reviewer` agent once, with `SKILL: <path>`.
2. Fix every "must fix" and check the fixes yourself.

Never run it after a later edit.
