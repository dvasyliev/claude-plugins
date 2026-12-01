---
name: make
description: Use when the user wants a promo video of the product in this repository - a launch, demo or trailer video with the product's screens, music and UI sounds - or wants to change, re-render or re-mix one made earlier in assets/promo-video/.
---

# Make a promo video

The video is a [HyperFrames](https://www.npmjs.com/package/hyperframes) composition: the product's screens drawn in HTML and animated by one GSAP timeline, rendered to a silent mp4, then mixed with music and UI sounds. Nothing is screen-recorded. The user decides the story; you draw the scenes.

**The kit** is the `template/` folder of this plugin: `../../template/` from this skill's base directory (the folder this `SKILL.md` is in). Copy that folder, not one from the product or the internet. It holds `index.html` (the helpers and a sample scene of a made-up product, "Planboard"), `scripts/cues.mjs`, `scripts/music.mjs`, `sound/mix.py` and three sounds. The helpers already carry the pace, the cursor and the captions; use them as they are.

For the HyperFrames format beyond the kit, install its own skills once for the user, not into the repository (`npx --yes skills add heygen-com/hyperframes -g -a claude-code -y`: global, for Claude Code, no questions) or read `npx --yes hyperframes@0.7.26 <command> --help`. Always run HyperFrames as `npx --yes hyperframes@0.7.26`: the kit is checked against that version.

Needs Node, ffmpeg and Python 3, on macOS or Linux. HyperFrames downloads its own Chrome on the first `validate`. Stop and say so when the product's code is not in this repository: the texts and look come from it.

## Rules for the whole run

- **Real text only.** Every label, tab, button and heading copies the product's own text from its locale files and components, read before the scene is drawn. Invent only content: sample data, a chat's answers, names of tasks. A drawn UI that shows a tab or button the product does not have is wrong.
- **A made-up user.** Never the owner's real lists, chats, emails or account names, even when the session you look at shows them.
- **Public images only.** Images the product shows to anyone (posters, public profile photos, logos from its data source) may be used: download each once into `assets/promo-video/images/`, so the render needs no network. Any attribution the data source requires goes in the outro.
- **No paid calls while looking.** Never send messages to paid services (an AI chat, an email sender) to see how a screen looks; draw it from the code. Never ask for a password in the chat.
- **Leave the repository alone.** No commit, no `.gitignore` edit, no push, no README in the product, nothing published (no upload or release); the YouTube title and description go only in your reply (step 9). Everything goes in `assets/promo-video/`.

## 1. Look at the product

Read the README, the routes or commands, the locale files and the components of the screens the video may show. Find the accent color, background, text color and font (CSS variables, Tailwind config, theme file), and whether the UI has English.

Run the product and take reference screenshots of those screens. Keep them outside the repository (a temp folder): they may show real account data. For a signed-in view use the test session the project already has (an end-to-end setup, a seed user). When there is none, ask the user how to sign in, or draw those screens from the code alone if they prefer.

## 2. Propose the story

Write the story for the user and change it until they approve it. Defaults, unless they ask otherwise:

- A made-up new user from the first screen: sign-in and onboarding first, then the features.
- Setup, install or onboarding in one short scene; the time saved goes to the standout feature, the longest scene, shown step by step.
- When the product works on its own for a while (an agent, a job, a sync), show where the user is needed and where they are free, for example a badge that turns from "Your turn" to "Your break" and back.
- One idea per screen, in pictures more than words: logos, icons and short tiles instead of sentences. Several kinds of things (stacks, features, plans) get one screen each, not one mixed screen.
- Only what a user sees: no architecture, code or stack.
- The UI in English when the product has it.

Give: the audience, the intro tagline, the scenes in order (title, subtitle, what happens, 2–4 step chips), the outro's three tiles and address. For a made-up task board:

| # | Scene | What happens | Steps |
|---|---|---|---|
| 01 | Sign in | Sign in with email, land on an empty board | Open the app · Sign in |
| 02 | The board | Add a task, drag one to Done, the week's chart fills | Open the board · Add a task · Finish one |
| 03 | Weekly summary (longest) | Open the summary, filter by person, share it | Open summary · Pick a person · Share |

Outro: "Planboard", "Plan the week, finish it together", tiles "One shared board", "Updates in real time", "Weekly summary", `planboard.example.com`.

## 3. Set up the folder

```bash
mkdir -p assets/promo-video
cp -R <this skill's base directory>/../../template/. assets/promo-video/
cd assets/promo-video
```

If `assets/promo-video/` already exists (a re-run), do not copy again: keep it, with the user's scenes and images, and edit it. Copy only a kit file that is missing, for example `cp <this skill's base directory>/../../template/scripts/cues.mjs assets/promo-video/scripts/`. Run every command below from that folder.

In `index.html`, fill the places marked `FILL`:

- `:root`: `--accent`, `--bg`, `--fg`, `--font` from the product, or from its banner or logo when it has one (a plugin or CLI with no UI of its own). Every other color derives from these four, and a light `--bg` works too. The click ripple, the caption border and the accent words take `--accent`; the wipe is a light panel tinted with it. A terminal window stays black whatever the background.
- The font link: the product's font when Google Fonts has it, else the closest one there.
- `BRAND` (the name in two parts, the second in the accent color), `TAGLINE`, `SITE`.
- Icons in `P`: lucide paths (lucide.dev), 24×24, added as the scenes need them.

Draw the first real scene before deleting the sample `#board` scene and its CSS: it shows every helper in use.

## 4. Draw the scenes, one at a time

Each scene is a `<section class="scene case" id="...">` filled in the first script (`band`, `browser`, `layer`) and one block in the timeline script, like the sample:

```js
T = wipe(T, "02", "grid", "The board", "Everything the team is doing", "#signin");
{
  const s = Scene("#board"), sec = s.sec, S = T - 1.0;
  const page = track($(".layer.main .page", sec));
  s.enter(S);
  showCursor(S + 1.2);
  s.step(0, S + 1.4);
  note("One board for the whole week", S + 1.6);
  click($(".newbtn", sec), S + 3.0);
  s.step(1, S + 3.2);
  pop($(".newtk", sec), S + 3.4, { y: 30, scale: 0.9 }, 0.5);
  sfx("pop", S + 3.5);
  // ...
  T = S + 10.4;
  noteEnd(T - 0.4);
  s.exit(T - 0.4);
  hideCursor(T - 0.4);
}
```

- All times in the script are timeline seconds (`LEN`); the kit scales them, and the sound cues, to video seconds (`OUT`).
- `wipe(t, num, icon, title, sub, from)` runs the numbered panel and plays a swish; it returns `T`, and the scene enters at `T - 1.0`, under the panel. The panel is gone at `S + 1.4`: start what the scene shows after that, or it plays unseen.
- Tiles, cards and logos come in one at a time, 0.4–0.55 timeline seconds apart, never all at once; a grid of many pops in a mixed order, like bubbles (`elastic.out`).
- One `note(text, t, x)` per step: a caption under the action saying what the viewer is looking at right now ("Drag a task to Done: the chart updates"), so no pause leaves them guessing. It stays until the next `note` or `noteEnd(t)`; end each scene with `noteEnd(T - 0.4)`. Pass `x` (the caption's center) to move it aside when it would cover the part that changes. A caption says what the viewer gains ("The code follows best practices"), not whose tool does it, unless the user asks for the name.
- `s.step(i, t)` lights chip `i` and ticks the ones before it; keep the chips in step with the captions.
- `click(el, t)` glides the one cursor to an element and taps it (a click sound comes with it); `hover(el, t)` only glides. Never set or tween the cursor's position yourself: a jumping cursor was the first thing that looked wrong.
- `sfx("pop", t)` for each new message, card or row that appears.
- Pages are `layer`s in the window; cross between them with `fadeIn`/`fadeOut`, and `s.url(text, t)` changes the address bar. Scroll with `scrollTo(page, y, t)` on a page wrapped in `track(...)`, never by jumping, so later clicks still find their target.
- The script measures the layout while it builds the timeline, so everything starts in its first state (hidden cards at `opacity: 0`); a tween to a later state uses `IR` (`immediateRender: false`) so it does not change the layout before its time.
- When the scene is done, check it before drawing the next:

```bash
npx --yes hyperframes@0.7.26 lint
npx --yes hyperframes@0.7.26 validate
npx --yes hyperframes@0.7.26 snapshot --output snaps --describe false --at 3.2,4.1,5.0
```

`--at` takes video seconds: timeline seconds × `OUT / LEN`. Take a frame at every step of the scene, then read `snaps/contact-sheet.jpg` and look at each frame: the text matches the product, the cursor sits on what it taps, the caption covers nothing that changes, nothing is cut off. Fix and snapshot again before going on. The lint warnings about overlapping tweens on `#note` and `#wipe` and about the Google Fonts link are expected.

## 5. Pace

| Rule | Numbers | Why |
|---|---|---|
| Speed up by one number | `OUT / LEN` = 0.7: the timeline is timed at `LEN` seconds and played in `OUT` | Timed at natural speed, the video felt slow. Change `OUT` to change the whole video, never the scene times. |
| Taps 1–2 s apart in video time | 1.4–2.9 timeline seconds at 0.7 | Closer taps blur together; a gap of 1.4 also gives the cursor its full glide. |
| No still stretch over 2 s | about 2.9 timeline seconds | Each stretch has a tap, new content or a caption, or the viewer does not know what to look at. |
| Time to read | each caption at least 3.5 timeline seconds before the next; a pop-up panel (a browser, a saved badge, a question) on screen at least as long | Captions and panels that left after about a second were gone before the viewer read them. |
| Content after the wipe | the first tile or line at `S + 1.6` or later | Tiles that came in under the panel went by unseen. |
| Cursor glide | `move` already does `max(0.3, min(0.9, gap - 0.2))` timeline seconds, x `power2.inOut`, y `sine.inOut` | A short straight move looked abrupt. |
| Standout feature longest | its scene clearly longer than the others | It is what the video is for. |

The video's length follows the scenes; there is no target length.

## 6. Set the length and write the cues

When all scenes are drawn, the outro starts at `T`, and `window.__end = (T + 5) * (OUT / LEN)` is where it ends. Set `LEN` to `T + 5` rounded up and `OUT` to `LEN × 0.7` rounded up, then set `data-duration` on both `#root` and `#all` to `OUT`. Then:

```bash
node scripts/cues.mjs
```

It runs the composition in HyperFrames' Chrome and writes `sound/cues.json` (`length` = `OUT`, and the cues in video seconds). It refuses when the scenes end past `data-duration`: raise `LEN` and `OUT`. When it finds no Chrome, run `npx --yes hyperframes@0.7.26 validate` once and run it again. Run it again after every change to the timeline: old cues would land on the wrong frames.

## 7. Render

Snapshot the whole video once more (a frame per step of every scene) and look at the contact sheet. Then:

```bash
npx --yes hyperframes@0.7.26 render --quality high --fps 60 --output <product>-promo-silent.mp4
```

## 8. Music and mix

Ask the user which music to use:

- **ElevenLabs Music**, when `ELEVENLABS_API_KEY` is set in the environment. It costs ElevenLabs credits, so ask before running it. `node scripts/music.mjs` writes `sound/music.mp3`, 5 s longer than the video, with a default upbeat instrumental prompt; pass a prompt of your own as the first argument when the user wants another mood. Only the script reads the key: never print it, and never ask the user to paste it into the chat.
- **Their own mp3**: copy it to `sound/music.mp3`.

```bash
python3 sound/mix.py <product>-promo-silent.mp4 <product>-promo.mp4
```

The mix trims the music at the video's end with a fade-out and never changes its tempo. When it stops with "music is N s, the video needs M s", tell the user and ask for a longer track (or compose one); never speed the music up or loop it.

Pull a still from the finished mp4 at a step of each scene and look at them:

```bash
mkdir -p stills && ffmpeg -v error -ss 12.5 -i <product>-promo.mp4 -frames:v 1 stills/02-board.png
```

## 9. Finish

Give the user the path of `<product>-promo.mp4` and list every file the run made in `assets/promo-video/`. Name the large ones (the `*.mp4` files and `snaps*/`), so the user can decide what to keep in the repository; do not ignore, delete or commit them yourself.

Then give a YouTube title, description and tags, each in its own code block to copy, in the video's language:

- **Title:** `<Product>: <what it does for the user>`.
- **Description:** one sentence on what it is; 4–6 lines, each opening with an emoji, one per thing the video shows; one sentence on how it is used; `What it needs:` with `•` lines when it has requirements (a device, an account, a subscription); `Open source: <repo>` when the repository is public (`gh repo view --json visibility`), else `Try it: <site>`; any attribution its data source requires; then the chapters.
- **Chapters:** `0:00 <scene>` lines, the last thing in the description. A scene starts where its wipe does: the `wipe` time × `OUT / LEN`, in video seconds. The first is `0:00`, there are at least three, and each lasts at least 10 s, or YouTube shows none: fold the intro into the first scene and merge a short scene with its neighbour ("Search and the phone").
- **Tags:** one comma-separated line, lower case.

```
Planboard: plan the week and finish it together

Planboard is a shared task board for small teams.

🗂️ One board with the whole week's tasks
⚡ Moves show up for the whole team at once
📊 A weekly summary of what got done, by person

You add tasks and drag them to Done; the board and the summary keep up on their own.

Try it: https://planboard.example.com

0:00 Sign in
0:12 The board
0:31 Weekly summary
```
