---
name: motion-reel
description: Make a flat motion-graphics explainer reel (dark gradient scenes, cute vector icons popping in on cue, word-by-word yellow captions) voiced with Shaan's ElevenLabs voice. Use when the person asks for a reel "macam ni" from an animated infographic reference, or for an "animasi" / "motion graphic" reel instead of the whiteboard style.
---

# Motion Reel

**Language (Shaan's choice):** write the script and screen text in relaxed rojak, Malay mixed with everyday English ("Relax. Itu bukan fat.", "First, water.", "jangan judge progress you"), not formal Bahasa baku. Keep it easy to follow. Default ending: no DM call to action. When Shaan asks for one (e.g. "Comment MEAL PLAN" for a free meal plan), say it in rojak, show it on a CTA scene and the end card, and write the DM reply in caption.md. Otherwise end on the `after: "end"` handle card ("Follow untuk tips lagi"). Use "liver" rather than "hati" for the organ.

Same voice, script and caption rules as the `whiteboard-reel` skill (relaxed voice settings, flow `a12hx84RO8JIVJTKLJE6`, caption.md with DM reply). Only the look differs. The TTS result already returns word timings, so save them to `audio/words.json` as `{"words":[{text,type:"word",start,end}]}` and skip the transcription step.

Setup once per session: `cd .claude/skills/motion-reel/engine && npm install --silent`.

Render: `node .claude/skills/motion-reel/engine/render.js reels/<name>` (`--still 12.5` for one frame, `--serve` for preview). Output `reels/<name>/out/reel.mp4` (git-ignored).

## scene.json

```json
{ "audio": "audio/voice.mp3", "words": "audio/words.json", "handle": "@shaan_fittrainer", "tail": 2.2,
  "scenes": [ { "cue": "<first word of the scene>", "bg": ["#top", "#bottom"],
                "titles": [ { "text": "...", "cue": "...", "style": "white|yellow|red|green", "size": 70 } ],
                "items": [ ... ] } ] }
```

- A scene with `"after": "end"` starts just after the last word (an end card); captions stop there.
- The first scene starts at 0 and needs no cue. Each scene runs until the next one's cue word.
- Every item cue is looked up from the scene's first word (first match wins, prefix match, punctuation ignored). If a word repeats inside a scene, cue a later unique word with a negative `delay`.
- Captions are automatic from the words (current word yellow, unspoken words faded), at y 1420. The handle is an anti-crop watermark drifting around the lower middle (Shaan wants it there).
- Layout: title y 190, visuals y 300–1200, captions 1420, bottom third left calm.

Item types (all take `x, y, s, cue, delay`, optional `float: true`, `anim: "slide"|"fade"`, `dimCue`, `hideCue`):

| type | fields |
|---|---|
| `icon` | `name`: shaker, kidney, kidneys, milk, chicken, egg, paper, doctor, drop, peedrop, glass, check, cross, question, belly, slim, organs, fatblobs, heart, tape, soda, shoe, dumbbell, plate, moon, situp, scale (`label`, `labelColor`), rice, salt, chart |
| `num` | numbered badge: `text`, `r`, `bg` |
| `bar` | progress bar: `w`, `label`, `value`, `fill` (0..1), optional `fill2` for a range, `color`, `dur` |
| `block` | soft cube: `w`, `color`, `text`, `sub`, `ink` |
| `glow` | `r`, `color` (rgba) soft halo behind the main icon |
| `pill` | `text`, `bg` (white, yellow, red, green, or hex), `size` |
| `card` | answer row: `text`, `w`, `icon` (q, check, x), `markCue` + `mark: "x"` turns it into a struck-out wrong answer |
| `text` | big text, `size`, `color`, `count: {from, to, dur, sep}` counts up (`sep` adds thousands commas) |
| `arrow` | `len`, `angle` |
| `flow` | looping dots or icons: `x1,y1 → x2,y2` relative to x,y, `n`, `color` or `icon` + `is` |
| `stack` | papers piling up (`n`, `dur`) for "N kajian" |
| `sunburst`, `handle` | end card pieces |

New icons go in `ICONS` in `engine/motion.js` (drawn around 0,0, about 200 px tall). `reels/protein-shake/scene.json` is the full example.

Check stills from every scene before the full render: items missing at their word usually mean a cue that matched elsewhere.

## A+ standard (Shaan's standing ask)
Every topic: detailed and informative, more animation, a cartoon character in most scenes. If the topic is about women (period, pregnancy, etc.), the character is a woman in hijab. End with a free-value CTA ("Comment X, saya send kat you") plus the DM reply in caption.md.

## Animation extras
- Top level `"progress": true` draws a thin yellow progress bar; `"zoom": 0.035` gives every scene a slow camera push (a scene's own `zoom` wins).
- Any item: `burst: true` (sparkles when it appears), `pulse: true` (gentle breathing scale), `shakeCue` (+`shakeDelay`) shakes it on a word, `to: {x, y, cue, dur}` moves it on a word, `flipX: true` mirrors it.
- `person`: cartoon character, origin at the hips, about 500 px tall at s 1 (head top about y-300, feet y+200).
  `gender` "woman" (default, with hijab; `hijab: false` shows hair) or "man"; colours `top`, `bottom`, `scarf`, `skin`.
  `pose` down | wave | point | hips | belly | head | hold | shrug; `expr` happy | sad | worried | shock | sleepy | yum | angry; `belly` 0..1.
  Change them on cue with `poses: [{cue, pose}]`, `exprs: [{cue, expr}]`, `bellys: [{cue, belly}]` (blends smoothly). It blinks and breathes by itself.
- `thought`: white thought bubble with `icon` (+`is` scale) and/or `text`; `w`, `h`, `tail` left|right.
- New icons: chocolate, donut, calendar (`mark`: list of dot indexes 0..19 to colour), coffee, bed, brain, hormone (`color`).
- Keep items clear of y 1220-1320 where the watermark drifts, and of the captions at y 1420.
- More items: `cubes` (sugar cubes popping one by one: `n`, `cols`, `size`, `dur`; cubes past `limit` turn red at `markCue`), `line` (line chart drawn left to right: `pts` [[x,y]...] relative, `w`, `h`, `dur`, `xlabel`, `ylabel`, `color`; overlay two for "weight vs fat").
- More icons: tehtarik, boba, spoon, nasilemak, lemon, oil.
- Cue trap: a scene cue is searched forward from the previous scene's start, so a common word ("nak", "kalau", "tiga") can match too early and skip a scene. Pick a word that only appears once, then use `lead` / negative `delay` to start earlier. Item cues are searched from the scene's first word, so a cue word spoken before the scene start never fires.
- Default CTA now (Shaan, 23 Dec): "Nak tahu lebih lanjut pasal program coaching turun berat badan saya? Comment meal plan, saya send kat you." End card title COMMENT "MEAL PLAN", subline "info program coaching, terus dalam DM".
- Niche (Shaan, 24 Dec): wanita bekerja 30-an yang susah turun berat. Default character: woman in hijab; vary `top`/`scarf` colours per reel.
- More items: `wedge` (pie slice `a0`..`a1` in turns from the top, `r`, `color`, `text`; stack a white full wedge under three for a "formula pinggan").
- More icons: desk, lunchbox, karipap, cake, roticanai, tosai, noodles (`soup: true` for a bowl), bottle, fridge (`open`), chips, apple; tehtarik `tehO: true` draws teh o with lemon.
- More icons: cup (`kind`: americano | latte | caramel | frappe), ring, nugget, tyre (`flat: true`), kid, tauhu, fish, oats, veg (frozen bag), bread, can (tuna), biscuit.
- Exercise loops on a `person`: `ex: "squat" | "march" | "push"` (with `speed`; push leans toward a `wall` item placed ~260px to the right at s 1). `pants: true` draws two legs instead of the skirt (automatic with `ex`). `bridge` item: lying woman doing a glute bridge (`top`, `scarf`, `bottom`, `speed`). `wall` item: `h`.
- Card icons only render check (others show "?"); to show a "no" card use `markCue` + `mark: "x"`.
