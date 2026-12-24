<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# UI check in a GPUI app

For an app built with `gpui`; skip this in any other Rust project. It adds to `ui-check.md`.

- Render inside the app instead of capturing the screen: turn on the `test-support` feature of `gpui` and `gpui_platform`, then `window.draw(cx).clear(cx)` and `window.render_to_image()`. It works with the screen locked.
- Drive the app to each state with `window.dispatch_event` and `dispatch_keystroke`.
- Menus and toasts are windows of their own: draw each one in `cx.windows()`, not only the main window.
- Run it with `HOME` set to a temporary folder.
