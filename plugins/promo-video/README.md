# promo-video

Claude Code plugin that makes a promo video of your product: its screens drawn and animated in HTML, with music and UI sounds.

You run it inside the product's own repository. Claude reads the product's code and texts, proposes a story, and draws each screen as a [HyperFrames](https://www.npmjs.com/package/hyperframes) scene: plain HTML and CSS animated by GSAP. It renders a 1920×1080, 60 fps video and mixes a soundtrack onto it with ffmpeg. Nothing is screen-recorded, so the video stays sharp and moves smoothly, at a pace a viewer can follow.

## What you get

- A video that follows a made-up new user from the first screen through the product's features, the standout feature longest. You decide the story and approve it before anything is drawn.
- The product's real labels, tabs and buttons, copied from its code, in its own colors and font.
- One cursor that glides to each click, a caption under every step saying what is happening, a light numbered panel tinted with the product's accent color between scenes, an intro and an outro with the name, three tiles and the address.
- A swish per scene change, a click per tap, a pop per new card, and music: composed with ElevenLabs Music, or your own mp3.
- A YouTube title, a description with chapters, and tags, ready to paste.
- Everything in `assets/promo-video/` of your repository: the composition (`index.html`), the scripts, the sounds, the silent and the final mp4, and stills from it.

It leaves git alone: no commit, no `.gitignore` change, no README in your product, nothing published. At the end it names the large files (`*.mp4`, `snaps*/`), so you can decide what to keep in the repository.

## Needs

- macOS or Linux.
- Node, for HyperFrames (run through `npx`; it downloads its own Chrome the first time).
- ffmpeg, for the stills and the mix.
- Python 3, for the mix.
- Optional: `ELEVENLABS_API_KEY` in the environment, to compose the music. Composing costs ElevenLabs credits, so Claude asks first. Without it, give Claude an mp3 at least as long as the video.

## Install

```bash
claude plugin marketplace add dvasyliev/claude-plugins
claude plugin install promo-video@dvasyliev
```

## Use

In the product's repository, with the product able to run:

```
/promo-video:make
```

Claude looks at the product, proposes the scenes, and draws them one at a time, checking a still of each. Then it renders, mixes and shows you the video. To change a video made earlier, run it again and say what to change.

## Credits

The swish, click and pop sounds were made with ElevenLabs Sound Effects.

## License

[MIT](../../LICENSE)
