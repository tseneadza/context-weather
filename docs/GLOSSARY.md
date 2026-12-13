# Glossary

- **Level:** the context fill as a whole percent, 0–100, from `context.percent`. The scene, colours and sound are all computed from it. See `hooks/level.ts`.
- **Band:** one of four ranges of the level: clear (0–29), clouds (30–54), rain (55–84), storm (85+). Each band has an icon and a name, and picks the ambience preset and cues.
- **Settle:** the animation from the previous level's look to the new one, played on each reading so the change looks smooth. Lasts `MOMENT_MS`.
- **Clearing moment:** the one-shot sun-through and rainbow that plays after a compaction, or after a drop of 20+ points (`/clear`). Then the scene follows the new level.
- **MOMENT_MS:** 12 000 ms. How long a settle or clearing stays in the scene markup, stamped with `$.clock.now()` in the `since` field. After it, redraws show the sky at rest, so a resize or remount does not replay it.
- **Look key:** a string naming what a theme set holds: colour step, band, sound choice and glass (e.g. `3:clouds:sound:thin`). The theme is sent again only when the key changes.
- **Glass:** the frosted layer Desktop draws over the sky behind its panels (`backdrop.glass`: blur, tint, opacity). With none set, the app uses its default: the panel colour at 60% with a 16pt blur. The mod sets `LIGHT_GLASS` (45%, 10pt blur) under `GLASS_LIMIT` (55%) and leaves the default from rain upward. One setting covers both light and dark mode.
- **Holding:** a clearing moment that started at 55% or more, while `glassFor` keeps the default glass so text stays readable as the storm fades. A `$.clock.after` timer (`release` in `register.tsx`) sends the theme again when it ends.
- **Colour step:** one of the ten app colour looks, from step 0 (warm, clear) to step 9 (cool grey, storm). Each is checked through `makeColors` in both light and dark mode.
- **Ambience preset:** one of four looping sound beds (calm wind, wind, rain, storm with distant thunder), changed only at band edges.
- **Cue:** a short sound played on an event: send (tick or raindrop), reply done (soft tone or thunder), compaction (chime). The mod cannot trigger a cue itself.
- **Hint readout:** the `⛈ 87% context` text on the prompt hint line. On terminal it is appended to the tail; on desktop and mobile it replaces the hint text.
- **Atom:** a named piece of `$.state` (here `weather`). Its shape tag (`weather-2`) must change when its fields change.
- **makeColors:** the helper in `hooks/make-colors.js`, copied from the plugin-authoring skill. Every colour set goes through it so Desktop accepts the theme (no "won't paint" line).
