// Loaded with --import into the apply.mjs the tests run: every skills.sh audit passes, so a test that installs skills
// does not depend on what the live service says today. The audit logic itself is tested in skills.test.mjs.
const realFetch = globalThis.fetch;
globalThis.fetch = (url, init) =>
  String(url).startsWith("https://skills.sh/api/v1/skills/audit/") ? Promise.resolve(Response.json({ audits: [] })) : realFetch(url, init);
