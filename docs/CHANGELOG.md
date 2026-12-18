# Changelog

## 0.3.3 — 2026-12-18

- **Repository link in the manifest:** `plugin.json` now has `homepage` and `repository`, both pointing at the GitHub repo. The plugin's detail page in Settings shows a repository label when it gets one and no author name, so this tests whether that replaces "Unknown developer" there.

## 0.3.2 — 2026-12-18

- **Developer name in the marketplace:** the marketplace file now names Tony Seneadza as its owner and as the plugin's author, with a link to the GitHub profile. The Settings list already showed "By Tony Seneadza" from the plugin's own manifest; this is to see whether the plugin's detail page, which still says "Unknown developer", reads the marketplace instead.
- **Tests:** two tests pin that a session with the mobile app or VS Code attached gets "Press the speaker to hear it." after `/weather sound on`, as it already did. 212 passing.

## 0.3.1 — 2026-12-16

- **Credits:** the plugin's description, shown on its Settings page, now ends with "Conceived by Tony Seneadza. Built by Claude Opus 5.5 (high effort)." The README has the same line under Credits. The manifest's author is now Tony Seneadza, with a link to the GitHub profile.
- The Settings page's "Unknown developer" line is not changed by this: the app sets that line from where the plugin was installed (a GitHub repo through Claude Code), not from the manifest's author.

## 0.3.0 — 2026-12-13

Two /spice runs (`spice/2026-12-13-0459`, then `spice/2026-12-13-0851` on top of it), 44 changes kept (14 and 30, from the two ledgers), then the second run's review fixes (a late re-send loop and a double count after a compaction).

- **A failing store no longer hides the sky:** if the store cannot be read at start, the sky still appears and the read failure is logged once. `/weather` also survives a failing store or theme call.
- **`/weather sound off` tells the truth:** if the theme was refused, it says `Weather sound is off from now on, but this build did not take the change yet, so the sound already playing may continue.`
- **Plain `/weather` tells the truth:** when a build refused sound, it says `Sound is on, but this build did not take it, so the theme stays silent.` instead of `Sound is on.`
- **A failed state write no longer blames the build:** if recording the look fails after the theme was sent, `/weather sound` no longer says the build refused the change. The failure is logged and the next reading sends the theme again.
- **No stray separator in the terminal hint:** a blank tail no longer leaves `   · ☀ 22% context`. The tail is trimmed first.
- **The sky after a compaction counts the system prompt and tools:** the estimate adds the system prompt, tools, memory and skills from the engine's breakdown to the kept messages. Without a breakdown it falls back to the old estimate. If any counted row has no id (a remote engine can send such rows), the breakdown is ignored, so the conversation is never counted twice. Checked on the test rig only, not against a live compaction.
- **A sound refusal is logged once:** a build that refuses sound logs it once per loaded copy, not on every new look. Each new look still tries the full theme once.
- **Bad input is handled:** the colour helpers reject a bad hex or a non-finite value, and a window of `Infinity` now gives no post-compaction estimate (it gave 0%). Junk after `/weather` writes nothing, and case and spacing are forgiven.
- **Alt text is escaped** in the scene's `aria-label`.
- **Theme sends keep their order:** a send waits for the one before it, for at most 5 seconds if that one never settles; the wait is logged once. Within the wait, two sends cannot finish out of order. A clock that refuses a timer no longer drops a queued send.
- **A late send no longer leaves an older sky on top:** when a send that the 5 second wait gave up on finally finishes, the current weather is sent again, so the latest theme is applied last. It re-sends only when the older send lands after the newer one has finished, so a host that stays slow does not get a re-send every 5 seconds.
- **A failed usage lookup no longer cancels the clearing moment.**
- **`/weather` always answers:** when the weather cannot be read it says so (`The weather could not be read just now. Try /weather again in a moment.`), and a sound change then saves the choice, sends no theme (a guessed sky would be wrong) and says it takes effect with the next reading.
- **`/weather sound on` no longer points at a speaker that is not there:** when every attached surface is a terminal it says the sound plays in the desktop app. An empty or unreadable surface list keeps the speaker reply.
- **Reduced motion stops every animation** at every level and moment (a test now covers every element; no bug was found).
- **Faster:** before the level first changes, the sky at rest draws without a clock read, and no release timer is set when there is no lighter glass to bring back.

