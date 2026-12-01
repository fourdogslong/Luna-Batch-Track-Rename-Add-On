# Batch Track Rename

Rename every visible track or only the tracks selected in LUNA. Preview the changes before applying them in one undoable transaction. The Add On ID is `com.fourdogslong.batch_track_rename`.

![Batch Track Rename showing a wide panel and alphabetic sequence preview](screenshots/batch-track-rename-wide.png)

## Features

- Rename all visible tracks or only selected tracks, with a live preview.
- Find and replace multiple comma or newline separated terms, with optional case-sensitive matching. Search for a literal space with a single space or `\s` among other terms.
- Keep, remove, or replace punctuation and symbols with spaces; remove characters from either end or erase existing names.
- Add custom prepend and append text, then add numeric or alphabetic sequences with a chosen position, separator, start value, and number width.
- Save, edit, rename, and delete your own presets; import and export preset backups.
- Choose a panel background and accent color, and optionally reset settings after renaming.

## Screenshots

The panel adapts to the available sidebar width. These examples show different panel widths, accent colors, and the preset and settings windows.

<table>
  <tr>
    <td align="center"><img src="screenshots/batch-track-rename-compact.png" width="260" alt="Compact panel with red accent and a rename preview"><br><sub>Compact panel with red accent</sub></td>
    <td align="center"><img src="screenshots/batch-track-rename-light.png" width="340" alt="Light panel with green accent and track preview"><br><sub>Light panel with green accent</sub></td>
    <td align="center"><img src="screenshots/batch-track-rename-wide.png" width="400" alt="Wide panel with alphabetic sequence preview"><br><sub>Wide panel with alphabetic sequence</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="screenshots/batch-track-rename-presets.png" width="300" alt="Preset management window"><br><sub>Preset management and backup</sub></td>
    <td align="center"><img src="screenshots/batch-track-rename-settings.png" width="300" alt="Settings window with accent and background options"><br><sub>Accent and panel settings</sub></td>
    <td></td>
  </tr>
</table>

Presets are saved in this Add On's browser storage; none are bundled. Export a JSON backup before replacing or updating the installed Add On, then import it afterward. LUNA clears browser storage when an installed package is replaced.

## Build

Install Node.js 22 or later and the [LUNA Builder SDK](https://github.com/uaudio-labs/luna-builder-sdk) plugin first. Then:

```sh
npm install
npm run build
```

To package for LUNA Universe, run the builder CLI from the installed plugin:

```sh
node /path/to/ua-luna-builder/sdk/cli.js pack
```

Attach the generated `.lunaaddon` to a GitHub release. LUNA Universe reads the icon from that release package. The Add On appears under **Add Ons → Browsers** when installed in LUNA.

## Support

If you enjoy this add-on and would like to support my work, consider [sponsoring me on GitHub](https://github.com/sponsors/fourdogslong). You can also use the **Sponsor** button at the top of this repository.
