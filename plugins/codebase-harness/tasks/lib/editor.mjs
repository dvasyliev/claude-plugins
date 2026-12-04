// .vscode/settings.json from the editor module, which VS Code, Cursor and Windsurf read. The `editor` answer picks the parts:
// `nest` groups config files under their parent file in the file tree, `hide` hides cache folders from it.
export function editorSettings({ nest = {}, hide = [] } = {}, parts) {
  return {
    ...(parts.includes("nest") && {
      "explorer.fileNesting.enabled": true,
      "explorer.fileNesting.expand": false,
      "explorer.fileNesting.patterns": Object.fromEntries(Object.entries(nest).map(([parent, children]) => [parent, children.join(", ")])),
    }),
    ...(parts.includes("hide") && { "files.exclude": Object.fromEntries(hide.map((glob) => [glob, true])) }),
  };
}
