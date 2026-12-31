# Deep spec

For a big feature: find what it touches before the user does. Use it instead of `superpowers:brainstorming`, and write findings into the spec as you go. What the Spec section of the feature skill says about what the feature reuses applies here too.

1. **Look.** Run the app with test data and open the places on the list.
2. **Places.** Complete the list from the project's own routes, menus, commands and settings, one line per place, never several together. For each: is the feature shown there, and can the user act on it there? The default is yes; every "no" goes to step 11.
3. **Actions.** Something new that looks like an existing thing gets all its actions by default, with the same rule for a "no".
4. **Other features.** What happens when an existing feature, or one being built now, applies to the same thing?
5. **States.** None, one, many, the largest amount allowed, loading, partly loaded, failed, undone, after a restart.
6. **What outlives one action.** List everything the feature keeps or shows after the action that made it: a selection, a position, a count, a cache, a draft, a progress file, a message. Nothing kept: say so in one line. For each, write what must happen when:
   - the data under it changes: updated, deleted, or edited in two places at once;
   - a step fails, is refused, or answers after the user has moved on;
   - the work is interrupted and goes on: a restart, a lost connection, an expired session;
   - the same action starts again while the first still runs.

   Each one that could go wrong gets a test in the plan; the riskiest go into its Review Focus.
7. **What ends it.** For every wait, error and lock, name the event that clears it, and the time limit when it waits for another service. If only the user can clear it, say why.
8. **Use.** Walk through turning it on, using it, changing it and turning it off. Note what the user would want next and cannot do.
9. **Example.** If the user named another product or gave images, mark each thing it does: take, skip or ask.
10. **Second look.** Give a fresh subagent the request and the code, not your list, and ask what the feature touches. Add what you missed. Without subagents, repeat step 2.
11. **Limits.** In the spec, make a table of every "no", "not now" and "only" from the steps above, and of every decision in the request (the user may not know what it costs). One per line: the limit, what the user will see or miss because of it, and what lifting it takes.
12. **Ask** with `AskUserQuestion` once the table is written, in as many calls as it takes. First "Which of these limits should go?", with multiple choice: every line of the table the user would notice is an option with its consequence, and the ones you would lift are marked as recommended. Then the choices that change what the user sees and the code does not answer. Decide technical details yourself.
13. **Show** the table of limits in the chat, not only in the spec, and in a few lines: where the feature works, what depends on what, what you decided yourself, what is left for later. For a visible change, add a sketch. Wait for approval, and build only what is approved.
