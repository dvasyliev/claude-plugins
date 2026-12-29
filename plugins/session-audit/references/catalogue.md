# Problem catalogue

Each entry: the **signal** (a line of `measure.mjs`, or what to read when the script cannot see it), **why** it costs, the **fix** and where it goes, and **skip when** (cases that are not a problem). IDs match the script's signal lines. Before proposing a settings key, env variable or frontmatter field, check its name and effect in the current Claude Code docs: these change between versions.

Price a fix before proposing it. A change worth $5 a month is not worth a rule every session reads: it still goes to Minor, with that said.

## A. Start context (paid on every step of every session)

**A1. Big start context.** Signal: `A1`, first request of a session over 80k. Why: every step re-reads it from cache, and every compaction can free only what is above it. Fix: the parts below (A2–A6).

**A2. Long work in Claude Desktop.** Signal: `A2`, entry `claude-desktop`. Why: Desktop loads its own tools, connectors and system prompt (seen: 126k start against 70k in VS Code), so it compacts several times as often (seen: 44 compactions in one session). Fix: long sessions run in VS Code or the terminal, with Remote Control (`/rc`) for the phone; a line in the project's CLAUDE.md. Skip when: the session is short.

**A3. MCP servers or connectors that are loaded and not used, or not working.** Signal: `A3` (0 calls in the window, `needs auth`, `failed`). Why: their instructions and tool names sit in every session; a server waiting for auth also leaves rules about it that cannot run. Fix: turn the server off where it is not used (project `.mcp.json` / `enabledMcpjsonServers`, `permissions.deny` with `mcp__<server>__*`, `disableClaudeAiConnectors`, or the claude.ai connector settings for account connectors); authorize it, or remove the rule that relies on it. Skip when: another project needs an account-level connector; then disable it per project, not on claude.ai.

**A4. Large tool schemas never called.** Signal: `A4`, tools loaded in full (not deferred) with 0 calls (e.g. Artifact, Workflow, ScheduleWakeup, remote or simulator tools in Desktop). Fix: deny the tool by its bare name in `permissions.deny`, or its own switch (`enableArtifact: false`). Skip when: it is used in other projects; then deny it per project.

**A5. Skills listed and never invoked.** Signal: `A5` (a skill counts as used when the model called it or it was active on a step, which a `/name` command also sets). Why: the skill list has a fixed budget; unused descriptions crowd out the useful ones and cost tokens every step. Fix: `skillOverrides` (`"off"`, `"name-only"` or `"user-invocable-only"`) for skills no one invokes; turn off a whole plugin per project in `enabledPlugins`; hide or turn off skills synced from claude.ai. `skillOverrides` does not apply to plugin skills: for those, turn the plugin off where it is not used. Skip when: a skill is invoked by the user with `/name` only (keep it `user-invocable-only`).

**A6. CLAUDE.md and rules too long.** Signal: `A6`, memory files loaded in every session over ~4k tokens, largest first. Fix: move what one area needs into `.claude/rules/<topic>.md` with `paths:`, what one process needs into its skill, and mechanical rules into checks (E3). Skip when: the rule is used in most sessions.

**A7. Skill or plugin text paid on every step.** Signal: `A7`, cost while each skill was active, with output per $. Why: a loaded skill stays in context until compaction; a long process skill (plans, reviews) run in the main session multiplies its size by every later step. Fix: run the heavy part in a subagent or `context: fork`; cut the skill to what its steps read; turn off a plugin globally and enable it per project. Skip when: the skill does the work it is for (high output per $).

## B. Context during a session

**B1. Frequent compaction.** Signal: `B1`, 3+ compactions (with minutes spent and the cache rewritten after them), and `Cache rewrites: after compaction`. Why: each takes ~40–50 s, rewrites the cache, frees only what is above the start context, and loses mechanical state (open browser tabs, loaded tool schemas, whose uncommitted edit). Fix: one task or batch per session (`/clear` between tasks); move wide reading or long mechanical sub-jobs to subagents; cut the start context (A); a `SessionStart` hook with matcher `compact` that prints the mechanical state. Skip when: one compaction in a long task.

