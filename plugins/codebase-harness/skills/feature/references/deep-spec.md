# Deep spec

For a big feature: find what it touches before the user does. Use it instead of `superpowers:brainstorming`, and write findings into the spec as you go.

1. **Look.** Run the app with test data and open the places on the list.
2. **Places.** Complete the list from the project's own routes, menus, commands and settings, one line per place, never several together. For each: is the feature shown there, and can the user act on it there? The default is yes; every "no" goes to step 9.
3. **Actions.** Something new that looks like an existing thing gets all its actions by default, with the same rule for a "no".
4. **Other features.** What happens when an existing feature, or one being built now, applies to the same thing?
5. **States.** None, one, many, the largest amount allowed, partly loaded, undone, after a restart.
6. **Use.** Walk through turning it on, using it, changing it and turning it off. Note what the user would want next and cannot do.
7. **Example.** If the user named another product or gave images, mark each thing it does: take, skip or ask.
8. **Second look.** Give a fresh subagent the request and the code, not your list, and ask what the feature touches. Add what you missed. Without subagents, repeat step 2.
9. **Limits.** In the spec, make a table of every "no", "not now" and "only" from the steps above, and of every decision in the request (the user may not know what it costs). One per line: the limit, what the user will see or miss because of it, and what lifting it takes.
10. **Ask** with `AskUserQuestion` once the table is written, in as many calls as it takes. First "Which of these limits should go?", with multiple choice: every line of the table the user would notice is an option with its consequence, and the ones you would lift are marked as recommended. Then the choices that change what the user sees and the code does not answer. Decide technical details yourself.
11. **Show** the table of limits in the chat, not only in the spec, and in a few lines: where the feature works, what depends on what, what you decided yourself, what is left for later. For a visible change, add a sketch. Wait for approval, and build only what is approved.
