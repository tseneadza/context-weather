# Context Weather

A Claude Code mod (a theme) for the Claude desktop and mobile apps. The background of a session is a painterly sky whose weather follows how full the context window is: clear at the bottom, clouds from 30%, rain from 55%, and a thunderstorm from 85%. After a compaction (or `/clear`) the storm clears: the sun breaks through, a rainbow fades in, and the scene settles at the new level. App colours move from warm and bright to cool grey in ten steps.

Version 0.2.0.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install context-weather --marketplace tseneadza/context-weather
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

From a shell:

```sh
claude plugin install context-weather --marketplace tseneadza/context-weather
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `tseneadza/context-weather`, then Add plugin.

The theme draws in the desktop and mobile apps. The terminal and editors draw no theme, so there only the readout shows.

## What you see

| Context fill | Band | Icon | Sky |
| --- | --- | --- | --- |
| 0–29% | clear | ☀ | clear sky, warm light |
| 30–54% | clouds building | ⛅ | layered clouds, haze |
| 55–84% | rain | 🌧 | rain falls across the scene |
| 85%+ | thunderstorm | ⛈ | dark storm, lightning |

- **Smooth change.** The scene does not switch between named stages. The sky, colours and ambience follow the number. The app sends readings once per turn, so the scene animates from the previous level to the new one (a settle), and with reduced motion it jumps to the end state.
- **Day and night.** Light mode shows a daytime sky. Dark mode shows the same weather at night, with a bright moon, stars and a darker storm.
- **Glass that follows the weather.** Desktop frosts its panels over the sky. At clear and cloudy levels (under 55%) the mod asks for a lighter glass, so the sky shows through clearly, in dark mode too. From rain upward, and during a clearing from rain or storm, the app's own glass returns to keep text easy to read over the storm.
- **Lightning.** In a storm, a soft glow inside the clouds comes every 8–15 seconds, and a rare bolt with a slow fade appears about every 20 seconds.
- **Clearing after compaction.** A compaction (or a drop of 20+ points between readings, as after `/clear`) plays a short clearing moment for about 12 seconds, then the scene follows the new level. Rain keeps falling during the clearing and the new level keeps its rain.
- **Colours.** The app's surfaces and accent follow the sky, in both light and dark mode.
- **Safe and calm.** Nothing flashes more than three times a second. With reduced motion the scene is a still picture at the right level.

## What you hear

Sound plays only once the app's speaker button is pressed. It is quiet on purpose, since it can run for hours beside your work.

- **Ambience**, in four presets that change at the band edges: calm wind (clear), wind (clouds), rain (rain), and rain with distant thunder (storm).
- **Cues**, which follow the weather:
  - On send: a dry tick under a clear or cloudy sky, a raindrop once it rains.
  - On reply done: a soft two-note tone, or low thunder in a storm.
  - On compaction: a soft rising chime, which lands with the clearing moment.

## Readout

The hint line under the message box ends with the level, for example `⛈ 87% context`. Before the first reply it reads `☀ no reading yet`.

On the desktop and mobile apps the readout replaces the hint line's own text, so the app's "selected text" hint is hidden while the mod is loaded. This was accepted as a trade-off. In the terminal the readout is added after the existing tail. The terminal and editors draw no theme, so there only the readout shows.

## /weather

- `/weather` shows the level and the sound setting, for example `Context 71%, rain. Sound is on.`
- `/weather sound off` removes all theme sound. `/weather sound on` restores it. The choice is remembered across sessions, and the app's speaker button still works on top of it.

If a build refuses sound, the mod sets the look without it and `/weather sound on` says so.

## Run it during development

Load it straight from a clone:

```sh
claude --plugin-dir /path/to/context-weather
```

or point the CLI at it with the `CLAUDE_CODE_PLUGIN_DIRS` environment variable:

```sh
CLAUDE_CODE_PLUGIN_DIRS=/path/to/context-weather claude
```

## Test

Tests need a Claude CLI with `$.theme` (2.1.341 or later; the one bundled with the desktop app works, under `~/Library/Application Support/Claude/claude-code/<version>/`). Older CLIs fail the theme tests.

```sh
claude plugin validate .   # passes
claude plugin test .       # 145 pass, 0 fail
npx -y -p typescript tsc -p .   # type check, exit 0
```

## File map

- `.claude-plugin/plugin.json`: the plugin manifest (name, version, types).
- `hooks/hooks.json`: points the engine at `hooks/register.tsx`.
- `hooks/register.tsx`: the hooks. `session.start` (first reading, registers `/weather`, sets the theme), `session.measure` (each reading), `session.compact` (clearing moment), `command.run` (`/weather`), `ui.render` on `Backdrop` (the sky) and `PromptHint` (the readout).
- `hooks/level.ts`: the level rules: bands, icons, readout and `/weather` copy, reading and compaction logic, `MOMENT_MS`. Pure.
- `hooks/look.ts`: builds the one theme for a level and sound choice: colours, scene, glass (`glassFor`) and sound; the look key.
- `hooks/palette.ts`: the ten colour steps, day and night, through `makeColors`.
- `hooks/scene.ts`: the sky as a pure-vector SVG, with the settle and clearing animations.
- `hooks/sound.ts`: the ambience presets and cues.
- `hooks/color.ts`: colour mixing and easing helpers.
- `hooks/make-colors.js` and `make-colors.d.ts`: copied unchanged from the plugin-authoring skill.
- `hooks/*.test.ts(x)`: unit and acceptance tests. `test-kit.tsx` holds the shared test helpers. `hooks/fixtures/scene-v01.ts` is the v0.1 scene, kept so a test can prove the light-mode sky is unchanged.
- `types/index.d.ts`: the `$.state` contract. It mirrors `Weather` in `hooks/level.ts`, so change both together and bump the atom's shape tag.
- `mockups/context-weather-mockup-v1.html`: the approved mockup (v1, 2026-12-12).
- `mockups/context-weather-mockup-v2-night.html`: the brighter night sky on its own (v2, 2026-12-13), which showed the glass was the real problem.
- `mockups/context-weather-mockup-v3-glass.html`: the approved glass mockup (v3, 2026-12-13), with live contrast measurements.
- `docs/CHANGELOG.md`, `docs/GLOSSARY.md`: project history and terms.
