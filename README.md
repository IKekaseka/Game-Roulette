# Game Roulette

Game Roulette is an unofficial Millennium plugin for the Steam desktop library. Pick a Steam collection, then spin to choose a random game. Open the roulette using the dice icon next to Collections.

- Filter the collection to installed games, never-played games, or both. Soundtracks are excluded.
- Play or install the winning game from the result. Click its name to open the Steam Store page.
- Show Steam achievement progress in the result and change filters and display options from Quick Settings.
- Show the winner's Steam review rating as a small star with an arc. Hover for the percentage and review count. You can turn it off in the plugin settings.
- Customize spin sounds, the winner banner, and the small game icon in the plugin settings.
- Built-in theme support for Steam Enhanced, [SpaceTheme for Steam](https://steambrew.app/theme/zQndv1rI0FXLh3QTRgOL), and [Glass Dusk](https://steambrew.app/theme/0hs3xMU5Eb85uvIALzkq). The roulette adapts its styling automatically and also works with the default Steam theme. In Steam Enhanced, the dice icon sits in the game list header next to the library controls.
- With HLTB Support enabled, the result can show Main Story and 100% completion estimates. When Main Story is unavailable, the result can show Main + Extras. The roulette checks its local cache and then searches HowLongToBeat, with HLTB for Millennium as an optional fallback.
- The Main Story slider in Quick settings filters games to 5, 10, or 20 hours. The first check covers the selected collection. Spins with a limit become available when that check finishes. Any length is available immediately. Games that have already been checked without an estimate are remembered across Steam restarts.

## Install from the release ZIP

1. Extract the `game-roulette` folder into the `millennium\plugins` folder inside your Steam installation. The default location on Windows is `C:\Program Files (x86)\Steam\millennium\plugins`.
2. In the extracted folder, check that `plugin.json` is next to the `.millennium` and `backend` folders.
3. Restart Steam. If needed, enable Game Roulette in Millennium's plugin settings.
4. Open the Steam desktop library and click the dice icon.

Millennium is required. Big Picture is outside the plugin's supported interface. HLTB for Millennium is optional.

## Data and credits

Game Roulette saves its settings and successful completion estimates locally. Saved estimates have no expiration. It may load artwork from Steam's CDN. When Steam Review Rating is enabled, Game Roulette requests a public review summary from Steam using the winning game's App ID. Showing HLTB times or selecting a Main Story limit can send the game's name or HowLongToBeat game ID to HowLongToBeat. The limit can look up all games in the selected collection. If the optional HLTB for Millennium plugin is installed, Game Roulette can read its existing local estimates and pass the game's Steam App ID and display name to it for a fallback lookup.

The bundled HowLongToBeat lookup code is adapted from HLTB for Millennium by Joey Doll and distributed under the MIT license. Its notice is in `backend/LICENSE-HLTB`.

The bundled Germania One font is distributed under the SIL Open Font License. Its notices are included with the font.
