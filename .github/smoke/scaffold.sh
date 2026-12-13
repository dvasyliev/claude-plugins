#!/usr/bin/env bash
# Writes the files a freshly created project of the given stacks has, so the harness's own checks have something real to
# check: a tsconfig, one source file per stack, a .gitignore, and a first commit (the checks diff against HEAD).
# Usage, in an empty git repository: scaffold.sh <stack>[,<stack>...]   (react, nextjs, node, python, electron)
set -euo pipefail
stacks=",$1,"
has() { [[ "$stacks" == *",$1,"* ]]; }
ignore="node_modules"

if has react; then
  ignore+=$'\ndist'
  mkdir -p src
  cat > tsconfig.json <<'J'
{"compilerOptions":{"target":"ES2022","module":"ESNext","moduleResolution":"bundler","jsx":"react-jsx","strict":true,"noEmit":true,"skipLibCheck":true,"lib":["ES2022","DOM"]},"include":["src"]}
J
  printf '<!doctype html>\n<html>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n' > index.html
  printf 'import { createRoot } from "react-dom/client";\n\ncreateRoot(document.getElementById("root")!).render(<h1>smoke</h1>);\n' > src/main.tsx
fi

if has nextjs; then
  ignore+=$'\n.next\nnext-env.d.ts'
  mkdir -p src/app
  # What create-next-app writes: every .ts, .tsx and .mts file is in the project (typed lint rules need that).
  cat > tsconfig.json <<'J'
{"compilerOptions":{"target":"ES2022","module":"ESNext","moduleResolution":"bundler","jsx":"react-jsx","strict":true,"noEmit":true,"skipLibCheck":true,"lib":["ES2022","DOM"],"plugins":[{"name":"next"}]},"include":["next-env.d.ts","**/*.ts","**/*.tsx","**/*.mts"],"exclude":["node_modules"]}
J
  printf 'export default function RootLayout({\n  children,\n}: {\n  children: React.ReactNode;\n}) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n' > src/app/layout.tsx
  printf 'export default function Page() {\n  return <h1>smoke</h1>;\n}\n' > src/app/page.tsx
fi

if has node; then
  mkdir -p src
  printf '{"compilerOptions":{"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","strict":true,"noEmit":true,"skipLibCheck":true,"types":["node"]},"include":["src"]}\n' > tsconfig.json
  printf 'import express from "express";\n\nconst app = express();\napp.get("/", (_req, res) => {\n  res.send("smoke");\n});\napp.listen(3000);\n' > src/index.ts
fi

if has electron; then
  mkdir -p desktop/src/main desktop/src/preload desktop/src/renderer
  cat > desktop/src/main/index.ts <<'J'
import { app, BrowserWindow } from "electron";
import { join } from "node:path";

app.whenReady().then(() => {
  const win = new BrowserWindow({
    webPreferences: { preload: join(__dirname, "../preload/index.js") },
  });
  win.loadURL(process.env.ELECTRON_RENDERER_URL ?? "about:blank");
});
J
  printf 'export {};\n' > desktop/src/preload/index.ts
  printf '<!doctype html>\n<html>\n  <head>\n    <meta http-equiv="Content-Security-Policy" content="default-src '"'"'self'"'"'" />\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="./main.tsx"></script>\n  </body>\n</html>\n' > desktop/src/renderer/index.html
  printf 'import { createRoot } from "react-dom/client";\n\ncreateRoot(document.getElementById("root")!).render(<h1>smoke</h1>);\n' > desktop/src/renderer/main.tsx
fi

if has python; then
  ignore+=$'\n.venv\n__pycache__'
  mkdir -p app/shared app/features/a app/features/b tests
  touch app/__init__.py app/shared/__init__.py app/features/__init__.py app/features/a/__init__.py app/features/b/__init__.py
  printf 'def add(a: int, b: int) -> int:\n    return a + b\n' > app/shared/math.py
  printf 'from app.shared.math import add\n\n\ndef total() -> int:\n    return add(1, 2)\n' > app/features/a/total.py
  # The contracts the setup skill proposes, which the import-linter module checks.
  cat > .importlinter <<'J'
[importlinter]
root_package = app

[importlinter:contract:shared-not-features]
name = Shared code never imports a feature
type = forbidden
source_modules =
    app.shared
forbidden_modules =
    app.features

[importlinter:contract:features-acyclic]
name = No cycles between features
type = acyclic_siblings
ancestors =
    app.features
J
  printf '[project]\nname = "smoke"\nversion = "0.1.0"\nrequires-python = ">=3.12"\n' > pyproject.toml
fi

# A Node project next to Python (loose scripts) has no tsconfig of its own yet.
if has python && has node; then
  mkdir -p scripts
  printf '{"compilerOptions":{"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","strict":true,"noEmit":true,"skipLibCheck":true,"types":["node"]},"include":["scripts"]}\n' > tsconfig.json
  printf 'process.stdout.write("smoke\\n");\n' > scripts/hello.ts
  rm -rf src
fi

printf '%s\n' "$ignore" > .gitignore
git add -A
git -c user.name=smoke -c user.email=smoke@example.com commit -qm "chore: new project"
