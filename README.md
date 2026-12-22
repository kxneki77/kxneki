# kxneki

**Play: https://kxneki.app** (laptop or phone, no sign-up)

A browser game about the new idea that turns up just before the hard part.

In 28 days this autumn I switched projects 7 times, each time shortly before I had to talk to a customer. A new idea never felt like avoiding work. It felt like a better plan. kxneki makes that pull something you can feel, and lets you practise the one rule that works for me: park the idea for 14 days and keep walking.

## How to play

Type the thing you are avoiding. It becomes a door at the end of a road. Ideas made for that exact task wait along the way and drag you off it.

| Key | What it does |
|---|---|
| Arrow keys, or drag on a phone | Walk your own line |
| **K** | Keep going: push through the pull, at the cost of focus |
| **X** | Park the nearest idea in the matchbox for 14 days. It holds three |
| **neki** | The cat at the door, from maneki-neko, the Japanese beckoning cat. It waves you away |

The name is the controls and the villain.

Three ways to play: your own task, one shared task a day, and "My month", which replays my seven real switches.

## What the AI does

The AI is not a chat box. It designs the level you are about to walk.

1. **It writes the temptations.** From one line of text it invents seven ideas for your task, with a pitch, a strength, a way of moving and a side of the road, plus what the cat says at the door.
2. **It hides one good one.** One idea is truly useful for your task. Park that one and it pays off.
3. **It learns what catches you.** After each day it gets the list of ideas that caught you, the ones you parked and the ones you ignored. It names your pattern in one line and builds the next day around it.

### Keeping it reliable

- **Models:** `qwen3.8-27b` on Groq first, because it wrote the funniest cat, then `gpt-oss-120b` and `gpt-oss-20b`, then Gemini. OpenRouter is a further fallback when its key is set.
- **Every reply is checked.** It must fit a JSON schema. Code then repairs what it can (lengths, repeated shapes, leaked game words) and rejects sets that are too thin, and the next model gets a turn.
- **If every provider fails, you still play.** The game uses a saved or hand-written set and says so on screen: `live AI`, `saved AI` or `built-in set`.
- **Same question, one call.** Sets are cached, the daily task is generated once for everyone, and live calls are limited per visitor.
- **Care.** If someone types something that sounds like a crisis, the AI writes nothing about it. They get a gentle walk written by hand, and a line asking them to talk to someone they trust or a helpline.
- **Keys stay on the server.** The browser never sees one.

## How it is built

Plain JavaScript modules and Canvas 2D in the browser, Vercel Functions on the server, no framework and no build step.

```
public/js/sim.js     the rules of a day: fixed 60 steps a second, no clock, no drawing
public/js/view.js    camera, layout and labels
public/js/art.js     every figure, drawn in code
public/js/sound.js   sound effects made with Web Audio, plus the music loops
api/                 day, today, health
lib/                 providers, prompt, validation, safety, cache
data/                saved AI sets
tests/               rules, provider failures, live site
```

The rules run on their own, so a robot player can play hundreds of days in a few seconds. That is how the difficulty was tuned.

## Run it

```bash
npm install
npx vercel dev
```

Add `GROQ_API_KEY` or `GEMINI_API_KEY` for live AI (see `.env.example`). Without a key the game runs on saved sets.

```bash
npm test                              # rules and provider failures
LIVE=https://kxneki.app npm test      # the same, plus the live site
```

## Made for LARPATHON, 22 December 2026

A solo entry, built from an empty repository created at 11:58 IST, after the 11:45 kickoff. I built it with Claude Code as my coding tool: I chose the problem, the rules it stands for and the look, and it wrote the code with me.

**Credits.** Landscapes come from public domain woodblock prints in The Met's Open Access collection ([list](public/img/CREDITS.md)). Music was written for the game and rendered with an MIT-licensed SoundFont ([details](public/audio/CREDITS.md)). Lettering is Dela Gothic One, under the SIL Open Font License.
