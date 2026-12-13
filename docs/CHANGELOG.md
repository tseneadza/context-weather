# Changelog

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
