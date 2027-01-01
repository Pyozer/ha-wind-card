# Live Wind Card

<p>
  <a href="https://github.com/Pyozer/ha-wind-card/releases/latest"><img src="https://img.shields.io/github/v/release/Pyozer/ha-wind-card" alt="Latest release" /></a>
  <a href="https://github.com/Pyozer/ha-wind-card/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Pyozer/ha-wind-card/ci.yml?label=CI" alt="CI status" /></a>
  <a href="https://hacs.xyz"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5.svg" alt="HACS" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Pyozer/ha-wind-card" alt="MIT license" /></a>
</p>

A Home Assistant Lovelace card that shows the wind: **speed, gusts, direction and history**. The
design follows iOS app conventions, like [Live Energy Card](https://github.com/Pyozer/ha-live-energy-card):
neutral surfaces, with color reserved for the wind itself. The color follows the Beaufort force.

```
        N
   ╭────────╮    Gusts      From       Max 12 h
 O │   25   │ E  50 km/h    W 280°     33 km/h
   │  km/h  │
   ╰────────╯    Beaufort scale  ●━━━━━━━━━━━
        S        History  3 h · 12 h · 24 h  (up to 3 d)
```

**[Try the live demo](https://pyozer.github.io/ha-wind-card/)**: the card with simulated data,
sliders and presets for the wind, example configurations and a YAML editor. No Home Assistant needed.

<p align="center">
  <img src="docs/card-dark.png" alt="The card in dark mode, with a near gale and its wind rose" width="49%" />
  <img src="docs/card-light.png" alt="The card in light mode, with a gentle breeze" width="49%" />
</p>
<p align="center">
  <img src="docs/card-narrow.png" alt="The card on a narrow screen, stacked" width="30%" />
  <img src="docs/card-compact.png" alt="The compact layout, on a single line" width="49%" />
</p>

## Features

- **Compass dial** with a pointer sitting half outside the ring, an arc for the speed (the gusts in
  a lighter shade), and animated **wind streaks** that cross the dial in the direction the wind
  blows: the stronger the wind, the more numerous and faster they are. The dial can be rotated to
  match your house orientation, or auto-oriented from your phone's compass.
- **Wind rose** over the history window shown: a petal per direction, as long as the wind from
  there was strong, colored by its average force. A gale from the west in the morning and a breeze
  from the north in the afternoon both show, in proportion. It follows the window you pick (3 hours
  to 3 days). Hover a petal to read its share of the time and its average speed.
- **Beaufort force** in the center, in the header and on a 13-segment scale. The whole card takes
  the color of the current force, from calm grey-blue to violet for a hurricane.
- **Tiles** for the gusts, the direction (letters, degrees and where it blows to) and the maximum
  of the period (with the time it occurred), each toggleable independently.
- **History** from 3 hours to 3 days, with the gusts, a direction arrow per sample and a cursor
  that follows a finger or the pointer. You choose which windows the reader can switch between
  (3, 6, 12, 24 hours, 2 or 3 days; 3, 12 and 24 hours by default). Read from the recorder; the
  curve is cut where a sensor was unavailable.
- **Full or compact layout.** The card adapts to its width: a dial next to the tiles on a wide
  card, stacked on a phone. The compact layout is a single line with a small curve.
- **One weather entity is enough**: speed, gusts and direction are read from its attributes. Any
  of the three can be replaced by a dedicated entity (a personal weather station, for instance),
  from its state or from an attribute.
- **Units**: km/h, m/s, knots, mph or Beaufort force. By default the card shows the unit of your
  speed entity (km/h stays km/h), and falls back on the Home Assistant unit system when the entity
  has no unit it can display. Entities are converted whatever unit they use (km/h, m/s, mph, kn, ft/s, Bft).
- **Direction** read as degrees or compass letters (`WSW`, `OSO`…), shown with `N E S O` or
  `N E S W` letters, with an arrow that shows where the wind blows to or where it comes from.
- `unavailable` / `unknown` entities are reported cleanly: never `NaN`.
- `tap_action`, `hold_action`, `double_tap_action` (more-info of the weather entity by default).
- Automatic light and dark themes, `prefers-reduced-motion` support, animation paused off-screen.
- Full visual editor with entity pickers that only offer wind entities, and a warning for the
  entities to check. English and French translations (following the Home Assistant user's
  language, or set per card).

## Installation

### HACS (recommended)

With [HACS](https://hacs.xyz), the card is installed in a few clicks, and updates are offered as new
versions come out.

1. Click the button, which opens this repository in HACS on your Home Assistant instance (it asks
   for its address the first time):

   [![Open your Home Assistant instance and open this repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Pyozer&repository=ha-wind-card&category=plugin)

   Or add it by hand: **HACS → ⋮ → Custom repositories**, with
   `https://github.com/Pyozer/ha-wind-card` and the *Dashboard* type.
2. Click **Download** on **Live Wind Card**. HACS fetches `live-wind-card.js` from the latest
   GitHub release and registers it as a dashboard resource.
3. Reload the page without cache (Ctrl/Cmd + Shift + R).
4. Add the card: **Edit dashboard → Add card → Live Wind Card**.

### Manual

1. Download `live-wind-card.js` from the
   [latest release](https://github.com/Pyozer/ha-wind-card/releases/latest) and copy it to
   `/config/www/live-wind-card.js` (via the Samba app, File editor or SSH).
2. **Settings → Dashboards → ⋮ → Resources → Add resource**:
   - URL: `/local/live-wind-card.js?v=1` (any value: change it after each update, see below)
   - Type: *JavaScript module*
3. Reload the page without cache (Ctrl/Cmd + Shift + R).
4. Add the card: **Edit dashboard → Add card → Live Wind Card**.

For each new version, copy the file again and increment `?v=` to bypass the browser and mobile app
caches.

## Configuration

Everything can be set from the visual editor. In YAML:

```yaml
type: custom:live-wind-card
weather_entity: weather.home
```

### Sources

| Option | Default | Description |
| --- | --- | --- |
| `weather_entity` | | A `weather.*` entity. Speed, gusts and direction come from its `wind_speed`, `wind_gust_speed` and `wind_bearing` attributes. |
| `speed_entity` | | Dedicated wind speed entity. Wins over `weather_entity`. |
| `speed_attribute` | | Read this attribute of `speed_entity` instead of its state. |
| `gust_entity` / `gust_attribute` | | Same, for the gusts. |
| `direction_entity` / `direction_attribute` | | Same, for the direction: degrees (0 to 360) or compass letters. |

A card needs at least `weather_entity` or `speed_entity`. Without gusts, the gust elements are left
out; without a direction, the pointer and the arrows are hidden.

### Display

| Option | Default | Description |
| --- | --- | --- |
| `name` | `Wind` | Title. |
| `subtitle` | | Text under the title, such as a place. |
| `layout` | `full` | `full`, or `compact` (one line). |
| `unit` | `auto` | `auto` (the unit of the speed entity), `kmh`, `ms`, `kn`, `mph` or `bft`. |
| `arrow` | `to` | `to`: the arrow shows where the wind blows to. `from`: where it comes from. |
| `compass_letters` | `auto` | `auto` (follows the language), `NESO` (French, Spanish, Italian, Portuguese) or `NESW`. |
| `compass_orientation` | `0` | Bearing in degrees (`0`–`359`) placed at the top of the dial (`0` = North, `90` = East, `180` = South, `270` = West), to align the compass with your house. |
| `compass_auto` | `false` | Auto-rotates the dial using your phone's compass when available (requires HTTPS; tap the dial icon to toggle between live compass and fixed orientation). Falls back to `compass_orientation` on desktop. |
| `colors` | `beaufort` | `beaufort` (color of the force) or `accent` (the theme's primary color). |
| `max_speed` | `100` | Speed (km/h) at which the arc of the dial is full. |
| `history_windows` | `[3, 12, 24]` | The windows the reader can switch between, among `3`, `6`, `12`, `24`, `48` and `72` hours (the last two are shown as 2 and 3 days). A single one hides the switch; an empty list (`[]`) hides all history-based elements (chart, wind rose, max tile and compact sparkline). |
| `history_hours` | `12` | Window shown at first. When it is not one of `history_windows`, the closest one is used. |
| `language` | `auto` | `auto`, `en` or `fr`. |

### Elements

All are `true` by default.

| Option | Description |
| --- | --- |
| `show_gust` | The gusts: arc of the dial, tile, chart line. |
| `show_gust_tile` | The gusts tile. |
| `show_direction_tile` | The wind direction ("From") tile. |
| `show_max_tile` | The maximum-of-the-period tile. |
| `show_beaufort` | The Beaufort scale. |
| `show_history` | The history chart. |
| `show_history_arrows` | The direction arrows under the chart. |
| `show_rose` | The wind rose of the history window shown, in the dial. |
| `show_beam` | The colored gradient from the pointer towards the center. Off by default, as it adds up with the rose: turn it on when you hide the rose. |
| `show_updated` | "updated 2 min ago" under the title. |
| `animations` | The wind streaks in the dial. |

### Actions

`tap_action`, `hold_action` and `double_tap_action` accept any
[Home Assistant action](https://www.home-assistant.io/dashboards/actions/). A tap opens the
more-info dialog of the weather (or speed) entity by default; use `tap_action: { action: none }`
to turn it off.

### Examples

A personal weather station, in m/s, with one color:

```yaml
type: custom:live-wind-card
name: Garden
speed_entity: sensor.station_wind_speed
gust_entity: sensor.station_wind_gust
direction_entity: sensor.station_wind_direction
unit: ms
colors: accent
```

The weather entity, with the direction of a station:

```yaml
type: custom:live-wind-card
weather_entity: weather.home
direction_entity: sensor.station_wind_direction
```

A compact card for a dashboard header:

```yaml
type: custom:live-wind-card
weather_entity: weather.home
layout: compact
```

Choose the history windows (here 6 hours, 2 days and 3 days, starting on 2 days):

```yaml
type: custom:live-wind-card
weather_entity: weather.home
history_windows: [6, 48, 72]
history_hours: 48
```

The pointer with its beam, without the wind rose:

```yaml
type: custom:live-wind-card
weather_entity: weather.home
show_rose: false
show_beam: true
```

Align the compass with a house facade facing 140° (southeast), with live phone compass on mobile:

```yaml
type: custom:live-wind-card
weather_entity: weather.home
compass_orientation: 140
compass_auto: true
```

Only the dial:

```yaml
type: custom:live-wind-card
weather_entity: weather.home
show_gust_tile: false
show_direction_tile: false
show_max_tile: false
show_beaufort: false
show_history: false
```

### Notes

- **Wind rose**: each sample of the window weighs its speed, so the strongest winds weigh the most. Samples under 1 km/h are left out, as their direction is not reliable. It is drawn from the history, so it needs the recorder like the chart does.
- **History** comes from the recorder (`history/history_during_period`): once over the longest
  window you offer, then again every 5 minutes (every 15 minutes beyond 24 hours, as it is
  heavier). A sensor that updates every few seconds produces a lot of states over 3 days: offer
  the long windows only when you need them. An entity excluded from the recorder has no history: the card then shows
  the current wind only. A weather entity's history is read from its attributes, which the recorder
  keeps with each state.
- **Units**: the unit of a sensor is read from its `unit_of_measurement`, that of a weather entity
  from `wind_speed_unit`. A sensor without a known unit is read as km/h.
- **Theming**: the card follows the Home Assistant theme. Its variables can be overridden (for
  instance with `card_mod`): `--lwc-accent`, `--lwc-surface`, `--lwc-text`, `--lwc-muted`,
  `--lwc-north` (the north on the dial).

## Development

```bash
npm install
npm run dev     # demo outside Home Assistant: http://localhost:5173/demo/
npm test        # unit tests
npm run check   # lint, format, coverage, build, bundle size
npm run build   # dist/live-wind-card.js
npm run build:demo   # the demo page as a static site in dist-demo/
```

See [AGENTS.md](AGENTS.md) for the architecture and conventions, and
[CONTRIBUTING.md](CONTRIBUTING.md) for the commit rules.

## License

[MIT](LICENSE)
