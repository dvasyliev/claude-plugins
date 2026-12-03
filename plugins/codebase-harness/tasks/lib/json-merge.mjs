// JSON the modules add to the project's own files: objects by key, arrays by item.
// `unmerge` takes back what the previous run added (a value the project changed since stays),
// so what no module needs any more goes. `merge` keeps a value the project set differently:
// it is listed in `kept` and dropped from `add`, so it stays the project's.
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
export function merge(target, add, kept = [], at = "") {
  for (const [k, v] of Object.entries(add)) {
    if (Array.isArray(v)) target[k] = [...(target[k] ?? []), ...v.filter((x) => !(target[k] ?? []).some((y) => same(x, y)))];
    else if (isObject(v)) merge((target[k] ??= {}), v, kept, `${at}${k}.`);
    else if (k in target && !same(target[k], v)) {
      kept.push({ key: at + k, project: target[k], harness: v });
      delete add[k];
    } else target[k] = v;
  }
  return target;
}
// A harness JSON file the project edited: the harness change from `base` to `next` goes onto the project's value.
// Objects by key, lists of strings by item; any other value whole, and the project's wins when both changed it
// (its key goes to `conflicts`).
export function merge3(base, project, next, conflicts = [], at = "") {
  if (same(project, base)) return structuredClone(next);
  if (same(next, base) || same(project, next)) return project;
  if ([base, project, next].every(isObject)) {
    const out = { ...project };
    for (const k of new Set([...Object.keys(base), ...Object.keys(next)])) {
      const v = merge3(base[k], project[k], next[k], conflicts, `${at}${k}.`);
      if (v === undefined) delete out[k];
      else out[k] = v;
    }
    return out;
  }
  const strings = (a) => Array.isArray(a) && a.every((x) => typeof x === "string");
  if ([base, project, next].every(strings))
    return [...project.filter((x) => !base.includes(x) || next.includes(x)), ...next.filter((x) => !project.includes(x) && !base.includes(x))];
  conflicts.push(at.slice(0, -1));
  return project;
}
// What this run adds again (`keep`) stays where it is, so an update does not reorder the file.
export function unmerge(target, added, keep = {}) {
  for (const [k, v] of Object.entries(added)) {
    if (!(k in target)) continue;
    const kept = (x) => (keep[k] ?? []).some((y) => same(x, y));
    // An array still as the harness added it is replaced whole, so the new one keeps the harness order.
    if (Array.isArray(v) && same(target[k], v)) target[k] = structuredClone(keep[k] ?? []);
    else if (Array.isArray(v)) target[k] = target[k].filter((x) => !v.some((y) => same(x, y)) || kept(x));
    else if (isObject(v)) unmerge(target[k], v, keep[k] ?? {});
    else if (same(target[k], v) && !same(keep[k], v)) delete target[k];
    if (isObject(target[k]) || Array.isArray(target[k])) if (!Object.keys(target[k]).length) delete target[k];
  }
}
