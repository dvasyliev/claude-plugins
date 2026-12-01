import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

export * from "@playwright/test";

// A click that lands before React has taken over a control does nothing, and
// React can take over a page late: server-rendered parts (each streamed
// Suspense block on its own) hydrate after the load event. So every page load
// waits until React has props on every control. The hidden server action id
// inputs are React's own and never get props.
const allHydrated = () =>
  [
    ...document.querySelectorAll(
      "a[href], button, input:not([type=hidden]), select, textarea, [tabindex]",
    ),
  ].every((el) => Object.keys(el).some((k) => k.startsWith("__reactProps$")));

const thenHydrated =
  <A extends unknown[], R>(page: Page, load: (...args: A) => Promise<R>) =>
  async (...args: A) => {
    const response = await load(...args);
    await page.waitForFunction(allHydrated);
    return response;
  };

// Checks the page as it is now for accessibility problems (WCAG 2.1 A and AA).
// Call it once a menu or dialog a test opens is on screen. The focus guards
// that Floating UI and Base UI put around a popup are skipped: they hold focus
// only for a moment and must be aria-hidden, which axe takes for a problem
// (floating-ui/floating-ui#2758). Embeds from other sites (a video player, say)
// are skipped too: their markup is not the app's to fix.
/** @public Kept for specs that open menus or dialogs, even while none does. */
export const expectAccessible = async (page: Page) => {
  const { origin } = new URL(page.url());
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("[data-floating-ui-focus-guard]")
    .exclude("[data-base-ui-focus-guard]")
    .exclude(`iframe[src^="http"]:not([src^="${origin}"])`)
    .analyze();
  expect(axe.violations).toEqual([]);
};

// Every kind of page a test opens is checked, once per worker: the same page
// with other ids or filters has the same markup. The ids in the path become
// ":id", the query is left out.
const checked = new Set<string>();
const thenAccessible =
  <A extends unknown[], R>(page: Page, load: (...args: A) => Promise<R>) =>
  async (...args: A) => {
    const response = await load(...args);
    const kind = new URL(page.url()).pathname.replace(/\/\d+(?=\/|$)/g, "/:id");
    if (!checked.has(kind)) {
      await expectAccessible(page);
      checked.add(kind);
    }
    return response;
  };

// Images and embeds from other sites (a CDN, a video player): no test looks at
// them, and loading them only slows the pages down. Images get an empty 1×1
// picture, embeds an empty page. Vercel's analytics scripts exist only on
// Vercel, so they get an empty script instead of a 404.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const stubMedia = (page: Page, baseURL: string | undefined) =>
  page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (/^\/_vercel\/(speed-)?insights\//.test(url.pathname))
      return route.fulfill({ contentType: "text/javascript", body: "" });
    if (!baseURL || url.origin === new URL(baseURL).origin)
      return route.fallback();
    if (request.resourceType() === "image")
      return route.fulfill({ contentType: "image/png", body: PIXEL });
    if (
      request.resourceType() === "document" &&
      request.frame() !== page.mainFrame()
    )
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html>",
      });
    return route.fallback();
  });

// Errors in the browser's console and uncaught ones, printed where the run's
// log has them: a built site does not pass them to the server's log.
const logBrowserErrors = (page: Page) => {
  page.on("console", (message) => {
    if (message.type() === "error") console.log(`[browser] ${message.text()}`);
  });
  page.on("pageerror", (error) => console.log(`[browser] ${error.stack}`));
};

// Use this test in every spec instead of the one from @playwright/test.
export const test = base.extend({
  // Not `use`: the React hooks lint rule would take it for a hook.
  page: async ({ page, baseURL }, provide) => {
    await stubMedia(page, baseURL);
    logBrowserErrors(page);
    page.goto = thenAccessible(page, thenHydrated(page, page.goto.bind(page)));
    page.reload = thenHydrated(page, page.reload.bind(page));
    page.goBack = thenHydrated(page, page.goBack.bind(page));
    await provide(page);
  },
});
