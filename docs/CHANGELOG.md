# Changelog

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
