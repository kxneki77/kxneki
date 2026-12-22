# kxneki: the rules

Every number here comes from `RULES` at the top of [`public/js/sim.js`](public/js/sim.js). If the code and this file disagree, one of them gets fixed in the same commit.

## The real problem

Between 27 September and 23 October 2026 I switched projects 7 times, each time shortly before the hard step: talking to a customer. A new idea pulled me away.

My rule: park the new idea, let it cool for 14 days, and keep going. The game is that rule.

## The name

**K** = keep going. **X** = park the idea. **neki** = the cat, from maneki-neko, the Japanese beckoning cat, that waves you off your path. So the address, kxneki.app, already tells you how to play: K, X, and watch out for the cat.

## The game in one paragraph

You walk up a road to a door. The door is the thing you are avoiding, in your own words. New ideas stand beside the road and drag you towards them. AI writes them for your exact task. Park them before they get hold of you, and every clean park in a row makes you faster and every point worth more. Reach the door before sunset and the day is won. Lose all your focus to an idea and you have switched: the card says which idea you started instead. After each day the AI gets what caught you and builds the next road around it.

## A day

The rules run at a fixed 60 updates a second. The world is 400 units wide, the middle of the road is x = 200, and forward is up.

| Rule | Value |
|---|---|
| Road | 1,900 units long |
| Sunset | 36 s on day 1, 2 s sooner each day, never under 27 s. The stairs get 5 s more |
| Walking | 58 units/s by itself, 40% of that off the road |
| Steering | 170 units/s sideways: arrow keys, A and D, or a drag on a phone |
| Half the road's width | 112 units on day 1, 4 less each day, never under 84 |
| Focus | 0 to 100, starts full. On screen it is a match that burns down: the flame. Comes back at 8/s while you are on the road, not pushing, and nothing has hold of you |

Walking alone takes 32.8 s. From day 3 the sun sets sooner than that, so you will want a streak, or K.

### Being pulled

| Rule | Value |
|---|---|
| Reach | An idea pulls from 170 units away, harder the closer you are |
| Near the door | The pull grows along the road, to 1.8 times by the door, because that is where it happens to me |
| Later days | Ideas get stronger each day until day 7, and the pull grows 8% a day until day 9 |
| Limit | The sideways drag stops at 150 units/s, so steering at 170 always wins, slowly |
| Caught | An idea that touches you holds you to 40% speed and drains focus: 20/s on day 1, 32 on day 2, 34 on day 3, 35 after that |
| First lesson | On day 1 the drain is only 8/s until you first use X. After 10 s in the grip of ideas it starts to rise |

### X, park it

| Rule | Value |
|---|---|
| Reach | The nearest idea within 130 units. One press every 0.5 s |
| Matchbox | Three places. When all three are taken, X only rattles the drawer |
| Cooling | Each idea counts down from 14 days. The 14 days pass in 8.75 s |
| Cold | Most ideas. 50 points |
| Still good | The one useful idea. 300 points, and your focus is full again |
| At the door | Whatever is still in the matchbox opens when you arrive |

### K, keep going

Hold it. You move 1.8 times as fast and the pull is halved, for 17 focus a second. It cuts out at 5 focus, so pushing can never lose the day by itself. While an idea holds you, K still gives you 80% of pushing speed. Without it you get 40% of walking speed.

### Streaks

| Rule | Value |
|---|---|
| What adds to it | A clean park: you park an idea before it has held you for a quarter of a second. Passing one of the cat's seats without its paw holding you counts too |
| The multiplier | x1 with no streak, one higher for each of those, x5 at most |
| Speed | 8% faster for each step of the multiplier, so 32% faster at x5 |
| Losing it | An idea, or the cat's paw, holds you for more than a quarter of a second. Back to x1 |
| Starting again | Park the idea that has you and you are at x2 straight away |

### Points

| For | Points |
|---|---|
| A clean park | 100 times the multiplier. The first one already counts as x2, so it pays 200 |
| Parking an idea that already had you | 100, with no multiplier |
| A close one | Twice as much as a clean park. You waited until the idea was within 24 units of touching you |
| Walking past an idea that pulled at you but never touched you | 25 times the multiplier |
| A small step | 10 times the multiplier, and 0.6 focus |
| Passing one of the cat's three seats, not held | 200 times the multiplier |
| An idea that goes cold, or turns out still good | 50 or 300, times the multiplier |
| Reaching the door | 500, plus 10 for each whole second left. No multiplier |

**Small steps** are the pale stones on the road, 30 a day. The trail swings out towards every idea and back, so collecting them takes you closer to trouble. Near the door it leans away from each of the cat's seats, and shows you the way past. You cannot collect any while an idea holds you.

### The cat

It waits in the last fifth of the road, in three seats, each closer to the door and on the other side. In each seat it says one of the AI's three lines.

- Its paw comes down in a rhythm: steady, double or stutter. While it is down you are dragged towards the cat and walk at 45% speed, or 75% of pushing speed with K.
- Be within 50 units of the cat, side to side, while the paw is down and it has hold of you. That drains 9 focus/s on day 1, 23 on day 2 and 27 from day 3. On day 1 the first seat only drags.
- The way through: wait while the paw is down, push with K when it lifts.

### How a day ends

| End | When |
|---|---|
| Won | You are at the door, in the middle of the road, before sunset |
| Switched | Your focus reaches 0 while an idea or the cat has hold of you |
| Sunset | The time runs out. The card names an idea only if it held you long enough to cost you the day |

K, X, R, Enter or Space starts the next go from the end card.

### Fair play

