# kxneki

**Play it: https://kxneki.app** (laptop or phone, no sign-up)

This autumn I switched projects 7 times in less than a month, each time shortly before I had to talk to a customer. A new idea never felt like avoiding work. It felt like a better plan.

My rule is to park a new idea for 14 days and keep going. kxneki is that rule as a game. A day takes about half a minute.

**K** keeps you going. **X** parks the idea. **neki** is the cat, from maneki-neko, the Japanese beckoning cat, that waves you away from your own door. So the address, kxneki.app, already tells you how to play: K, X, and watch out for the cat.

## How to play

Type the thing you are avoiding. It becomes a door at the end of a road. Get there before sunset, while ideas made for that exact task try to drag you off it.

| Key | What it does |
|---|---|
| Arrow keys, or drag on a phone | Steer |
| **X** | Park the nearest idea in the matchbox for 14 days. It holds three |
| **K**, held down | Push through the pull. It burns your flame |

Park an idea before it gets hold of you and you walk faster, and nearly every point is worth more, up to x5. Leave it until it almost has you and it pays double. Let one hold you for more than a quarter of a second and you are back to x1. Your focus is a flame. Pushing burns it down, and so does an idea that has hold of you. If it dies, you stop. One key starts the next go.

There are three ways to play: your own task, one shared task a day, and "My month", which replays my seven real switches with their real dates.

## The problem, and how you solve it

| In the game | The real problem | How you solve it |
|---|---|---|
| **The door** | The hard thing I put off, in plain words | One door, in sight from the first step |
| **The pull** | A new idea does not ask. It drags me, and hardest just before the hard step, so the pull grows to 1.8 times by the door | Steer early, before it has you |
| **X and the matchbox** | Every idea feels urgent today | Park it for 14 days. In the game most go cold. One turns out still good, and your flame is full again |
| **The streak** | One idea that gets hold of you costs you your pace | Park them cleanly, one after another. Each one makes you faster |
| **The small steps** | The work moves in small pieces, and the ideas stand right beside them | Collect the stones without getting caught |
| **K and the flame** | Pushing works, but not for long | Push in short bursts. The flame grows back while nothing has hold of you |
| **The cat** | The last and best offer comes at the door | Wait while its paw is down. Go when it lifts |

Every number is in [GAME.md](GAME.md).

## What the AI does

It writes the road you are about to walk. Here is what Qwen wrote for "Email my professor", [word for word](https://github.com/kxneki77/kxneki/blob/d7032f8/data/library.json):

| | |
|---|---|
| The cat's bet on you | "You are rewriting the lore because the subject line is scary." |
| A temptation | **Ask a classmate first.** "They sent theirs already. Lucky." |
| A bigger one | **Redesign course website.** "The navigation is truly offensive." |
| The useful one, hidden among them | **Write three words only.** "'Hi, me, question.' Then breathe." |
| The cat, at the door | "Your draft is blank. I am soft." |

1. **It writes seven ideas for your exact task.** Six are detours. One is a small first step that would really help. It also decides how each idea moves (some wait, some chase you, some hide until you are close) and which ones pull hardest.
2. **It learns what catches you.** After a day it is told which ideas caught you, longest first, which you parked and which kinds you walked past. Win, and the cat shows its file on you: what you fall for, what you walk past and, once the AI has answered, how many of the next seven ideas are built on that.
3. **It changes the road when you lose, too.** If the AI answers in time, the next first day is built from what beat you, and the cat opens with what it remembers. If it doesn't, you walk your first day again, or a live one that came too late for your first go.

It is told your task, the day, whether you won and that short list. Nothing else about you.

### When a model is out of quota

The game runs on free AI plans, so this does happen.

1. `gpt-oss-120b` and `qwen3.8-27b` on Groq are asked first. Then `gpt-oss-20b`, also on Groq, then Google's `gemini-helium`. OpenRouter is one more step when its key is set.
2. A model that says "too many requests" is left alone for a while, and the next one answers.
3. If nobody answers within 12 seconds, you get one of 24 saved sets. In those, the game's AI chose how each idea moves and how hard it pulls. Claude rewrote the names, pitches, bets and cat lines, and set the objects and theme labels.
4. Your browser waits 6 seconds at most for the first day, then starts you on a saved one. A live answer that comes later is kept for your next go.

While you play, the corner of the screen says which you got. `live AI` comes with the name of the model that wrote it. `saved set · words by Claude` is one of the 24, and `built-in set` is written by hand.

### Keeping it fair and kind

- Every reply must fit a JSON schema. Code then repairs what it can, drops any idea that suggests cheating, and turns down a set that is left too thin.
- The day decides how strong the ideas are, not the AI. The first idea on day 1 always stands still.
- If a task sounds like a crisis, the AI writes nothing. The player gets a gentle walk written by hand, and a line asking them to talk to someone they trust or a helpline.
- Results are shared between players who type the same thing, and each visitor gets about 12 live calls a minute. Keys stay on the server.

## Run it and test it

Plain JavaScript modules and Canvas 2D in the browser, Vercel Functions on the server. No framework, no build step.

```bash
npm install
npx vercel dev                              # add GROQ_API_KEY or GEMINI_API_KEY for live AI
python3 -m http.server 8000 -d public       # or this: no account, no key, saved sets only
```

```bash
npm test                              # the rules, and what a player gets when the AI fails
LIVE=https://kxneki.app npm test      # the same, plus the live site
node scripts/check-ai.js              # the server's checks, with made-up AI replies
node scripts/difficulty.js            # hundreds of days walked by robot players
```

The rules never touch the screen or the clock, so a robot newcomer with human reaction time can walk hundreds of days in a few seconds. That is how the difficulty was set.

| Where | What |
|---|---|
| `public/js/sim.js` | The rules of a day |
| `public/js/main.js`, `view.js`, `art.js`, `sound.js` | Screens and input, camera and labels, drawing, sound |
| `api/`, `lib/` | Three endpoints, and the prompt, providers, checks, safety and cache behind them |
| `data/` | The saved sets and the daily tasks |

## Made for LARPATHON, 22 December 2026

A solo entry. The rules ask for a repo created after 11:45 IST. This one was created at 11:58.

I built it with Claude Code as my coding tool. I chose the problem, the rules it stands for and the look, and it wrote the code with me. In the demo video a test player is at the controls and the voice is a computer voice.

**Credits.** The landscapes are public domain woodblock prints by Utagawa Hiroshige, from The Met's Open Access collection ([list](public/img/CREDITS.md)). The music was written for the game and rendered with an MIT-licensed SoundFont ([details](public/audio/CREDITS.md)). The lettering is Dela Gothic One, under the SIL Open Font License.