**B2. Working near the limit.** Signal: `B2` (over 30% of a session's cost at context >150k) and the `Shares` line. Why: every step pays for the whole context; a step at 190k costs ~3× one at 70k. Causes: auto-compact window set too high (`CLAUDE_CODE_AUTO_COMPACT_WINDOW`), a long session that should have been split. Fix: lower the window (seen: 500k → 200k dropped the mean step from ~190k to ~130k); `/compact` with a focus between phases; a new session per task. Skip when: a short burst at the end of a task.

**B3. Cache rewritten after a pause.** Signal: `B3` and `Cache rewrites: pauses`. Why: the prompt cache expires (subagents ~5 min, main session ~1 h); the first message after the pause writes the whole context again (seen: the 10 costliest messages of a month were all first messages after a pause over 1 h, $3–6 each at 350–600k). Typical in IDE sessions left open and resumed hours later. Fix: start a new session for a new task after a long pause instead of resuming; `/compact` before leaving a long session; `CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS` so an idle large session compacts before the cache is rewritten. Skip when: the context was small.

**B4. Model switches in the main session.** Signal: `B4` and `Cache rewrites: model switches`. Why: each model has its own cache, so a switch rewrites the context. Causes: `model:` in a skill's frontmatter, `/model` back and forth. Fix: run such skills with `context: fork` or as a subagent; switch the model at a session's start, not mid-task.

**B5. Big tool results.** Signal: `B5` (results over 20k chars, by tool) and `Tool results by tool`. Why: a result stays in context for every later step. Fix: read files by range, scripts that print counts and only failing rows, page snapshots to a file (`filePath`) instead of into context, `head`/filters on logs; for MCP, a lower `MAX_MCP_OUTPUT_TOKENS` only when results really exceed it. To see which Bash commands, Read paths, attachments or skill texts cost most over their whole stay in context (not only the big ones), run `measure.mjs --sources`.

**B6. The same file read again and again.** Signal: `B6` (the same file and offset; reading a big file range by range is not a repeat). Why: each read adds the file again (seen: 45% of all reads were repeats; one preferences file read 605 times in a month). Fix: split the big file so steps read only their part; an index the agent greps; keep the needed values in the plan or ledger. Skip when: the file changed between reads.

**B7. Images in the main session.** Signal: `B7` (Read of png/jpg, screenshots). Why: images are large and stay in the main context. Fix: a subagent on Sonnet looks and answers in text; a rule in CLAUDE.md.

**B8. Tool schemas loaded twice.** Signal: `B8`, the same ToolSearch query again (usually after a compaction). Fix: part of the compaction state hook (B1); minor alone.

**B9. Big one-shot responses.** Signal: `B9` and the `Shares` line (output in responses over 4k tokens). Why: output costs 5× input, and a long wrong answer is caught late. Fix: write long files in parts with checks between; skip when the output is a deliverable the author asked for.

## C. The main session's own steps

**C1. Many small reads on the main model.** Signal: `C1`, 150+ grep/sed/cat/Read steps, with the share on Opus. Why: each step costs the whole context (seen: ~$0.065 a step at 142k; 5,900 small reads ≈ $380 in a week). Fix: batch reads into one command; give wide searches to an `Explore` agent; delegate code plans to implementer subagents on Sonnet; `/model sonnet` for long mechanical stretches; Sonnet as the main model in projects where Opus judgment is not needed.

**C2. Long sessions.** Signal: `C2`, 400+ steps or 8+ active hours, with the number of author messages. Read `--prompts`: several unrelated tasks in one session is the usual cause. Fix: one course, feature or batch per session; a handoff file or plan ledger for continuity.

**C3. Main model doing mechanical work.** Read: what the costliest stretches of C1/C2 sessions were doing (`--prompts`). If it was following a plan, re-running checks or moving files, the fix is a subagent on Sonnet or a script, not more rules.

## D. Subagents

**D1. general-purpose where an own agent fits.** Signal: `D1` and its median start context against the project's own agents (seen: 54–59k against 8–46k). Fix: a project agent with only the tools and rules the job needs; `Explore` for read-only searches; `CLAUDE_CODE_SUBAGENT_MODEL=sonnet` for the default model.

**D2. Agents on Opus.** Signal: `D2`, by type, with the model asked for. Compare `asked:` with the `model:` in the agent's frontmatter: when they differ, the caller (an orchestrator agent, a skill's Agent call) overrides the frontmatter, and the fix goes into that caller, not the agent file. Fix: Sonnet for writers, uploaders, collectors; Opus only where judgment pays (seen: a second review still found FAIL in 31% of labs). Skip when: the project's instructions keep that agent on Opus on purpose; say so in one line.

**D3. Agents for tiny jobs.** Signal: `D3`, 3 steps or fewer. Why: an agent's start costs its whole base context (seen: 61k tokens for a one-call check, 60k for one docs question). Fix: do one- or two-call checks in the main session.