Under the hood:

- `fillAfter` and `overheadOf` are pure and tested. `syncTheme` is split into `armRelease` and `setTheme`, and takes the caller's `now` so one event reads the clock once.
- One typed preset table for `presetOf`. One module state object, reset in one place.
- `/weather`'s parsing and replies are a pure module, `hooks/command.ts`. The theme line (ordered sends and the bounded wait) is `hooks/line.ts`. The glass-hold rule is a pure `isHoldingAt` beside `glassFor`. `scene.ts` `look()` is split into named layer builders, with the output byte-identical.
- Test helpers live once, in `hooks/test-kit.tsx`.
- New tests pin the 0..100 theme re-send sweep, the subagent and precompute compaction guards, a broken store at start, and both sides of the clearing moment (AC14).
- New tests also pin the four error paths in `register.tsx`, the theme chain's fallback when its own re-read fails, two state rules, and two tests that could not fail before. The README and glossary now describe the hint and `/clear` as the code does.
- The glossary adds the theme line, bounded wait, quiet look, sound refused, release timer, reading and estimate, fill after, overhead and the `/weather` command, and `isHoldingAt` now backs the Holding entry.
- **Tests:** 210 passing. `plugin validate` passes. `tsc -p .` exits 0.

## 0.2.0 — 2026-12-13

Dark mode you can see. In 0.1 the night sky read as the stock dark theme, because Desktop's default glass (the near-black panel colour at 60% with a 16pt blur) hid most of it and blurred the stars away.

- **Lighter glass under 55%:** at clear and cloudy levels the theme asks for `glass: { opacity: 0.45, blur: 10 }`. From 55% (rain, storm) it asks for none, so the app's default glass keeps storm text readable. The theme is sent again when this changes.
- **A clearing from a storm holds the default glass:** when a compaction (or a drop of 20+ points) starts from 55% or more, the storm is still fading behind the text for the 12-second clearing moment, so the default glass stays. A timer sends the lighter glass when the moment ends, without waiting for the next reading. A clearing that starts under 55% keeps the lighter glass throughout.
- **Brighter night sky:** navy instead of near-black at clear levels; the moon is larger (radius 34, halo 240) and brighter; stars are 1.5× larger, fade between 20% and 65%, and twinkle no dimmer than 55%.
- **Unchanged:** the light-mode (day) half of the scene is byte-identical to 0.1.0, and the app colours are the same.
- **Trade-off:** in light mode at clear and cloudy levels the lowest text contrast over the glass drops from about 6.3:1 to 4.6:1. Dark mode at those levels reaches 6.0:1 over 95% of the window.
- **Tests:** 145 passing (49 new, for the glass, the clearing hold and its release timer, the night sky and the unchanged day sky). `plugin validate` passes. `tsc -p .` exits 0.

## 0.1.0 — 2026-12-12

First build of Context Weather, a theme whose sky follows the context fill.

- **Sky:** clear below 30%, clouds from 30%, rain from 55%, thunderstorm from 85%. The scene settles smoothly between readings and has lightning in a storm.
- **Day and night:** light mode shows daytime, dark mode the same weather at night.
- **Colours:** ten steps from warm to cool grey, in light and dark mode.
- **Clearing:** a compaction, or a drop of 20+ points (`/clear`), plays a 12-second clearing moment, then the scene follows the new level.
- **Readout:** the prompt hint line ends with the level, e.g. `⛈ 87% context`. On desktop and mobile this replaces the hint line text.
- **Sound:** ambience in four presets, cues on send, reply done and compaction. Plays once the app's speaker is pressed.
- **`/weather`:** shows the level and sound setting; `/weather sound on|off` is remembered across sessions.
- **Tests:** 96 passing with Claude CLI 2.1.341. `plugin validate` passes. `tsc -p .` exits 0.
- **Known limits:** thunder is the loudest sound. The post-compaction estimate can understate the fill until the next real reading.
