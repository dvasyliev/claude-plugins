# Environment variables

`.env.example` is the local env file (`.env.local` or `.env`) without values: the same variables in the same order, under the same group comments, nothing commented out. It changes in the same change that adds, renames or removes a variable in the code, the local file or the host. A variable the project sets itself (in a `package.json` script, a test config or `process.env.NAME = ...`) goes in neither file. The `env-sync` check fails when the two files differ in names or order, or when the code reads a variable that is in neither and that the project does not set.

Never read or edit a secret env file; the guard hook blocks every env file whose name does not end in `.example`. Work on them only through the scripts in `.claude/scripts/`, which print names, never values:

- `env-rename.sh OLD_NAME=NEW_NAME [...]` renames a variable in every env file;
- `env-remove.sh NAME [...]` removes it from every env file;
- `env-align.sh` puts the local file in the order and groups of `.env.example`;
- `env-to-host.sh NAME -- <host CLI command>` sends a local value to the host's CLI on its standard input (`-- vercel env add NAME production --sensitive`); only into a command that stores it, never one that prints it.

Preferred, not checked (only the order is):

- **Name:** starts with the prefix of the product it belongs to, written as that provider writes it (`STRIPE_`, `UPSTASH_REDIS_`, `AI_GATEWAY_`); the app's own settings start with `APP_`. A name a library or the host reads by itself stays as it is.
- **Groups:** the variables of one provider sit together under one short comment: what the group is for, and where its secrets come from. No comment per variable.
- Never prefix with a host's own reserved prefix (`VERCEL_`, `CF_`): the host sets those.