**D4. Many agents of one type in one session.** Signal: `D4`. Why: each reloads the same rules (seen: one item per agent $0.26, five per agent $0.11). Fix: give one agent 2–5 items of the same kind; batch reviews of adjacent tasks. Skip when: the items are big (a whole video, a whole lab) or the saving is a few dollars a month.

**D5. Outlier agent runs.** Signal: `D5`, over 3× the median steps of their type and over 50 steps, or compacting inside. Read the agent's description: repeated work (re-trying a page, re-reading the same rules) means a missing script or rule; a job too big for one agent means split it. Fix: a script for the repeated part; a turn limit; split the job.

**D6. A job that should be split into subagents, or merged back.** Read: a main session with C1 + B1 that spent long stretches on one separable sub-job (a code plan, a batch of uploads) should hand it to subagents; a session with many D3/D4 agents doing what one agent or the main session could do should merge them.

**D7. Subagents most of a session's cost.** Signal: `D7`, subagents over 40% of a session's cost (sessions of $5+). Read the agent types in `--prompts`: a review or fix loop that never converges, or one agent per tiny item, is the usual cause. Fix: D4 (batch items), D5 (a turn limit or a script for the repeated part), fewer review rounds. Skip when: an orchestrator does the work through agents by design and their median cost is normal for their type.

**D8. Much rework.** Signal: `--agents`, a type's rework share 30%+ of its cost. Why: every repeat pays the agent's whole base context again, and a FAIL usually costs a writer run plus a review run. Fix: read the FAIL reports of the top rework tasks and move what the reviewer keeps finding into the writer's instructions or a check the writer runs before it hands back. Skip when: the repeats were asked for (a new requirement, a changed source), or the key matching merged different tasks.

**D9. Low first pass.** Signal: `--agents`, first pass under 60% over 5+ tasks. Why: the reviewer's work is wasted when the writer could have known; rounds above 1.5 multiply it. Fix: as D8; when the FAILs disagree with the writer's rules, fix the reviewer's rules instead. Skip when: the reviewer is meant to be strict on a first draft and the cost of rounds is small.

## E. Instructions that should be scripts

**E1. Scripts written anew each time.** Signal: `E1`, inline `python -`/`node -e`/heredoc scripts per session; `--scripts <id>` prints their first lines. Look for the same purpose across sessions (reading the same JSON, the same API call, the same page script). Fix: one script in the skill's `scripts/` (or a `make` target), and the skill step names it. Skip when: the calls paste one ready script of the project into the browser (the same first lines in `--scripts`): that is one script, not new code.

**E2. The same commands over and over.** Signal: `E2`, command shapes used 15+ times in 2+ sessions. A sequence always run together (sync, then check, then upload) belongs in one command.

**E3. Rules a check could enforce.** Read: author corrections (group I) and repeated tool errors (F1) about format, naming, paths, forbidden calls. Fix: a linter rule, a check script or a hook instead of prose; remove the prose.

**E4. Browser work done by clicking or snapshots.** Signal: `E4`, 30+ page snapshots in a session, and large `take_snapshot`/`evaluate_script` results. Fix: an API call, or one page script that does the whole step and returns only the needed values; snapshots to a file.

**E5. Mechanical steps written as prose in a skill.** Read: the skills in A7 and the steps the sessions spent most calls on. Counting, comparing, renaming, checking every item are script jobs; the skill keeps only the judgment.

## F. Friction and reliability

**F1. Tool errors and retries.** Signal: `F1`. Read a few errors: a command that fails the same way across sessions needs a fixed script or a rule at that step.

**F2. Permission prompts and denials.** Signal: `F2`, calls refused by a permission rule, the auto-mode classifier or a hook, or rejected by the user. A user's rejection is often a correction: read it as I5. Fix: an allowlist for safe read-only commands (the `fewer-permission-prompts` skill), never loosening rules about deleting or publishing.

**F3. Slow or blocking hooks.** Signal: `F3`, Stop-hook minutes and blocks. Why: a Stop hook that re-runs full checks, or blocks on someone else's red test, adds minutes and an extra turn to every reply. Fix: skip when nothing changed or the code already passed; block once per set of failures; run only affected tests.

**F4. Author corrections.** Moved to the `issues` group: see group I.

**F5. Waiting by polling.** Signal: `F5`, `sleep` and wait loops. Fix: background runs with completion notices, a monitor tool, or one script that waits.

