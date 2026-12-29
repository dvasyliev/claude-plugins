import { readJson } from "./io.mjs";
import { same } from "./json-merge.mjs";

// The .mcp.json servers the project runs its own way: a key the harness sets has another value than the one it wrote last
// (`previous`), or than the one it brings now when it wrote none. They are taken out of both, so nothing is merged into
// them or taken back. Returns their names.
export function takeOwnServers(add, previous, notes) {
  let project;
  try {
    project = readJson(".mcp.json", {}).mcpServers ?? {};
  } catch {
    return [];
  }
  const written = previous.merged[".mcp.json"]?.mcpServers ?? {};
  const own = Object.keys(project).filter((name) => {
    // A harness.json from before `merged` names the server but not its values.
    if (!(name in written) && (!(name in add) || previous.mcp.includes(name))) return false;
    const harness = { ...add[name], ...written[name] };
    return Object.entries(harness).some(
      ([key, value]) => key in project[name] && !same(project[name][key], value) && !same(project[name][key], add[name]?.[key]),
    );
  });
  for (const name of own) {
    if (name in add) notes.push(`.mcp.json: the project's own ${name} server stays; the harness one is ${JSON.stringify(add[name])}`);
    delete add[name];
    delete written[name];
  }
  return own;
}
