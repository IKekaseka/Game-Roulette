# Game Roulette

**What should I play or buy tonight?**

Game Roulette is an unofficial Millennium plugin that picks a random game from your **Steam Library or Wishlist**. Open it with the dice icon in the Steam desktop library. If the toolbar button is unavailable, look for **Game Roulette** in the lower-right corner of the library or in the Library menu.

[Download the latest release](https://github.com/IKekaseka/Game-Roulette/releases/latest)

- In Library mode, pick a collection and filter to installed games, never-played games, or both. Soundtracks are excluded. Play or install the winner directly from the result.
- In Wishlist mode, spin among games available to buy. Filter by sales and maximum price in your Steam currency, then open the winner's store page from the result. The result can show the price, discount, and total achievements when those details are available.
- Click the winning cover to flip it and open the game's description. When available, see store screenshots, the release date, and developer. Click a screenshot to view the full frame and use the viewer arrows or arrow keys to browse.
- Open the dropdown for spin filters and select **Roulette settings** for audio, appearance, and game information. Experimental integration with the optional Game Theme Song plugin can play the winner's theme when a track is available.
- Show the winner's Steam review rating as a small star with an arc. Hover for the percentage and review count. You can turn it off in the plugin settings.
- Customize spin sounds, the winner banner, and the small game icon in the plugin settings.
- The roulette adapts to the default Steam theme, Steam Enhanced, SpaceTheme for Steam, and Glass Dusk. Support for more Millennium themes is in development. [SpaceTheme for Steam](https://steambrew.app/theme/zQndv1rI0FXLh3QTRgOL) · [Glass Dusk](https://steambrew.app/theme/0hs3xMU5Eb85uvIALzkq)
- With HLTB Support enabled, the result can show Main Story and 100% completion estimates. When Main Story is unavailable, the result can show Main + Extras. The roulette checks its local cache and then searches HowLongToBeat, with HLTB for Millennium as an optional fallback.
- Library and Wishlist each remember their own Main Story limit of 5, 10, or 20 hours, or Any length. The roulette checks saved estimates first. You can spin from known matches while it looks up remaining games in the background.

## Install from the release ZIP

1. Extract the `game-roulette` folder into the `millennium\plugins` folder inside your Steam installation. The default location on Windows is `C:\Program Files (x86)\Steam\millennium\plugins`.
2. In the extracted folder, check that `plugin.json` is next to the `.millennium` and `backend` folders.
3. Restart Steam. If needed, enable Game Roulette in Millennium's plugin settings.
4. Open the Steam desktop library and click the dice icon or the **Game Roulette** fallback button.

Millennium is required. Big Picture is outside the plugin's supported interface. HLTB for Millennium is optional.

## Data and credits

Game Roulette saves settings and completion estimates locally. Its filter loads estimates from the local cache, including estimates already saved by HLTB for Millennium when available. It can look up games in the current selection on HowLongToBeat using the game's name or HowLongToBeat ID. The optional HLTB for Millennium fallback receives the Steam App ID and display name. The plugin uses your signed-in Steam client to read your wishlist, and may request public store details, achievement totals, review summaries, and images from Steam.

The bundled HowLongToBeat lookup code is adapted from HLTB for Millennium by Joey Doll and distributed under the MIT license. Its notice is in `backend/LICENSE-HLTB`.

The bundled Germania One font is distributed under the SIL Open Font License. Its notices are included with the font.
