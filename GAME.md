# kxneki: the spec

This file is the contract. If code and this file disagree, fix one of them in the same commit.

## The real problem

Between 27 September and 25 October 2026, Chaital switched projects 7 times in 28 days, each time just before the hard step (talking to a customer). A new idea pulled him away. That is one switch every 4 days.

What works for him in real life: park the new idea, let it cool for 14 days, and keep walking. Most ideas go cold. A few are still good.

## The name

**K** = keep going. **X** = park the idea. **neki** = the beckoning cat (from maneki-neko) that waves you off your path. The name is the controls plus the villain. A player must be able to say this after one run.

## The game in one paragraph

You walk up a path to a door. The door is the hard thing you are avoiding, in your own words. New ideas appear beside the path and physically drag you toward them. AI invents every idea for your exact task, decides how it moves and how hard it pulls, and after each day it reads what caught you and builds the next day around that weakness. Reach the door before sunset and you win the day. Lose all your focus to an idea and you have switched: the end screen says which idea you are now building instead. The score is how many days you lasted. Chaital's real number is 4.

## Rules and numbers

Fixed step of 60 updates a second. World width is 400 units, path centre x = 200, up is forward. The numbers are a starting point: tune them for feel, then update this file.

| Rule | Value |
|---|---|
| Day length | 50 s until sunset. Path length 2,400 units |
| Walking speed | 60 units/s by itself on the path, 40% of that off the path |
| Path half-width | 46 units on day 1, 2 less each day, never under 28 |
| Steer | Left/right arrows or A/D, or drag on a phone. 170 units/s sideways |
| Focus | 0 to 100, starts at 100. Refills 6/s on the path when no idea is touching you |
| Pull | An idea within 170 units drags you toward it. Force grows with its pull (1 to 5) and with closeness, and is 1.0x at the start of the path, rising to 1.8x near the door (the real problem: the pull is worst just before the hard step). Each later day adds 10% |
| Caught | While an idea touches you it holds you to 40% speed (80% while pushing) and drains 34 focus/s. On day 1 it drains only 8 until the first idea is parked, so a new player has time to learn X |
| K, keep going | Hold. Speed x1.8 and pull halved. Costs 14 focus/s and stops by itself at 5 focus |
| X, park it | Puts the nearest idea within 130 units into the jar. 0.5 s between uses |
| Jar | 3 slots. An idea cools for 14 seconds, shown as "14 days" counting down. With 3 cooling, X does nothing but shake the jar |
| Cooled | Most go cold (grey, +50 points). Ideas marked `worth` turn gold: focus back to 100 and +300 points |
| The cat | Waits at the door for the last 20% of the path. Each wave of its paw is a strong pull in a visible rhythm. Push with K between waves. It says the AI's boss lines |
| Win the day | Touch the door before sunset: +500 points and +10 for each second left |
| Lose | Focus reaches 0 (you switched to that idea) or sunset (you never got there) |
| Restart | Under 2 seconds, one key or one tap |

Nothing may be unwinnable: a robot player that steers to the centre, parks what it can and pushes through the cat must be able to win day 1 to day 4 with any valid AI output.

## Modes

1. **Yours**: type what you are avoiding (up to 60 characters). Live AI. Endless days, each built from what caught you the day before.
2. **Today**: one task and set of ideas for everyone, new at midnight IST. This is the reason to come back tomorrow. Keep a local streak and best.
3. **My month**: 7 fixed stages with the real dates of Chaital's 7 switches: 27 Sep, 6 Oct, 11 Oct, 12 Oct, 13 Oct, 17 Oct, 23 Oct 2026. The task is always "Talk to a customer". The text speaks as Chaital, in the first person ("I switched"). Say on screen: the dates are real, the ideas are made up by AI. **Never name a venture, client or partner anywhere in this repo.**

Places (chosen by the AI, one effect each):

| Place | Effect |
|---|---|
| `lane` | None. Always day 1 |
| `market` | Stalls line the path and ideas come in pairs |
| `rain` | Steering slides a little |
| `night` | You see only inside your lantern's circle; ideas glow |
| `stairs` | Path is narrower, walking 10% slower, sunset 5 s later |

## The first 10 seconds

A judge must see the AI change play within 10 seconds of starting. Within 2 seconds of a day starting, the first AI-made idea, named for the player's own task, is on screen and pulling. A small tag always shows `live AI` with the model name, or `saved AI` when it came from the library, or `built-in set` when a person wrote it. Never show a saved set as live, or a hand-written one as AI.

## AI contract

`POST /api/day`

```json
{
  "mode": "yours",
  "task": "email my professor",
  "day": 2,
  "history": {
    "caught":  [{ "name": "", "theme": "tools", "move": "orbit", "ms": 2100 }],
    "parked":  [{ "name": "", "theme": "", "move": "" }],
    "ignored": [{ "name": "", "theme": "", "move": "" }],
    "lost": false
  }
}
```

