// .vscode/settings.json from the editor module, which VS Code, Cursor and Windsurf read. The `editor` answer picks the parts:
// `nest` groups config files under their parent file in the file tree, `hide` hides cache folders from it.
// `hide` also stops the editor watching those paths (files.exclude alone only hides them): each glob and its contents, plus `watchExclude`.
export function editorSettings({ nest = {}, hide = [], watchExclude = [] } = {}, parts) {
  const watched = [...new Set([...hide.flatMap((glob) => [glob, `${glob}/**`]), ...watchExclude])];
  return {
    ...(parts.includes("nest") && {
      "explorer.fileNesting.enabled": true,
      "explorer.fileNesting.expand": false,
      "explorer.fileNesting.patterns": Object.fromEntries(Object.entries(nest).map(([parent, children]) => [parent, children.join(", ")])),
    }),
    ...(parts.includes("hide") && { "files.exclude": Object.fromEntries(hide.map((glob) => [glob, true])) }),
    ...(parts.includes("hide") && { "files.watcherExclude": Object.fromEntries(watched.map((glob) => [glob, true])) }),
  };
}