**F6. Hooks that inject text and change nothing.** Signal: `F6`, a hook (event, name, command, start of its text) that put text into the context 50+ times in the period, with fires, ~tokens and sessions; sorted by tokens. Blocks and denials are not counted (F2, F3). Why: every fire adds the text to the context, where it is re-sent on every later step until compaction; a hint Claude never acts on is pure cost. Read: run `--hook <text>` (a part of the hook's name, command or text) for up to 5 fires spread over the period: the injected text and the very next step (text, tool calls). Did the step follow the hint (a different tool, a shorter command, a question to the author), or would it be the same without it? The script does not judge; the same step in all samples means the hook is ignored. Fix: if never acted on, remove it, shorten it, or fire it only where it is meant for (a narrower matcher, a condition in the script, once per session); turn it into a block when the thing must not happen. Skip when: the text is what Claude needs at that moment (a rule for this exact tool, a one-time session setup) and the samples show it is followed.

## I. Issues (the `issues` group: mistakes the author had to catch)

Source: `measure.mjs --issues`, read by batch subagents (see the `issues` skill). Every item names a session id and the quoted message. Levels: Critical, Important, Minor, set as in the `issues` skill. Skip when: the author changed their mind or gave a new requirement (a re-run they asked for is not a mistake).

**I1. Correction.** The author says the agent did something wrong or not as wanted ("no, ...", "I said ...", "why did you ..."). Fix: one sentence in the skill, agent or rule at the step where it applies; a check or hook when a tool can enforce it (E3).

**I2. Repeated instruction.** The same thing said 2+ times, in one session or several ("don't ...", "always ..."), even without "fix it". Always Critical. Fix: the rule goes where the agent reads it at that step (the skill or agent file, not a long CLAUDE.md), and a check when possible.

**I3. Broken existing rule.** The agent did what a rule in CLAUDE.md, `.claude/rules/`, a skill or an agent file forbids, or skipped what it requires. Critical only when it also did real harm or cost (see the `issues` skill), else Important. Two causes, find which: the rule is not where the agent reads it at that step (move it), or it is too long or buried (shorten it, or make a check or hook).

**I4. The agent repeats its own mistake.** The same failing command, the same rejected approach or the same tool error 2+ times in a session (`error N×:` lines, repeated rejections), with no author message about it. Fix: a fixed script or one sentence at that step.

**I5. User rejection.** A tool call the user rejected (`REJECTED` lines), with their reason when given. The reason is a correction: read it as I1/I2. A rejection with no reason: read the author's next message; in a session another agent started, it may be that agent's interrupt, not the author's. A call refused by a rule or hook is not a user rejection: say so, and ask whether the rule or the agent is wrong (F2).

**I6. Damage.** The mistake broke, deleted or published something, or wasted a paid step. Always Critical, even when said once. Fix: a check or hook before the action, or a confirmation step.

Format, language, style and wording corrections are Minor.

## J. Manual work (the `babysit` group: what the author did by hand)

Source: `measure.mjs --issues`, read as [reading.md](reading.md) says. Every item names a session id and the quoted message. Skip when: the message carried something only the author knew, or was the author's own decision: what runs next, or a prompt for another session.

**J1. Nudge.** "continue", "what's up?", "is it done?" where the agent could have gone on or reported by itself. Fix: the step that stops names what comes next; a background run reports on completion; an allow rule when the call that waited is read-only.

**J2. Approval that is always yes.** An `ASKED:` line, or "ok, do it", with the same answer every time. Fix: the agent does it and names it in one line ("do not ask about this"). Never for something irreversible, paid beyond the plan, publishing, deleting or taste.

**J3. The same request or explanation in different sessions.** Fix: a rule or skill step where the agent reads it.

**J4. Steps the author dictates one by one, every time.** Fix: a skill or a script for the sequence.

**J5. A check the author does for the agent** (looks at the result, runs the command, reports the error). Fix: a check the agent runs before it says done.

## G. One run (the run that just finished in this conversation)

**G1. Missing or weak verification.** Something reported done turned out wrong, or only a sample was checked. Fix: a check step covering every item, with its expected result.

**G2. Serial work that could run in parallel, or parallel work that collided** (a shared browser, the same files, the same course order).

**G3. Steps redone.** The same action on the same item more than once: find why (a missing state, a flaky page) and fix that.

Do not propose: loosening rules on deleting, publishing or permissions (except an allow rule for a read-only call the author always approved); edits to vendored or third-party skills (propose them upstream); generic advice without a concrete edit.
