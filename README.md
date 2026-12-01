# Batch Track Rename

Rename every visible track or only the tracks selected in LUNA. Preview your changes before applying them in one undoable transaction. The Add On ID is `com.fourdogslong.batch_track_rename`.

## Features

**Find and clean names.** Find and replace several terms at once, with an option for case-sensitive matching. A single space or `\s` can match spaces. Remove punctuation, replace it with spaces, trim characters from either end, or erase the current names.

**Build names with sequences.** Add your own prepend and append text, then number or letter tracks in sequence. Choose the sequence position, separator, start value, and number width. The previews below show the rename results.

**Adaptive width.** The panel fits the available sidebar width. These compact, medium, and wide examples also show the live rename preview, and are displayed at the same height.

<table>
  <tr>
    <td align="center"><img src="screenshots/batch-track-rename-compact.png" height="500" alt="Compact panel layout with red accent and rename preview"><br><sub>Compact · red accent</sub></td>
    <td align="center"><img src="screenshots/batch-track-rename-light.png" height="500" alt="Medium panel layout with green accent and rename preview"><br><sub>Medium · green accent</sub></td>
    <td align="center"><img src="screenshots/batch-track-rename-wide.png" height="500" alt="Wide panel layout with yellow accent and alphabetic sequence preview"><br><sub>Wide · yellow accent</sub></td>
  </tr>
</table>

**Presets.** Save your own rename setups, then load, edit, rename, or delete them. Import and export presets as JSON. Presets stay in LUNA's add-on storage, so export a backup before updating; LUNA clears that storage when an installed package is replaced.

<p align="center"><img src="screenshots/batch-track-rename-presets.png" height="320" alt="Preset manager with import and export controls"></p>

**Settings.** Choose an accent color and panel background, and set whether rename settings reset after renaming.

<p align="center"><img src="screenshots/batch-track-rename-settings.png" height="320" alt="Settings for accent color, panel background, and reset behavior"></p>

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
