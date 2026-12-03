// Plugins a module brings (Superpowers, Context7) are installed once for the user and enabled in the project.
// `chosen` maps a plugin's name to the user's own id for it (installed from another marketplace) or to false (skip it).
// `installed`: the ids already installed for the user, which need no install command.
export function pluginPlan(ids, chosen, installed = new Set()) {
  const enabled = {};
  const commands = [];
  for (const catalogId of ids) {
    const id = chosen[catalogId.split("@")[0]] ?? catalogId;
    if (id === false) continue;
    enabled[id] = true;
    if (id === catalogId && !installed.has(id)) commands.push(`claude plugin install ${id} --scope user`);
  }
  return { enabled, commands };
}