At most 8 items in each list. `mode` is `yours` or `month`. `GET /api/today` returns the same response shape plus `"date": "2026-12-22"`.

Response, always HTTP 200 with a playable set unless the request itself is malformed (400):

```json
{
  "source": "live",
  "model": "gpt-oss-120b",
  "ok": true,
  "door": "EMAIL PROF",
  "read": "You ignore money but drop everything for tools. So: tools.",
  "place": "market",
  "ideas": [{
    "name": "Inbox zero robot",
    "pitch": "Sort 4,000 emails before sending one?",
    "theme": "tools",
    "move": "orbit",
    "pull": 3,
    "size": 2,
    "shape": "rocket",
    "worth": false,
    "at": 0.12,
    "side": "left"
  }],
  "boss": { "name": "", "pitch": "", "lines": ["", "", ""], "rhythm": "steady", "pull": 4 }
}
```

| Field | Allowed |
|---|---|
| `source` | `live`, `saved` |
| `ok` | `false` when the task is abusive or unsafe. The set is then a kind, neutral saved one |
| `door` | 2 to 18 characters, capitals |
| `read` | Up to 90 characters. Day 1: a first guess about the player. Later: what the cat learned from `history` |
| `ideas` | Exactly 7, sorted by `at`, exactly 1 or 2 with `worth: true` |
| `name` / `pitch` | Up to 26 / 52 characters |
| `theme` | `money`, `tools`, `fame`, `comfort`, `newness`, `people` |
| `move` | `wait`, `chase`, `orbit`, `zigzag`, `sneak`, `split` |
| `shape` | `gem`, `box`, `bird`, `rocket`, `fruit`, `lantern`, `book`, `phone`, `kite`, `fish` |
| `pull` / `size` | 1 to 5 / 1 to 3 |
| `at` | 0.05 to 0.78, at least 0.07 apart, the first one 0.05 to 0.08 |
| `side` | `left`, `right` |
| `boss.lines` | 3 lines of up to 40 characters |
| `boss.rhythm` | `steady`, `double`, `stutter` |

The server checks and repairs every field. The client checks again and never crashes on a bad set.

How moves behave: `wait` sits still, `chase` comes at you slowly, `orbit` circles you, `zigzag` crosses the path, `sneak` is faint until close, `split` becomes two smaller ones when parked once.

## Files and who owns them

| Path | Owner |
|---|---|
| `public/index.html`, `public/css/`, `public/js/` except the two below | Game chat |
| `public/js/art.js`, `public/js/sound.js`, `public/fonts/` | Art chat |
| `api/`, `lib/`, `data/`, `scripts/`, `public/data/` | AI chat |
| `tests/` | Tester chat |
| `GAME.md`, `README.md`, `vercel.json`, `package.json`, deploys | Orchestrator |

Plain JavaScript modules, Canvas 2D, no framework and no build step. Everyone works in this one folder, so commit only your own paths (`git commit -m "..." -- <paths>`), never `git add -A`, never switch branch, never force push.

## Drawing and sound contract

The game chat writes plain first versions of these two files, then the art chat takes them over. The signatures stay fixed.

`public/js/art.js` exports `PAL` (colours) and these functions. All take world units and never change game state:

- `drawWorld(ctx, { w, h, camY, t, place, progress, light, pathX, pathHalf })`
- `drawWalker(ctx, { x, y, t, pushing, heldBy, focus })`
- `drawIdea(ctx, { x, y, t, shape, size, theme, move, pull, state, alpha })`
- `drawCat(ctx, { x, y, t, paw, waving, scale })`
- `drawDoor(ctx, { x, y, t, label, open })`
- `drawJar(ctx, { x, y, w, h, slots, shake, t })`
- `drawFx(ctx, { kind, x, y, age })`

`public/js/sound.js` exports `unlock()`, `play(name, opts)` and `setMuted(bool)`. Names: `step`, `pull`, `caught`, `park`, `jarFull`, `cold`, `gold`, `push`, `wave`, `win`, `lose`, `tap`. Sounds are made in code, with no audio files.

`public/data/saved.json` holds sets the real AI made earlier, for when the network fails.

## Test hook

`window.__kx` exists on every page load:

- `state()`: plain object with `screen`, `mode`, `day`, `focus`, `timeLeft`, `progress`, `x`, `jar`, `ideas`, `boss`, `source`, `score`
- `start(mode, { task, set })`: starts a mode at once; `set` replaces the AI reply
- `freeze()` and `step(n)`: stop the clock and advance exactly n updates
- `unfreeze()`
- `press(key)` and `release(key)`: the same code path as real keys

Random choices in play use a seeded generator, so the same set and the same inputs give the same run.

## Never

Quizzes, chat boxes as play, dead buttons, mockups, neon on black, purple gradients, glass cards, emoji as art, keys in the browser or the repo.