- The first idea of day 1 always stands still, whatever the AI asked for. Until you have parked your first idea ever, it also waits a little further up the road, so you can learn to steer first.
- The AI says which ideas are strong. The day says how strong strong is, so no set is far stronger than another.
- Tests check that a robot player who steers, parks and pushes wins every saved set on day 1, and that doing nothing, or only holding K, loses the built-in set on days 1 to 3.
- Chance in the rules comes from a seeded generator: the same set and the same keys give the same run.

## Ways to play

1. **Your own task**, up to 60 characters. Endless days, each one built from what caught you the day before. After a loss you go back to day 1, and if the AI answers in time that road is new too, built from what beat you. If it doesn't, you walk your first day again, or a live one that came too late for your first go. Your best score and most days are kept in your browser.
2. **Today.** One task and one set of ideas for everyone, new at midnight in India. It counts the days you play in a row.
3. **My month.** Seven stages with the real dates of my seven switches: 27 Sep, 6 Oct, 11 Oct, 12 Oct, 13 Oct, 17 Oct and 23 Oct 2026. The task is always "Talk to a customer". The dates are real. The ideas are made up by AI, and the game says so. You can open any of them first, so the rules never get harder there than on day 3.

| Place | What it changes |
|---|---|
| `lane` | Nothing. Always day 1 |
| `market` | Ideas come in pairs, one on each side |
| `rain` | Your feet slide, and ideas pull 12% less |
| `night` | You see only as far as your lantern |
| `stairs` | You walk 3% slower, ideas pull 15% less, and sunset is 5 s later |

The day chooses the place, not the AI: from day 2 your own task goes market, rain, night, stairs and round again.

## What the AI sends

`POST /api/day`

```json
{
  "mode": "yours",
  "task": "Email my professor",
  "day": 2,
  "history": {
    "caught":  [{ "name": "Fix the email header", "theme": "tools", "move": "sneak", "ms": 2100 }],
    "parked":  [{ "name": "Redesign course website", "theme": "fame", "move": "zigzag" }],
    "ignored": [{ "name": "Ask a classmate first", "theme": "people", "move": "chase" }],
    "lost": false
  }
}
```

`mode` is `yours` or `month`. Each list holds 8 at most. `GET /api/today` returns the same shape as below, plus `date` and `task`.

The answer is always a playable set with status 200, unless the request itself is malformed (400). This is part of a real one that Qwen wrote on 22 December, [as first saved](https://github.com/kxneki77/kxneki/blob/d7032f8/data/library.json):

```json
{
  "source": "saved",
  "model": "qwen3.8-27b",
  "ok": true,
  "door": "EMAIL MY PROFESSOR",
  "read": "You are rewriting the lore because the subject line is scary.",
  "place": "lane",
  "ideas": [{
    "name": "Fix the email header",
    "pitch": "No professor spots a wrong angle.",
    "theme": "tools", "move": "sneak", "pull": 2, "worth": false
  }],
  "boss": {
    "name": "Becoming the Professor",
    "pitch": "Then you cannot misunderstand them.",
    "lines": ["Rest. The syllabus is cold.", "Your draft is blank. I am soft.", "Stay. I will write it for you."]
  }
}
```

| Field | Allowed |
|---|---|
| `source` | `live` or `saved` |
| `ok` | `false` when the task is unsafe. The set is then a kind one, written by hand |
| `door` | 2 to 18 characters, in capitals |
| `read` | Up to 90 characters. A guess about you on day 1, then what the cat learned |
| `ideas` | Exactly 7, in the order you meet them, 1 or 2 with `worth: true` |
| `name`, `pitch` | Up to 26 and 52 characters |
| `theme` | `money`, `tools`, `fame`, `comfort`, `newness`, `people` |
| `move` | `wait`, `chase`, `orbit`, `zigzag`, `sneak`, `split` |
| `shape` | `gem`, `box`, `bird`, `rocket`, `fruit`, `lantern`, `book`, `phone`, `kite`, `fish` |
| `pull`, `size` | 1 to 5, 1 to 3 |
| `at` | Where on the road, 0.05 to 0.78, at least 0.07 apart. The first is at 0.08 or sooner |
| `side` | `left` or `right` |
| `boss.lines` | 3 lines of up to 40 characters |
| `boss.rhythm` | `steady`, `double` or `stutter` |

The AI writes the words, the theme, the move, the strength and the shape. Code chooses the place, the side, the size and the spacing, and swaps the shape when another one fits the idea's name better. The server checks and repairs every field, and the browser checks again.

**How ideas move.** `wait` stays put. `chase` comes after you. `orbit` circles you. `zigzag` crosses the road. `sneak` is faint until you are close, then rushes. `split` becomes two smaller ones the first time you park it, and that first press takes no place in the matchbox.

**What the tag says.** `live AI` with the name of the model that wrote it, `saved set · words by Claude`, or `built-in set` for one written by hand. A saved set is never shown as live. In the 24 saved sets the game's AI chose the moves and strengths. Claude rewrote the names, pitches, bets and cat lines, and set the objects and theme labels. A saved set is used only when no live one arrives in time, or when one visitor asks for more than 12 a minute.

## Test hook

`window.__kx` is on every page:

- `state()`: the screen, mode, day, focus, time left, score, multiplier, streak, ideas, cat and more, as a plain object
- `start(mode, { task, set, day })`: starts a mode. `set` replaces the AI's answer
- `freeze()`, `step(n)`, `unfreeze()`: stop the clock, move exactly n updates, carry on
- `press(key)` and `release(key)`: the same path as real keys

## Never

No venture, client or partner is named anywhere in this repo. No key is in the repo or the browser.
