function startGameRoulette(fontBase64 = "") {
    const settingsKey = 'game-roulette.settings';
    const settings = {hltb: true, sound: true, themeSong: false, winnerBanner: true, winnerLogo: true, hideWinnerIcon: false, hideAchievements: false, steamRating: true, collectionId: '', installed: false, neverPlayed: false, mainStoryLimit: 3, wishlistMainStoryLimit: 3};
    const showLegacyWinnerLogo = false;
    try {
        const saved = JSON.parse(window.localStorage.getItem(settingsKey));
        for (const key of Object.keys(settings)) {
            if (typeof saved?.[key] === typeof settings[key]) settings[key] = saved[key];
        }
    } catch {}

    function saveSettings() {
        try { window.localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch {}
    }

    const settingChanges = new Set();
    const rouletteSettings = [
        ['Audio', [
            ['sound', 'Sound'],
            ['themeSong', 'Game Theme Song'],
        ]],
        ['Appearance', [
            ['winnerBanner', 'Winner Banner'],
            ['hideWinnerIcon', 'Game Icon', true],
            ['hideAchievements', 'Achievements', true],
        ]],
        ['Game info', [
            ['hltb', 'HowLongToBeat'],
            ['steamRating', 'Steam Review Rating'],
        ]],
    ];
    function setOption(name, value) {
        if (settings[name] === value) return;
        settings[name] = value;
        saveSettings();
        for (const listener of settingChanges) listener(name, value);
    }

    const attached = new WeakSet();
    const observedLibraryMenus = new WeakSet();
    const currentDialog = new WeakMap();
    const libraryThemeMutes = new WeakMap();
    const lastWinnerBySelection = new Map();
    const soundtrackCollectionId = 'type-music';
    const allGamesCollectionId = 'game-roulette:all-games';
    const themeSongPluginId = 'com.bamboofury.game-theme-song';
    const themeSongMisses = new Set([
        'not_found', 'not_found_cached', 'khinsider_no_album', 'khinsider_no_tracks',
        'khinsider_no_mp3_link', 'sc_no_results', 'sc_no_good_match',
    ]);
    const themeSongTerminalErrors = new Set(['ignored', 'missing_game_name', 'skipped_after_crash']);
    const coverCache = new WeakMap();
    const pendingCardArtwork = new WeakMap();
    const tickPeakGain = 0.013;
    const finishPeakGain = 0.011;
    const outputGain = 10 ** (6 / 20);
    const pendingArtDetails = new Map();
    const reviewCache = new Map();
    const wishlistAchievementCache = new Map();

    const styles = `
        .gr-roulette-item { flex: 0 0 auto; }
        :where(.gr-trigger) {
            display: inline-flex; align-items: center; justify-content: center;
            padding: 0; border: none; color: inherit; cursor: pointer;
        }
        .gr-trigger:focus-visible { outline: 1px solid currentColor; outline-offset: -2px; }
        .gr-trigger.gr-search-trigger {
            --gr-toolbar-highlight: transparent;
            align-self: stretch; box-sizing: border-box; width: 30px;
            flex: 0 0 30px; border-radius: var(--gr-toolbar-radius, 5px);
            color: var(--gr-toolbar-icon, var(--gpStoreLightestGrey, #dcdedf));
            border: var(--gr-toolbar-border, none);
            background:
                linear-gradient(var(--gr-toolbar-highlight), var(--gr-toolbar-highlight)),
                linear-gradient(var(--gr-toolbar-fill, transparent), var(--gr-toolbar-fill, transparent))
                    var(--gr-toolbar-background, transparent);
            -webkit-app-region: no-drag;
        }
        .gr-trigger.gr-search-trigger:is(:hover, :focus-visible) {
            --gr-toolbar-highlight: color-mix(in srgb, currentColor 26%, transparent);
        }
        .gr-trigger.gr-anchor-trigger {
            flex: 0 0 30px; width: 30px; height: 30px; align-self: center;
            border-radius: 6px; background: transparent;
            color: var(--gr-anchor-color, inherit);
            -webkit-app-region: no-drag;
        }
        .gr-trigger.gr-anchor-trigger:is(:hover, :focus-visible) {
            background: color-mix(in srgb, currentColor 12%, transparent);
        }
        .gr-trigger.gr-footer-trigger { position: absolute; z-index: 1; }
        .SearchInput:has(+ .gr-search-trigger) { min-width: 0; }
        .gr-search-trigger .gr-glyph { opacity: 1; }
        .gr-search-trigger .gr-glyph::before { box-sizing: border-box; width: 15px; height: 15px; }
        .gr-glyph { position: relative; display: block; width: 30px; height: 30px; opacity: .78; }
        .gr-trigger:is(:hover, :focus-visible) .gr-glyph { opacity: 1; }
        .gr-glyph::before {
            content: ''; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
            width: 15px; height: 15px; border: 1.5px solid currentColor; border-radius: 3px;
            background: radial-gradient(circle at 28% 28%, currentColor 1px, transparent 1.4px),
                        radial-gradient(circle at 50% 50%, currentColor 1px, transparent 1.4px),
                        radial-gradient(circle at 72% 72%, currentColor 1px, transparent 1.4px);
        }
        .gr-glyph[data-stock-size]::before { box-sizing: border-box; width: 21px; height: 21px; }
        html body.se-header-actions-ready .se-list-top.gr-enhanced-trigger {
            left: calc(var(--se-list-right, calc(var(--se-rail-width) + var(--se-list-w)))
                - var(--se-space-2) - 3 * var(--se-rail-btn) - 2 * var(--se-rail-gap));
        }
        html body.se-header-actions-ready .se-list-top.gr-enhanced-trigger::before { content: none; }
        .gr-enhanced-trigger .gr-glyph { opacity: 1; }
        .gr-enhanced-trigger .gr-glyph::before {
            box-sizing: border-box; width: 17px; height: 17px;
            background-color: color-mix(in srgb, currentColor 20%, transparent);
        }
        .gr-collection-picker { position: relative; min-width: 0; max-width: min(36%, 210px); }
        .gr-collection-picker::after {
            content: ''; position: absolute; pointer-events: none;
            inset-block-start: 50%; inset-inline-end: 13px; width: 5px; height: 5px;
            border: solid currentColor; border-width: 0 1.5px 1.5px 0;
            transform: translateY(-70%) rotate(45deg);
        }
        .gr-collections {
            appearance: none; display: block; min-width: 0; max-width: 100%;
            padding: 5px 30px 5px 12px;
            color: inherit; background: var(--gr-inset); border: 1px solid var(--gr-border);
            border-radius: var(--gr-radius); font: inherit; color-scheme: inherit;
        }
        .gr-dialog:focus, .gr-dialog :is(button, select, input):focus {
            outline: none !important;
        }
        .gr-dialog [hidden] { display: none !important; }
        .gr-dialog button:disabled { opacity: .45; cursor: default; }
        .gr-dialog {
            --gr-surface: var(--gd-glass, rgb(var(--st-background, 37, 42, 51)));
            --gr-inset: var(--gd-card, rgb(var(--st-color-1, 27, 32, 41)));
            --gr-ink: var(--gd-ink, #dcdedf);
            --gr-muted: var(--gd-ink-soft, #a5adbb);
            --gr-accent: var(--gd-accent, rgb(var(--st-accent-1, 102, 192, 244)));
            --gr-border: color-mix(in srgb, var(--gr-ink) 15%, transparent);
            --gr-chip-fill: color-mix(in srgb, var(--gr-ink) 6%, transparent);
            --gr-chip-border: color-mix(in srgb, var(--gr-ink) 7%, transparent);
            --gr-radius: 4px;
            --gr-window-radius: 14px;
            --gr-cover-radius: 7px;
            color-scheme: dark;
            width: min(980px, 92vw); max-height: calc(100vh - 38px);
            box-sizing: border-box; margin: auto; padding: 0; overflow: auto; color: var(--gr-ink);
            border: 1px solid var(--gr-border); border-radius: var(--gr-window-radius);
            background: var(--gr-surface);
            box-shadow: 0 18px 60px #0008; font: 15px/1.4 "Motiva Sans", system-ui, sans-serif;
        }
        .gr-dialog::backdrop { background: rgb(0 0 0 / .62); }
        .gr-dialog[data-positioned] {
            top: var(--gr-dialog-top); bottom: auto; margin-block: 0;
            max-height: calc(100vh - var(--gr-dialog-top) - 19px);
        }
        .gr-dialog.gr-enhanced {
            --gr-surface: var(--se-surface);
            --gr-inset: var(--se-bg);
            --gr-ink: var(--se-text);
            --gr-muted: var(--se-text-muted);
            --gr-accent: var(--se-accent);
            --gr-border: var(--se-divider);
        }
        .gr-head, .gr-footer { padding: 19px 24px; }
        .gr-head { position: relative; z-index: 3; display: flex; align-items: center; gap: 12px; }
        .gr-head > div { flex: 1; min-width: 0; }
        .gr-mode-switch {
            display: inline-flex; gap: 2px; padding: 2px; flex: none;
            border: 1px solid var(--gr-border); border-radius: 7px; background: var(--gr-inset);
        }
        .gr-mode-switch button {
            padding: 4px 8px; border: 0; border-radius: 4px; background: transparent;
            color: var(--gr-muted); font: inherit; font-size: 13px; cursor: pointer;
        }
        .gr-mode-switch button[aria-pressed="true"], .gr-mode-switch button:hover:not(:disabled) {
            background: color-mix(in srgb, var(--gr-accent) 20%, var(--gr-inset)); color: var(--gr-ink);
        }
        .gr-dialog .gr-mode-switch button:focus-visible, .gr-dialog select:focus-visible {
            outline: 1px solid var(--gr-accent) !important; outline-offset: 1px;
        }
        .gr-budget {
            display: grid; gap: 3px; cursor: text;
        }
        .gr-budget small { color: var(--gr-muted); font: inherit; font-size: 12px; }
        .gr-budget input::-webkit-inner-spin-button { appearance: none; }
        .gr-budget input {
            margin-top: 4px; appearance: textfield;
            box-sizing: border-box; width: 100%; padding: 5px 8px; border-radius: 6px;
            border: 1px solid var(--gr-border); background: var(--gr-inset); color: var(--gr-ink); font: inherit;
        }
        @media (max-width: 620px) {
            .gr-head { flex-wrap: wrap; }
            .gr-head > div { flex-basis: calc(100% - 65px); }
            .gr-mode-switch, .gr-collection-picker { order: 1; }
        }
        .gr-head h2 { margin: 0; font: 400 30px/1.15 'Germania One', Georgia, serif; font-family: 'Germania One', Georgia, serif !important; }
        .gr-head p { color: var(--gr-muted); margin: 4px 0 0; overflow-wrap: anywhere; }
        .gr-head p:empty { display: none; }
        .gr-head .gr-header-icon {
            display: grid; place-items: center; flex: 0 0 20px; width: 20px; height: 30px;
            padding: 0; border: 0; color: inherit; background: transparent; box-shadow: none;
            font: 20px/1 system-ui, sans-serif; cursor: pointer;
        }
        .gr-head .gr-header-icon:is(:hover,[aria-expanded="true"]) { color: var(--gr-accent); }
        .gr-head .gr-quick-toggle { margin-inline-end: -6px; }
        .gr-quick-arrow, .gr-close-mark {
            display: block; position: relative; width: 10px; height: 8px;
        }
        .gr-quick-arrow {
            background: currentColor;
            clip-path: path("M 1.7 1 H 8.3 Q 10.4 1 9.45 2.85 Q 8 5.05 6.55 6.35 Q 5 7.8 3.45 6.35 Q 2 5.05 .55 2.85 Q -.4 1 1.7 1 Z");
        }
        .gr-close-mark::before, .gr-close-mark::after {
            content: ''; position: absolute; left: 50%; top: 50%;
            width: 10px; height: 1.5px; border-radius: 1px; background: currentColor;
            transform: translate(-50%, -50%) rotate(45deg);
        }
        .gr-close-mark::after { transform: translate(-50%, -50%) rotate(-45deg); }
        .gr-quick-toggle[aria-expanded="true"] .gr-quick-arrow { transform: rotate(180deg); }
        .gr-quick-menu, .gr-settings-dialog {
            color: var(--gr-ink); background: var(--gr-surface);
            border: 1px solid var(--gr-border); scrollbar-width: thin;
            scrollbar-color: color-mix(in srgb, var(--gr-ink) 33%, var(--gr-inset)) transparent;
            overscroll-behavior-y: contain;
        }
        @supports (color: color(from white srgb r g b / 1)) {
            .gr-quick-menu, .gr-settings-dialog {
                background: color(from var(--gr-surface) srgb r g b / 1);
            }
        }
        .gr-quick-menu {
            position: absolute; right: 30px; top: calc(50% + 23px); z-index: 1;
            box-sizing: border-box; width: min(256px, calc(100% - 46px));
            max-height: min(420px, 60vh, var(--gr-quick-menu-space, 420px)); overflow-y: auto;
            padding: 12px 14px; border-radius: 12px;
            box-shadow: 0 12px 32px #0008; font-size: 13px;
        }
        .gr-quick-menu h3 { margin: 0 0 9px; font-size: inherit; }
        .gr-quick-menu .gr-filters { border: 0; margin: 0; padding: 0; }
        .gr-quick-menu-footer { border-top: 1px solid var(--gr-border); margin-top: 10px; padding-top: 10px; }
        .gr-quick-menu-footer .gr-action { width: 100%; }
        .gr-settings-dialog {
            box-sizing: border-box; width: min(380px, calc(100vw - 32px));
            max-height: calc(100vh - 38px); padding: 16px 18px;
            border-radius: var(--gr-window-radius); box-shadow: 0 18px 60px #0008; font: inherit;
        }
        .gr-settings-dialog::backdrop { background: rgb(0 0 0 / .28); }
        .gr-settings-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .gr-settings-header h3 { margin: 0; font-size: 17px; }
        .gr-settings-header .gr-action { min-inline-size: 0; min-block-size: 30px; }
        .gr-settings-group { border-top: 1px solid var(--gr-border); margin-top: 12px; padding-top: 9px; }
        .gr-settings-group h4 { margin: 0 0 3px; color: var(--gr-muted); font-size: 12px; font-weight: 600; }
        .gr-setting-row {
            display: flex; align-items: center; justify-content: space-between; gap: 10px;
            min-height: 32px; font-size: 13px; cursor: pointer;
        }
        .gr-setting-row:has(:disabled) { color: var(--gr-muted); cursor: default; }
        .gr-setting-switch { appearance: none; position: relative; flex: 0 0 34px; height: 19px; margin: 0;
            border: 1px solid var(--gr-border); border-radius: 20px; background: var(--gr-inset); cursor: pointer; }
        .gr-setting-switch::before { content: ''; position: absolute; inset-block: 2px; inset-inline-start: 2px;
            aspect-ratio: 1; border-radius: 50%; background: var(--gr-ink); }
        .gr-setting-switch:checked { background: color-mix(in srgb, var(--gr-accent) 38%, var(--gr-inset)); border-color: var(--gr-accent); }
        .gr-setting-switch:checked::before { inset-inline: auto 2px; }
        .gr-setting-switch:disabled { opacity: .5; cursor: default; }
        @media (forced-colors: active) {
            .gr-setting-switch { appearance: auto; }
            .gr-setting-switch::before { display: none; }
        }
        .gr-time-filter { border: 0; border-top: 1px solid var(--gr-border); min-inline-size: 0; margin: 10px 0 0; padding: 9px 0 0; }
        .gr-time-filter label { display: flex; justify-content: space-between; gap: 8px; }
        .gr-time-filter output { color: var(--gr-accent); }
        .gr-time-filter {
            --gr-time-track-inset: 24px;
            --gr-time-thumb-radius: 7px;
        }
        .gr-time-filter input[type="range"] {
            display: block; width: calc(100% - 2 * var(--gr-time-track-inset));
            margin: 6px var(--gr-time-track-inset) 2px; accent-color: var(--gr-accent);
        }
        .gr-time-ticks {
            position: relative; min-height: 1.3em;
            margin-inline: calc(var(--gr-time-track-inset) + var(--gr-time-thumb-radius));
        }
        .gr-time-ticks > span { position: absolute; left: var(--gr-time-stop); transform: translateX(-50%); white-space: nowrap; }
        .gr-time-ticks > span:nth-child(1) { --gr-time-stop: 0%; }
        .gr-time-ticks > span:nth-child(2) { --gr-time-stop: calc(100% / 3); }
        .gr-time-ticks > span:nth-child(3) { --gr-time-stop: calc(200% / 3); }
        .gr-time-ticks > span:nth-child(4) { --gr-time-stop: 100%; }
        .gr-time-ticks, .gr-time-status { color: var(--gr-muted); font-size: 12px; }
        .gr-time-status { margin: 7px 0 0; }
        .gr-quick-toggle[data-time-filter] { color: var(--gr-accent); }
        .gr-dialog .gr-header-icon:focus-visible, .gr-dialog .gr-quick-menu input:focus-visible,
        .gr-dialog .gr-setting-switch:focus-visible {
            outline: 2px solid var(--gr-accent) !important; outline-offset: 2px;
        }
        @media (max-width: 460px) {
            .gr-head { gap: 6px; padding-inline: 12px; }
            .gr-head h2 { font-size: 22px; }
            .gr-collections { font-size: 13px; }
        }
        .gr-field { position: relative; padding-block: 14px; background: var(--gr-inset); overflow: hidden; }
        .gr-reel { position: relative; z-index: 0; overflow: hidden; }
        .gr-field:has(> .gr-reel:not([hidden]))::after {
            content: ''; position: absolute; inset: 0; z-index: 1; pointer-events: none;
            background: linear-gradient(to right,
                rgb(0 0 0 / .86), rgb(0 0 0 / .45) 7%, transparent 18%,
                transparent 82%, rgb(0 0 0 / .45) 93%, rgb(0 0 0 / .86));
        }
        .gr-track {
            position: relative; display: flex; align-items: center; width: max-content; min-height: 160px;
            gap: 16px; padding-block: 7px; will-change: transform;
        }
        .gr-card {
            box-sizing: border-box; flex: none; position: relative; display: grid; place-items: center;
            width: clamp(84px, min(17.5vw, 27vh), 148px); aspect-ratio: 2 / 3; overflow: hidden; margin: 0;
            border: 1px solid var(--gr-border); border-radius: var(--gr-cover-radius);
            background: var(--gr-surface);
            transition: transform .2s ease;
        }
        .gr-card-art { position: absolute; inset: 0; transition: filter .2s ease; }
        .gr-card-art::after {
            content: ''; position: absolute; inset: 0; pointer-events: none;
            background: rgb(0 0 0 / .68); opacity: 0; transition: opacity .2s ease;
        }
        .gr-cover-fallback {
            position: absolute; inset: 0; display: grid; grid-template-rows: 1fr auto; align-items: center;
            gap: 5px; padding: 9px 7px; text-align: center;
            background: radial-gradient(ellipse at 45% 20%, var(--gr-border), transparent 68%), var(--gr-inset);
        }
        .gr-cover-fallback b {
            margin: auto; display: grid; place-items: center; width: 58%; aspect-ratio: 1;
            color: var(--gr-accent); border: 1px solid var(--gr-border); border-radius: 50%;
            font: 400 27px/1 "Germania One", Georgia, serif;
        }
        .gr-cover-title {
            display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3;
            overflow: hidden; overflow-wrap: anywhere; font-size: 11px;
        }
        .gr-card.gr-card-wide img {
            inset-block: 0 auto; height: 72%; object-fit: contain;
        }
        .gr-card-wide .gr-cover-fallback b { visibility: hidden; }
        .gr-card img {
            position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
        }
        .gr-track[data-spin-cards] .gr-card img:not(.gr-cover-sharp-layer) {
            filter: blur(.7px);
        }
        .gr-cover-sharp-layer { opacity: 0; will-change: opacity; transition: opacity 160ms ease-in-out; }
        .is-center .gr-cover-sharp-layer { opacity: .7; }
        .gr-cover-settling .gr-cover-sharp-layer, .gr-winner .gr-cover-sharp-layer { opacity: 1; }
        .gr-track[data-highlight] .gr-card:not(.is-center) { transform: scale(.94); }
        .gr-track[data-highlight] .gr-card:not(.is-center) .gr-card-art::after { opacity: 1; }
        .gr-track[data-highlight] .gr-card.is-center {
            z-index: 4; transform: scale(1.03);
        }
        .gr-track[data-highlight] .gr-card.is-center:has(> .gr-card-tilt) {
            transform: none; transition: none;
        }
        .gr-card.is-center .gr-card-art { filter: saturate(1.05) brightness(1.05); }
        .gr-card:has(> .gr-card-tilt) { overflow: visible; border-color: transparent; background: transparent; }
        .gr-card-tilt { position: absolute; z-index: 3; inset: 0; border-radius: inherit; pointer-events: none; }
        @media (prefers-reduced-motion: no-preference) {
            .gr-card-tilt { transition: transform 180ms ease-out; }
            .gr-winner:not([data-turned]) .gr-card-tilt[data-tilting] {
                transform: perspective(700px) rotateX(var(--gr-tilt-x)) rotateY(var(--gr-tilt-y));
            }
        }
        .gr-card-turn {
            position: absolute; inset: calc(-1px - 1.5%); border-radius: inherit; perspective: 650px;
        }
        .gr-card-turn > :is(.gr-card-art, .gr-card-description) {
            position: absolute; inset: 0; box-sizing: border-box; border-radius: inherit;
            backface-visibility: hidden; overflow: hidden; transform: none;
        }
        .gr-card:not([data-turned]) .gr-card-turn > .gr-card-description { transform: rotateY(-180deg); }
        .gr-card[data-turned] .gr-card-turn > .gr-card-art { transform: rotateY(180deg); }
        @media (prefers-reduced-motion: no-preference) {
            .gr-card-turn > :is(.gr-card-art, .gr-card-description) {
                transition: transform 390ms cubic-bezier(.36, .12, .23, 1);
            }
        }
        .gr-card-turn > .gr-card-art::after {
            z-index: 2; background: transparent; opacity: 1;
            border: 2px solid var(--gr-accent); border-radius: inherit;
        }
        .gr-card-description, .gr-details-dialog { --gr-card-back-surface: var(--gr-surface); }
        .gr-card-description {
            --gr-orbit-line: color-mix(in srgb, var(--gr-accent) 68%, var(--gr-ink));
            display: grid; grid-template-columns: minmax(0, 1fr); align-content: center;
            justify-items: center; padding: 8px 7px;
            border: 2px solid var(--gr-orbit-line); color: var(--gr-ink);
            background: linear-gradient(155deg,
                color-mix(in srgb, var(--gr-accent) 11%, var(--gr-card-back-surface)),
                var(--gr-card-back-surface) 70%);
        }
        .gr-card-orbit {
            position: relative; inline-size: min(91%, 112px);
            aspect-ratio: 1.28; margin-block-end: 6px; color: var(--gr-orbit-line);
        }
        .gr-card-orbit::before, .gr-card-orbit::after {
            content: ''; position: absolute; inset: 20% 1%; border: 1px solid currentColor;
            border-radius: 50%; transform: rotate(-31deg);
        }
        .gr-card-orbit::after { transform: rotate(-40deg) scaleX(.95); opacity: .43; }
        .gr-orbit-die {
            position: absolute; z-index: 1; inset: 29% 33% auto; aspect-ratio: 1;
            border: 1px solid currentColor; border-radius: 21%;
            background:
                radial-gradient(circle closest-side at 25% 25%, var(--gr-ink) 24%, transparent 32%),
                radial-gradient(circle closest-side at 75% 25%, var(--gr-ink) 24%, transparent 32%),
                radial-gradient(circle closest-side at 50% 50%, var(--gr-orbit-line) 12%, transparent 16%),
                radial-gradient(circle closest-side at 25% 75%, var(--gr-ink) 24%, transparent 32%),
                radial-gradient(circle closest-side at 75% 75%, var(--gr-ink) 24%, transparent 32%),
                var(--gr-card-back-surface);
        }
        .gr-orbit-star {
            position: absolute; inline-size: 15%; aspect-ratio: 1; background: currentColor;
            clip-path: polygon(50% 0, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0 50%, 39% 39%);
        }
        .gr-orbit-star:nth-of-type(2) { inset: 0 10% auto auto; }
        .gr-orbit-star:nth-of-type(3) { inset: auto auto 3% 12%; }
        .gr-orbit-star:nth-of-type(4) { inset: 17% auto auto 16%; inline-size: 8%; opacity: .8; }
        .gr-orbit-star:nth-of-type(5) { inset: auto 16% 7% auto; inline-size: 8%; opacity: .65; }
        .gr-card-back-title {
            margin: 0; text-align: center;
            font: 400 clamp(12px, 2.4vw, 17px)/1.15 "Germania One", Georgia, serif;
            font-family: "Germania One", Georgia, serif !important;
        }
        @supports (color: color(from white srgb r g b / 1)) {
            .gr-card-description, .gr-details-dialog {
                --gr-card-back-surface: color(from var(--gr-surface) srgb r g b / 1);
            }
        }
        .gr-dialog .gr-card-turn-button {
            position: absolute; z-index: 2; inset: 0; border-radius: inherit;
            padding: 0; border: 0; background: transparent; cursor: pointer;
        }
        .gr-dialog .gr-card-turn-button:focus-visible { outline: none; }
        .gr-card:has(> .gr-card-turn-button:focus-visible) .gr-card-description,
        .gr-card:has(> .gr-card-turn-button:focus-visible) .gr-card-turn > .gr-card-art::after {
            border-color: var(--gr-ink);
        }
        .gr-details-dialog {
            box-sizing: border-box; inline-size: min(460px, calc(100vw - 28px));
            max-block-size: min(420px, calc(100dvh - 28px));
            margin: auto; padding: 14px; overflow: visible;
            border: 2px solid transparent; border-radius: 12px;
            background: transparent; color: var(--gr-ink); color-scheme: inherit;
            user-select: none;
        }
        .gr-details-dialog[open] {
            display: grid; grid-template: minmax(0, 1fr) auto auto / minmax(0, 1fr);
            gap: 12px clamp(10px, 2.8vw, 18px);
        }
        .gr-details-dialog:not(:has(.gr-details-gallery:not([hidden]))) .gr-details-media {
            grid-row: 2; grid-column: 1;
            padding-block-start: 8px; border-block-start: 1px solid var(--gr-border);
        }
        .gr-details-dialog[open]:has(> .gr-details-media[hidden]) {
            grid-template-rows: minmax(0, 1fr) auto;
        }
        .gr-details-dialog:has(.gr-details-gallery:not([hidden])) {
            inline-size: min(680px, calc(100vw - 28px));
            grid-template: minmax(0, 1fr) auto / minmax(0, 1.06fr) minmax(0, 1fr);
        }
        .gr-details-dialog:has(.gr-details-gallery:not([hidden])) .gr-details-media {
            grid-row: 1 / -1; grid-column: 1;
        }
        .gr-details-dialog:has(.gr-details-gallery:not([hidden])) :is(.gr-details-text, .gr-details-collapse) {
            grid-column: 2;
        }
        .gr-details-dialog:has(.gr-details-gallery:not([hidden])) .gr-details-collapse {
            grid-row: 2;
        }
        .gr-details-dialog::backdrop { background: transparent; }
        .gr-details-dialog:focus { outline: none; }
        .gr-details-frame {
            --gr-details-outline: color-mix(in srgb, var(--gr-ink) 18%, var(--gr-card-back-surface));
            position: absolute; inset: -2px; z-index: -1; overflow: hidden; pointer-events: none;
            border: 1px solid var(--gr-details-outline); border-radius: inherit;
            background: var(--gr-card-back-surface); box-shadow: 0 16px 48px rgb(0 0 0 / .48);
        }
        .gr-details-media, .gr-details-text {
            min-block-size: 0; overflow: auto; overscroll-behavior: contain;
            scrollbar-width: thin; scrollbar-color: var(--gr-muted) transparent;
        }
        .gr-details-gallery {
            position: relative; overflow: hidden; isolation: isolate;
            aspect-ratio: 16 / 9; max-block-size: 46dvh;
            border-radius: 6px; background: var(--gr-inset);
        }
        .gr-details-gallery img {
            position: absolute; inset: 0; inline-size: 100%; block-size: 100%;
            object-fit: contain; opacity: 0;
        }
        .gr-details-gallery img[data-previous] { opacity: 1; z-index: 1; }
        .gr-details-gallery img[data-current] { opacity: 1; z-index: 2; }
        .gr-dialog .gr-gallery-expand {
            position: absolute; z-index: 3; inset: 0; display: grid; place-items: center;
            inline-size: 100%; padding: 0; border: 0; border-radius: inherit;
            background: transparent; color: white; cursor: zoom-in;
        }
        .gr-gallery-expand span {
            font: 30px/1 "Segoe UI Symbol", sans-serif; text-shadow: 0 1px 5px #000;
            opacity: 0;
        }
        .gr-gallery-expand:is(:hover, :focus-visible) span { opacity: 1; }
        .gr-dialog .gr-gallery-expand:focus-visible {
            outline: 1px solid var(--gr-accent) !important; outline-offset: -2px;
        }
        @media (hover: none) { .gr-gallery-expand span { opacity: 1; } }
        .gr-gallery-viewer {
            --gr-gallery-ratio: calc(16 / 9);
            position: fixed; box-sizing: border-box;
            inline-size: min(760px, 86vw, calc(65dvh * var(--gr-gallery-ratio)));
            aspect-ratio: var(--gr-gallery-ratio); margin: auto; padding: 0; border: 0; border-radius: 14px;
            background: var(--gr-card-back-surface); overflow: hidden; user-select: none;
            outline: 1px solid color-mix(in srgb, var(--gr-ink) 20%, var(--gr-card-back-surface));
            box-shadow: 0 12px 32px rgb(0 0 0 / .55);
        }
        .gr-gallery-viewer[open] {
            display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center;
        }
        .gr-gallery-viewer::backdrop { background: rgb(8 9 13 / .5); }
        .gr-gallery-viewer[data-closing]::backdrop { opacity: 0; }
        .gr-gallery-viewer img {
            display: block; inline-size: 100%; block-size: 100%;
            max-inline-size: 100%; max-block-size: 100%;
            object-fit: contain; border-radius: inherit;
        }
        .gr-dialog .gr-gallery-control {
            position: absolute; z-index: 1; display: grid; place-items: center;
            box-sizing: border-box; inline-size: 28px; block-size: 28px;
            padding: 0; border: 0; border-radius: 50%;
            background: rgb(10 12 18 / .48);
            box-shadow: 0 2px 8px rgb(0 0 0 / .4), inset 0 0 0 1px rgb(255 255 255 / .12);
            color: white; cursor: pointer;
            transition: background-color 140ms ease, box-shadow 140ms ease, transform 110ms ease, color 140ms ease;
        }
        .gr-gallery-mark {
            grid-area: 1 / 1; display: block; inline-size: 14px; block-size: 14px;
            filter: drop-shadow(0 0 1px #000) drop-shadow(0 1px 2px rgb(0 0 0 / .8));
            pointer-events: none;
        }
        .gr-gallery-mark::before {
            content: ''; display: block; inline-size: 100%; block-size: 100%; background: currentColor;
        }
        .gr-gallery-step .gr-gallery-mark { inline-size: 10px; }
        .gr-gallery-step .gr-gallery-mark::before {
            clip-path: path("M 2.8 1.3 L 8.5 6.2 Q 9.4 7 8.5 7.8 L 2.8 12.7 Q 2 13.4 1.3 12.6 Q .6 11.8 1.4 11.1 L 6.1 7 L 1.4 2.9 Q .6 2.2 1.3 1.4 Q 2 .6 2.8 1.3 Z");
        }
        .gr-gallery-prev .gr-gallery-mark { transform: translateX(-1px); }
        .gr-gallery-next .gr-gallery-mark { transform: translateX(1px); }
        .gr-gallery-prev .gr-gallery-mark::before { transform: scaleX(-1); }
        .gr-gallery-close .gr-gallery-mark::before {
            clip-path: polygon(16% 5%, 50% 39%, 84% 5%, 95% 16%, 61% 50%, 95% 84%, 84% 95%, 50% 61%, 16% 95%, 5% 84%, 39% 50%, 5% 16%);
        }
        .gr-dialog .gr-gallery-close { inset: 8px 8px auto auto; }
        .gr-dialog .gr-gallery-step { inset-block: 0; margin-block: auto; }
        .gr-dialog .gr-gallery-prev { inset-inline-start: 8px; }
        .gr-dialog .gr-gallery-next { inset-inline-end: 8px; }
        .gr-dialog .gr-gallery-control:hover {
            background: rgb(10 12 18 / .78);
            box-shadow: 0 2px 10px rgb(0 0 0 / .5), inset 0 0 0 1px rgb(255 255 255 / .26);
            color: var(--gr-accent); transform: scale(1.06);
        }
        .gr-dialog .gr-gallery-control:active {
            background: color-mix(in srgb, var(--gr-accent) 28%, rgb(10 12 18 / .85));
            box-shadow: 0 2px 8px rgb(0 0 0 / .45), inset 0 0 0 1px var(--gr-accent);
            transform: scale(.92);
        }
        .gr-gallery-control:hover .gr-gallery-mark {
            filter: drop-shadow(0 0 2px #000) drop-shadow(0 1px 3px #000);
        }
        .gr-dialog .gr-gallery-control:focus-visible { color: var(--gr-accent); }
        @media (forced-colors: active) {
            .gr-dialog .gr-gallery-control:focus-visible {
                outline: 1px solid Highlight !important; outline-offset: -4px;
            }
        }
        @media (prefers-reduced-motion: no-preference) {
            .gr-details-gallery img[data-current] { transition: opacity 320ms ease-in-out; }
            .gr-gallery-expand span { transition: opacity 140ms ease-out; }
            .gr-gallery-viewer::backdrop { transition: opacity 190ms ease; }
            @starting-style { .gr-gallery-viewer[open]::backdrop { opacity: 0; } }
        }
        .gr-details-dialog :is(.gr-details-facts, .gr-details-text) {
            font-family: system-ui, sans-serif;
        }
        .gr-details-facts {
            display: grid; grid-template-columns: max-content minmax(0, 1fr);
            gap: 5px 12px; margin: 0; font-size: 12px; line-height: 1.4;
        }
        .gr-details-gallery:not([hidden]) + .gr-details-facts {
            margin-block-start: 8px; padding-block-start: 7px; border-block-start: 1px solid var(--gr-border);
        }
        .gr-details-facts > div { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; }
        .gr-details-facts dt { color: var(--gr-muted); }
        .gr-details-facts dd { min-inline-size: 0; margin: 0; overflow-wrap: anywhere; }
        .gr-details-text {
            grid-row: 1; grid-column: 1;
            margin: 0; padding-inline-end: 4px; white-space: pre-wrap; overflow-wrap: anywhere;
            font-weight: 400; font-size: 15px; line-height: 1.5;
        }
        @media (max-width: 500px) {
            .gr-details-dialog:has(.gr-details-gallery:not([hidden])) {
                padding: 11px; gap: 10px; grid-template-columns: minmax(0, 45%) minmax(0, 1fr);
            }
            .gr-details-facts { grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); gap: 5px 6px; font-size: 11px; }
            .gr-details-text { font-size: 13px; }
        }
        .gr-details-text:focus { outline: none; }
        .gr-dialog .gr-details-collapse {
            grid-row: 3; grid-column: 1; justify-self: end; align-self: end;
        }
        .gr-details-dialog:has(> .gr-details-media[hidden]) .gr-details-collapse { grid-row: 2; }
        .gr-card-outline {
            position: absolute; top: 50%; left: 0; z-index: 2; box-sizing: border-box;
            translate: 0 -50%;
            border-radius: var(--gr-cover-radius); pointer-events: none; will-change: transform;
        }
        .gr-card-outline > span {
            position: absolute; inset: 0; box-sizing: border-box;
            border: 2px solid var(--gr-accent); border-radius: inherit;
            transition: opacity 120ms ease-out;
        }
        .gr-field:has(.gr-card-turn) .gr-card-outline > span { visibility: hidden; }
        .gr-field[data-spinning] .gr-card-outline.is-settling > span {
            opacity: .5;
            filter: blur(.5px);
        }
        .gr-card-outline::before {
            content: ''; position: absolute; inset: -1px; border-radius: inherit;
            box-shadow: 0 0 24px color-mix(in srgb, var(--gr-accent) 38%, transparent), 0 8px 24px rgb(0 0 0 / .55);
            opacity: var(--gr-glow-opacity, 1);
        }
        .gr-footer[data-hide-banner] > .gr-winner-backdrop { display: none; }
        .gr-footer[data-hide-icon] .gr-winner-icon, .gr-footer[data-hide-rating] .gr-review-rating { display: none; }
        .gr-pointer {
            position: absolute; z-index: 3; inset-block: 0; inset-inline-start: 50%; width: 0;
            pointer-events: none;
        }
        .gr-pointer::before, .gr-pointer::after {
            content: ''; position: absolute; left: -7px; border-inline: 7px solid transparent;
        }
        .gr-pointer::before, .gr-pointer::after {
            filter: drop-shadow(0 0 8px color-mix(in srgb, var(--gr-accent) 90%, transparent));
        }
        .gr-pointer::before { top: 6px; border-top: 8px solid var(--gr-accent); }
        .gr-pointer::after { bottom: 6px; border-bottom: 8px solid var(--gr-accent); }
        @media (prefers-reduced-motion: no-preference) {
            .gr-field:not([data-spinning]) .gr-winner:not([data-turned]) .gr-card-art:has(img)::before {
                content: ''; position: absolute; inset: -20% -60%; z-index: 1; pointer-events: none;
                --gr-glass-light: color-mix(in srgb, var(--gr-accent) 42%, white);
                background: linear-gradient(117deg, transparent 40%,
                    color-mix(in srgb, var(--gr-accent) 22%, transparent) 45%,
                    color-mix(in srgb, var(--gr-glass-light) 41%, transparent) 50%,
                    rgb(255 255 255 / .52) 52%,
                    color-mix(in srgb, var(--gr-glass-light) 22%, transparent) 55%, transparent 60%);
                animation: gr-winner-glass 4.8s cubic-bezier(.49, .08, .45, .92) -1s infinite;
            }
            .gr-field:not([data-spinning]):has(.gr-winner:not(.gr-restored)) .gr-pointer {
                animation: gr-pointer-flash 420ms ease-out;
            }
            .gr-field:not([data-spinning]):has(.gr-winner:not(.gr-restored)) .gr-card-outline::after {
                content: ''; position: absolute; inset: -1px; border-radius: inherit;
                box-shadow: 0 0 18px 2px color-mix(in srgb, var(--gr-accent) 82%, transparent);
                opacity: 0; animation: gr-winner-glow 540ms ease-out;
            }
        }
        @keyframes gr-pointer-flash {
            from { filter: brightness(1.45) drop-shadow(0 0 5px var(--gr-accent)); }
        }
        @keyframes gr-winner-glow {
            from { opacity: 1; }
        }
        @keyframes gr-winner-glass {
            0% { transform: translateX(-67%); }
            74%, 100% { transform: translateX(67%); }
        }
        .gr-footer {
            --gr-chip-height: 31px;
            position: relative; isolation: isolate; display: flex; align-items: center;
            flex-wrap: wrap; justify-content: flex-end; gap: 12px 16px; padding-block-start: 25px;
            box-sizing: border-box; min-block-size: clamp(126px, min(14.1vw, 29vh), 150px);
            align-content: center;
        }
        .gr-spin-status {
            position: absolute; inline-size: 1px; block-size: 1px;
            overflow: hidden; clip-path: inset(50%); white-space: nowrap;
        }
        .gr-dice-stage {
            position: absolute; inset: 0; display: grid; place-items: center;
            pointer-events: none;
        }
        .gr-dice {
            display: block; inline-size: 56px; block-size: 56px; color: var(--gr-accent);
        }
        .gr-winner-backdrop { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
        .gr-winner-backdrop::before {
            content: ''; position: absolute; z-index: -1; pointer-events: none;
            inset: 0 16% 0 0; background: var(--gr-winner-art, none) center 55% / cover;
            filter: blur(22px) saturate(2) brightness(.66); opacity: .55; clip-path: inset(0);
            mask-image: linear-gradient(to right, #000 28%, transparent 96%), linear-gradient(to bottom, #000 34%, transparent 100%);
            mask-composite: intersect;
        }
        .gr-footer[data-winner-banner] > .gr-winner-backdrop::before {
            inset: 0;
            z-index: -2;
            background: var(--gr-winner-art) center 52% / cover no-repeat;
            filter: saturate(1.32); opacity: 1; mask-image: none;
        }
        .gr-footer[data-winner-banner] > .gr-winner-backdrop::after {
            content: ''; position: absolute; z-index: -1; pointer-events: none; inset: 0;
            background:
                linear-gradient(90deg, black,
                    rgb(0 0 0 / 93%) 17%,
                    rgb(0 0 0 / 33%) 42%,
                    transparent 50% 63%,
                    rgb(0 0 0 / 39%) 72%,
                    rgb(0 0 0 / 75%) 85%, black),
                linear-gradient(0deg, black,
                    rgb(0 0 0 / 60%) 28%,
                    rgb(0 0 0 / 15%) 50%,
                    rgb(0 0 0 / 10%) 75%);
        }
        .gr-dialog button.gr-action {
            display: inline-flex; align-items: center; justify-content: center; gap: 7px;
            box-sizing: border-box; flex: 0 0 auto;
            min-inline-size: 92px; min-block-size: 35px; padding: 0 16px;
            font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
            border: 1px solid var(--gr-chip-border); border-radius: 999px !important;
            backdrop-filter: blur(8px);
            box-shadow: none !important; text-shadow: none !important;
            background: var(--gr-chip-fill) !important;
            color: var(--gr-ink) !important;
        }
        .gr-dialog .gr-action:hover:not(:disabled) {
            background: color-mix(in srgb, var(--gr-ink) 11%, transparent) !important;
        }
        .gr-dialog .gr-action:focus-visible { outline: 1px solid var(--gr-accent) !important; outline-offset: 2px; }
        .gr-dialog .gr-action.gr-details-collapse:focus-visible {
            outline: none !important;
            background: color-mix(in srgb, var(--gr-ink) 15%, transparent) !important;
        }
        .gr-spin { position: relative; }
        .gr-field[data-spinning] + .gr-footer > .gr-spin { visibility: hidden; }
        @media (prefers-reduced-motion: no-preference) {
            .gr-dialog .gr-action:active:not(:disabled, [aria-disabled="true"]) { transform: scale(.97); }
        }
        @media (hover: hover) and (prefers-reduced-motion: no-preference) {
            .gr-spin:hover:not(:disabled)::after {
                content: ''; position: absolute; inset: 0;
                border-radius: inherit; pointer-events: none;
                box-shadow: inset 0 0 2px 1px color-mix(in srgb, var(--gr-accent) 62%, white);
                mask: linear-gradient(90deg, transparent 32%, rgb(0 0 0 / .28) 40%, black 45% 51%,
                    rgb(0 0 0 / .28) 56%, transparent 64%) 100% 0 / 250% 100% no-repeat,
                    linear-gradient(black, rgb(0 0 0 / .78) 20%, rgb(0 0 0 / .24) 37%, transparent 52%);
                mask-composite: intersect;
                animation: gr-spin-edge-sweep 760ms ease-out both;
            }
        }
        @keyframes gr-spin-edge-sweep {
            from { opacity: 0; mask-position: 100% 0, 0 0; }
            23%, 51% { opacity: 1; }
            68% { opacity: .65; }
            85% { opacity: .12; }
            to { opacity: 0; mask-position: 0% 0, 0 0; }
        }
        .gr-spin-icon::before { content: "↻"; display: block; font: 18px/1 system-ui, sans-serif; color: var(--gr-accent); }
        .gr-play-icon { color: #a7cc75; }
        .gr-outcome {
            flex: 0 0 100%; min-width: 0; display: flex; align-items: center;
            flex-wrap: wrap; justify-content: space-between; gap: 8px 18px;
        }
        .gr-result { min-height: 25px; min-width: 0; margin: 0; flex: 1 1 16rem; overflow-wrap: anywhere; font-size: 15px; font-weight: 400; }
        .gr-times {
            display: flex; flex-wrap: wrap; gap: 6px 8px; margin: 0; max-inline-size: 100%;
            color: var(--gr-muted); font-size: 12px;
        }
        .gr-metrics {
            display: flex; flex: 1 1 auto; align-items: center; flex-wrap: wrap; gap: 6px 8px; min-width: 0;
        }
        .gr-times > span:not(.gr-times-loading), .gr-achievements, .gr-wishlist-price {
            box-sizing: border-box; min-block-size: var(--gr-chip-height);
            border-radius: 999px; background: var(--gr-chip-fill);
            border: 1px solid var(--gr-chip-border);
            backdrop-filter: blur(8px);
        }
        .gr-times > span:not(.gr-times-loading), .gr-achievements, .gr-wishlist-price {
            display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px;
            line-height: 16px;
        }
        .gr-wishlist-price { gap: 5px; font-size: 13px; white-space: nowrap; }
        .gr-wishlist-price s { color: var(--gr-muted); font-size: 12px; }
        .gr-wishlist-price .gr-discount { color: #a7cc75; font-weight: 600; }
        .gr-dialog[data-wishlist] :is(.gr-metrics, .gr-times) { column-gap: 6px; }
        .gr-dialog[data-wishlist] :is(.gr-wishlist-price, .gr-achievements, .gr-times > span:not(.gr-times-loading)) {
            padding-inline: 8px;
        }
        .gr-metric-text { white-space: nowrap; }
        .gr-metric-text strong { margin-inline-start: 2px; }
        .gr-times strong, .gr-achievement-count { color: var(--gr-ink); font-size: 13px; line-height: inherit; font-weight: 600; font-variant-numeric: tabular-nums; }
        .gr-footer[data-hide-achievements] .gr-achievements { display: none; }
        .gr-achievements svg { width: 16px; height: 16px; color: #d5af6f; flex: none; }
        @media (max-width: 600px) {
            .gr-outcome { display: grid; }
        }
        .gr-times-loading { display: inline-flex; align-items: center; gap: 6px; }
        .gr-times-loading::before {
            content: ''; inline-size: 9px; block-size: 9px;
            border: 1.5px solid var(--gr-border); border-top-color: var(--gr-accent);
            border-radius: 50%; animation: gr-times-spin 800ms linear infinite;
        }
        @keyframes gr-times-spin { to { transform: rotate(1turn); } }
        .gr-result[data-winner] {
            font: 400 24px/1.2 "Germania One", Georgia, serif;
            font-family: "Germania One", Georgia, serif !important;
            animation: gr-result-in 280ms ease-out;
        }
        .gr-result[data-winner][data-title-fallback] { font-family: Georgia, serif !important; }
        .gr-result[data-winner] sup { font-size: .54em; line-height: 0; }
        .gr-result:has(.gr-winner-icon) { display: flex; align-items: center; gap: 10px; }
        .gr-winner-icon { display: block; flex: none; inline-size: 32px; block-size: 32px; border-radius: 5px; object-fit: contain; }
        .gr-winner-name { min-inline-size: 0; font-family: inherit !important; }
        .gr-dialog a.gr-winner-name, .gr-dialog a.gr-winner-name:hover {
            color: inherit; text-decoration: none; cursor: pointer;
        }
        .gr-dialog a.gr-winner-name:focus-visible { outline: 1px solid var(--gr-accent); outline-offset: 3px; }
        .gr-review-rating {
            --gr-review-track: color-mix(in srgb, var(--gr-muted) 38%, var(--gr-surface));
            --gr-review-color: #87bf90;
            display: inline-block; position: relative; vertical-align: middle;
            inline-size: 23px; block-size: 23px; margin-inline-start: 10px;
            border-radius: 50%;
            background: conic-gradient(from 225deg,
                var(--gr-review-color) 0 var(--gr-review-fill),
                var(--gr-review-track) var(--gr-review-fill) 75%, transparent 75%);
        }
        .gr-review-rating[data-sentiment="mixed"] { --gr-review-color: #daad69; }
        .gr-review-rating[data-sentiment="negative"] { --gr-review-color: #e38480; }
        .gr-review-rating::before {
            content: ''; position: absolute; inset: 2px; border-radius: inherit;
            background: var(--gr-surface);
        }
        .gr-review-rating::after {
            content: ''; position: absolute; left: 50%; top: 51%;
            width: 13px; height: 13px; translate: -50% -50%;
            background: var(--gr-ink);
            clip-path: polygon(evenodd, 50.000% 2.000%, 63.519% 31.393%, 95.651% 35.167%, 71.874% 57.107%, 78.214% 88.833%, 50.000% 73.000%, 21.786% 88.833%, 28.126% 57.107%, 4.349% 35.167%, 36.481% 31.393%, 50.000% 2.000%, 50.000% 21.145%, 58.127% 38.814%, 77.443% 41.083%, 63.150% 54.273%, 66.961% 73.344%, 50.000% 63.826%, 33.039% 73.344%, 36.850% 54.273%, 22.557% 41.083%, 41.873% 38.814%, 50.000% 21.145%);
        }
        .gr-result:has(.gr-winner-logo) { display: grid; justify-items: start; gap: 2px; }
        .gr-result .gr-winner-caption {
            font: 400 18px/1.2 'Germania One', Georgia, serif;
            font-family: 'Germania One', Georgia, serif !important;
        }
        .gr-result[data-title-fallback] .gr-winner-caption { font-family: Georgia, serif !important; }
        .gr-winner-logo {
            display: block; position: relative; overflow: hidden; max-inline-size: 100%;
            filter: drop-shadow(0 2px 3px #0009);
        }
        .gr-winner-logo img { position: absolute; display: block; max-width: none; max-height: none; }
        @keyframes gr-result-in {
            from { opacity: 0; transform: translateY(4px); }
            to { opacity: 1; transform: translateY(0); }
        }
        @media (prefers-reduced-motion: reduce) {
            .gr-card, .gr-card-art, .gr-card-art::after, .gr-card-outline { transition: none; }
            .gr-result[data-winner] { animation: none; }
            .gr-times-loading::before { animation: none; }
        }
        .gr-filters { margin-block-start: 8px; padding-block-start: 9px; border-top: 1px solid var(--gr-border); display: flex; flex-wrap: wrap; gap: 8px; }
        .gr-filter {
            position: relative; display: inline-flex; align-items: center; gap: 7px;
            padding: 6px 13px; border-radius: 999px; cursor: pointer; user-select: none;
            font-size: 13px; font-weight: 500; color: var(--gr-muted);
            background: color-mix(in srgb, var(--gr-ink) 6%, transparent);
            border: 1px solid color-mix(in srgb, var(--gr-ink) 7%, transparent);
            backdrop-filter: blur(8px);
            transition: all 180ms ease;
        }
        .gr-filter:focus-within { outline: 2px solid var(--gr-accent); outline-offset: 2px; }
        .gr-filter:hover {
            background: color-mix(in srgb, var(--gr-ink) 10%, transparent);
            border-color: color-mix(in srgb, var(--gr-ink) 14%, transparent);
            color: var(--gr-ink);
        }
        .gr-filter:has(input:checked) {
            background: color-mix(in srgb, var(--gr-accent) 18%, transparent);
            border-color: color-mix(in srgb, var(--gr-accent) 45%, transparent);
            color: var(--gr-ink);
        }
        .gr-filter input { position: absolute; inset-inline-start: 0; opacity: 0; width: 15px; height: 15px; margin: 0; }
        .gr-check {
            display: block; box-sizing: border-box; flex: 0 0 7px;
            width: 7px; height: 7px; border-radius: 50%;
            background: currentColor; opacity: .45; transition: all 160ms ease;
        }
        .gr-filter input:checked + .gr-check {
            background: var(--gr-accent); opacity: 1; box-shadow: 0 0 6px var(--gr-accent);
        }
        .gr-filter input:disabled + .gr-check { opacity: .3; }
        @media (forced-colors: active) {
            .gr-filter input { position: static; opacity: 1; }
            .gr-check { display: none; }
        }
        .gr-empty { min-height: 174px; display: grid; place-items: center; color: var(--gr-muted); }
    `;

    function element(doc, tag, className, label) {
        const node = doc.createElement(tag);
        if (className) node.className = className;
        if (label) node.textContent = label;
        return node;
    }

    function makeSpinDiceRenderer(canvas) {
        const view = canvas.ownerDocument.defaultView;
        const buffer = canvas.ownerDocument.createElement('canvas');
        const output = canvas.getContext('2d');
        const paint = buffer.getContext('2d');
        if (!output || !paint) return;

        const faceSize = 28;
        const halfFace = faceSize / 2;
        const canvasSize = 56;
        canvas.width = canvas.height = Math.round(canvasSize * view.devicePixelRatio);
        buffer.width = buffer.height = Math.min(canvas.width, 112) * 3;
        const scale = buffer.width / canvasSize;
        output.imageSmoothingQuality = 'high';
        const style = view.getComputedStyle(canvas);
        const accent = style.color;
        const surface = style.getPropertyValue('--gr-surface').trim();
        // Signed axes give each face's normal and local horizontal and vertical directions.
        const faces = [
            [3, 1, 2, 12, [[0, 0]]],
            [1, -3, 2, 23, [[-7, -7], [7, 7]]],
            [-2, 1, 3, 30, [[-7, -7], [0, 0], [7, 7]]],
            [2, 1, -3, 8, [[-7, -7], [7, -7], [-7, 7], [7, 7]]],
            [-1, 3, 2, 23, [[-7, -7], [7, -7], [0, 0], [-7, 7], [7, 7]]],
            [-3, -1, 2, 8, [[-7, -8], [7, -8], [-7, 0], [7, 0], [-7, 8], [7, 8]]],
        ].map(([normal, horizontal, vertical, tint, pips]) => {
            paint.fillStyle = '#20202a';
            paint.fillStyle = `color-mix(in srgb, ${accent} ${tint}%, ${surface})`;
            return {normal, horizontal, vertical, fill: paint.fillStyle, pips};
        });

        return progress => {
            const radians = Math.PI / 180;
            const pitch = (-15 + 720 * progress) * radians;
            const yaw = (-29 + 1080 * progress) * radians;
            const roll = (-9 - 360 * progress) * radians;
            const cosX = Math.cos(pitch), sinX = Math.sin(pitch);
            const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
            const cosZ = Math.cos(roll), sinZ = Math.sin(roll);
            const axes = [
                [cosY * cosZ, cosX * sinZ + sinX * sinY * cosZ],
                [-cosY * sinZ, cosX * cosZ - sinX * sinY * sinZ],
                [sinY, -sinX * cosY],
            ];
            const axis = index => {
                const [x, y] = axes[Math.abs(index) - 1];
                return index > 0 ? [x, y] : [-x, -y];
            };
            const center = canvasSize / 2;
            paint.resetTransform();
            paint.clearRect(0, 0, buffer.width, buffer.height);
            // Stroke the projected silhouette once. Separate strokes on every face sparkle at shared edges.
            const corners = [];
            for (const x of [-1, 1]) {
                for (const y of [-1, 1]) {
                    for (const z of [-1, 1]) {
                        corners.push([
                            center + halfFace * (axes[0][0] * x + axes[1][0] * y + axes[2][0] * z),
                            center + halfFace * (axes[0][1] * x + axes[1][1] * y + axes[2][1] * z),
                        ]);
                    }
                }
            }
            corners.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            const hull = [];
            const addCorner = (point, minimum) => {
                while (hull.length >= minimum) {
                    const a = hull.at(-2), b = hull.at(-1);
                    if ((b[0] - a[0]) * (point[1] - a[1]) > (b[1] - a[1]) * (point[0] - a[0])) break;
                    hull.pop();
                }
                hull.push(point);
            };
            for (const point of corners) addCorner(point, 2);
            const upperStart = hull.length + 1;
            for (let index = corners.length - 2; index >= 0; index--) addCorner(corners[index], upperStart);
            paint.setTransform(scale, 0, 0, scale, 0, 0);
            const silhouette = new Path2D();
            silhouette.moveTo(...hull[0]);
            for (const point of hull.slice(1)) silhouette.lineTo(...point);
            silhouette.closePath();
            for (const {normal, horizontal, vertical, fill, pips} of faces) {
                const [ux, uy] = axis(horizontal);
                const [vx, vy] = axis(vertical);
                const facing = ux * vy - uy * vx;
                if (facing <= 0) continue;
                const [nx, ny] = axis(normal);
                paint.setTransform(ux * scale, uy * scale, vx * scale, vy * scale,
                    (center + halfFace * nx) * scale, (center + halfFace * ny) * scale);
                paint.globalAlpha = 1;
                paint.fillStyle = fill;
                // A fraction of a pixel of overlap closes rasterization seams between faces.
                paint.fillRect(-halfFace - .2, -halfFace - .2, faceSize + .4, faceSize + .4);

                // Fade the pips of edge-on faces before they shrink to subpixel stripes.
                paint.globalAlpha = .65 * Math.min(1, facing * 2.5);
                paint.fillStyle = accent;
                paint.beginPath();
                for (const [x, y] of pips) {
                    paint.moveTo(x + 1.65, y);
                    paint.arc(x, y, 1.65, 0, 2 * Math.PI);
                }
                paint.fill();
            }
            paint.setTransform(scale, 0, 0, scale, 0, 0);
            paint.globalAlpha = .33;
            paint.strokeStyle = accent;
            paint.lineWidth = 1.15;
            paint.lineJoin = 'round';
            paint.stroke(silhouette);
            output.clearRect(0, 0, canvas.width, canvas.height);
            output.drawImage(buffer, 0, 0, canvas.width, canvas.height);
        };
    }

    // Character coverage of the bundled Germania One font.
    const germaniaCharacters = /^[\u0020-\u007e\u00a0-\u0101\u0112-\u0113\u0116-\u0117\u011a\u0127-\u012b\u0130-\u0135\u0137-\u0138\u013f-\u0144\u014a-\u014c\u0151-\u0154\u0156-\u0159\u0168-\u016b\u016f\u0171\u017f\u01fc-\u01fd\u0237\u02c6-\u02c7\u02d9-\u02da\u02dc-\u02dd\u0307\u03bc\u2013-\u2014\u2018-\u201a\u201c-\u201e\u2022\u2039-\u203a\u2044\u20ac\ufb00-\ufb05]*$/u;

    function showWinnerTitle(doc, result, name, title) {
        const text = title.normalize('NFC').replace(/[\u2160-\u217f]/gu, numeral => numeral.normalize('NFKC'));
        const parts = text.split('™');
        result.toggleAttribute('data-title-fallback', !germaniaCharacters.test(parts.join('TM')));
        name.replaceChildren(parts[0]);
        for (const part of parts.slice(1)) {
            name.append(element(doc, 'sup', '', 'TM'), part);
        }
        result.replaceChildren(name);
    }

    function getSteamRating(game) {
        const appid = Number(game.appid);
        if (game.app_type !== 1 || !Number.isSafeInteger(appid) || appid <= 0 || appid >= 0x80000000) {
            return Promise.resolve(null);
        }
        const cached = reviewCache.get(appid);
        if (cached && cached.expires > Date.now()) return cached.request;

        const input = {
            ids: [{appid}],
            context: {language: 'english', country_code: 'US', steam_realm: 1},
            data_request: {include_reviews: true},
        };
        const url = 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json='
            + encodeURIComponent(JSON.stringify(input));
        const request = fetch(url, {credentials: 'omit', signal: AbortSignal.timeout(5000)})
            .then(response => {
                if (!response.ok) throw new Error('Steam review request failed');
                return response.json();
            })
            .then(payload => {
                const item = payload?.response?.store_items?.find(item => item.appid === appid);
                if (!item) throw new Error('Steam store item unavailable');
                const summary = item.reviews?.summary_filtered;
                const percent = summary?.percent_positive ?? 0;
                const count = summary?.review_count;
                if (!Number.isInteger(percent) || percent < 0 || percent > 100 ||
                    !Number.isSafeInteger(count) || count < 1) return null;
                return {percent, count};
            })
            .catch(() => {
                reviewCache.delete(appid);
                return null;
            });
        reviewCache.set(appid, {request, expires: Date.now() + 60 * 60 * 1000});
        if (reviewCache.size > 128) reviewCache.delete(reviewCache.keys().next().value);
        return request;
    }

    function reviewRatingBadge(doc, {percent, count}) {
        const badge = element(doc, 'span', 'gr-review-rating');
        badge.dataset.sentiment = percent < 40 ? 'negative' : percent < 70 ? 'mixed' : 'positive';
        badge.style.setProperty('--gr-review-fill', percent * .75 + '%');
        const label = 'Steam · ' + percent + '% positive · ' +
            count.toLocaleString('en-US') + (count === 1 ? ' review' : ' reviews');
        badge.title = label;
        badge.setAttribute('role', 'img');
        badge.setAttribute('aria-label', label);
        return badge;
    }

    function libraryPath() {
        return window.MainWindowBrowserManager?.m_lastLocation?.pathname || "";
    }

    function activeThemeName(doc) {
        return doc.head.querySelector('link[href^="https://millennium.host/v1/themes/"]')?.href.split('/')[5];
    }

    function librarySearch(doc) {
        return doc.querySelector('._20QAC4WMXm8qFE8waUT5oo > .SearchInput, .Container:has(> .AdvancedSearchContainer) > .SearchInput');
    }

    function applyLibraryPalette(doc, dialog, theme) {
        const view = doc.defaultView;
        const search = librarySearch(doc);
        const selected = doc.querySelector('.SuperNav > .SuperNavMenu.Selected');
        const style = node => node ? view.getComputedStyle(node) : undefined;
        const sample = doc.createElement('canvas');
        sample.width = sample.height = 1;
        const pixel = sample.getContext('2d', {willReadFrequently: true});
        if (!pixel) return false;

        const color = value => {
            value = value?.trim();
            if (!value || value === 'currentcolor' || !view.CSS.supports('color', value)) return;
            pixel.clearRect(0, 0, 1, 1);
            pixel.fillStyle = value;
            pixel.fillRect(0, 0, 1, 1);
            const rgba = Array.from(pixel.getImageData(0, 0, 1, 1).data);
            if (rgba[3]) return rgba;
        };
        const mix = (base, tint, amount) => base.slice(0, 3).map((channel, index) =>
            Math.round(channel + (tint[index] - channel) * amount));
        const over = (foreground, background) => foreground
            ? mix(background, foreground, foreground[3] / 255) : background;
        const backgroundOf = node => {
            const layers = [];
            for (let ancestor = node; ancestor; ancestor = ancestor.parentElement) {
                const background = color(style(ancestor).backgroundColor);
                if (!background) continue;
                if (background[3] === 255) return layers.reduceRight((base, layer) => over(layer, base), background);
                layers.push(background);
            }
        };
        const luminance = rgb => rgb.slice(0, 3).map(channel => {
            const value = channel / 255;
            return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
        }).reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);

        const surface = backgroundOf(search?.parentElement?.parentElement)
            ?? backgroundOf(selected?.closest('.TopBar'));
        if (!surface) return false;
        const black = [0, 0, 0];
        const white = [255, 255, 255];
        const light = luminance(surface) > .18;
        const input = style(search?.querySelector('input'));
        const insetPaint = color(input?.backgroundColor);
        let inset = over(insetPaint, surface);
        const insetLuminance = luminance(inset);
        if (light ? insetLuminance < .175 : insetLuminance > .183) inset = surface;
        if (inset.slice(0, 3).every((channel, index) => channel === surface[index])) {
            inset = mix(surface, light ? white : black, light ? .06 : .20);
        }
        const backgrounds = [luminance(surface), luminance(inset)];
        const readable = candidate => {
            const target = light ? black : white;
            for (let step = 0; step < 20; step++) {
                const adjusted = mix(candidate, target, step / 20);
                const text = luminance(adjusted);
                if (backgrounds.every(base => (Math.max(base, text) + .05) / (Math.min(base, text) + .05) >= 4.5)) return adjusted;
            }
            return target;
        };
        const textPaint = color(input?.color) ?? color(style(selected)?.color);
        const ink = readable(textPaint ? over(textPaint, surface) : (light ? black : white));
        const muted = readable(mix(ink, surface, .30));
        const active = style(selected?.querySelector('.MenuButton'));
        const accentPaint = [active?.color, active?.backgroundColor, style(selected)?.backgroundColor,
            theme.getPropertyValue('--SystemAccentColor')].map(color).find(candidate =>
            candidate && Math.max(...candidate.slice(0, 3)) - Math.min(...candidate.slice(0, 3)) >= 20);
        const accent = readable(accentPaint ? over(accentPaint, surface) : (light ? [26, 78, 123] : [102, 192, 244]));

        for (const [name, rgb] of Object.entries({surface, inset, ink, muted, accent})) {
            dialog.style.setProperty('--gr-' + name, 'rgb(' + rgb.slice(0, 3).join(' ') + ')');
        }
        dialog.style.colorScheme = light ? 'light' : 'dark';
        return true;
    }

    function collectionRoute() {
        const pathname = libraryPath();
        const match = /^\/library\/collection\/([^/]+)\/?$/.exec(pathname || '');
        if (!match) return null;
        try { return decodeURIComponent(match[1]); } catch { return null; }
    }

    function gamesIn(collection, installedOnly = false, neverPlayedOnly = false) {
        const games = new Map();
        for (const game of collection?.visibleApps ?? []) {
            if (game.display_name && Number(game.appid) > 0 &&
                (game.app_type === 1 || game.app_type === 1073741824) &&
                (!installedOnly || game.installed) &&
                (!neverPlayedOnly || !(game.rt_last_time_played > 0 ||
                    game.rt_last_time_locally_played > 0 || game.minutes_playtime_forever > 0))) {
                games.set(game.appid, game);
            }
        }
        return [...games.values()];
    }

    let wishlistStores;
    let wishlistStoresPending;
    async function getWishlistStores() {
        if (wishlistStores) return wishlistStores;
        if (wishlistStoresPending) return wishlistStoresPending;
        wishlistStoresPending = (async () => {
            const chunks = [window.webpackChunksteamui, ...Array.from(document.defaultView?.frames || []).map(f => {
                try { return f.webpackChunksteamui; } catch { return null; }
            })].filter(Boolean);
            const matchFromExports = (exports, method) => {
                if (!exports || typeof exports !== 'object') return null;
                for (const value of Object.values(exports)) {
                    if (!value) continue;
                    try {
                        if (typeof value?.prototype?.[method] === 'function' && typeof value.Get === 'function') {
                            const inst = value.Get();
                            if (typeof inst?.[method] === 'function') return inst;
                        }
                        if (typeof value?.[method] === 'function') return value;
                    } catch {}
                }
                return null;
            };
            const findWebpackStore = method => {
                const declaration = new RegExp(method + '\\s*\\([^)]*\\)\\s*\\{');
                for (const chunk of chunks) {
                    let require;
                    try { chunk.push([[Symbol()], {}, runtime => { require = runtime; }]); } catch {}
                    if (!require) continue;
                    for (const mod of Object.values(require.c ?? {})) {
                        const found = matchFromExports(mod?.exports, method);
                        if (found) return found;
                    }
                    for (const [id, factory] of Object.entries(require.m ?? {})) {
                        try {
                            if (!declaration.test(Function.prototype.toString.call(factory))) continue;
                            const found = matchFromExports(require(id), method);
                            if (found) return found;
                        } catch {}
                    }
                }
                return null;
            };
            let account = window.GDynamicStore?.GetWishlistGamesInUserOrder
                ? window.GDynamicStore : findWebpackStore('GetWishlistGamesInUserOrder');
            let catalog = window.StoreItemCache?.QueueMultipleAppRequests
                ? window.StoreItemCache : findWebpackStore('QueueMultipleAppRequests');
            if (!account?.GetWishlistGamesInUserOrder || !catalog?.QueueMultipleAppRequests) {
                const urls = new Set();
                for (const entry of performance.getEntriesByType?.('resource') || []) {
                    if (typeof entry?.name === 'string' && /\/chunk~[^?#]+\.js(?:\?[^#]*)?$/i.test(entry.name)) {
                        urls.add(entry.name);
                    }
                }
                if (!urls.size) {
                    try {
                        const libText = await fetch('/library.js', {cache: 'force-cache'}).then(r => r.text());
                        for (const m of libText.matchAll(/["'](\.\/chunk~[^"']+\.js(?:\?[^"']*)?)["']/g)) {
                            urls.add(new URL(m[1], location.origin + '/').href);
                        }
                    } catch {}
                }
                const list = [...urls];
                for (let i = 0; i < list.length && (!account || !catalog); i += 10) {
                    await Promise.all(list.slice(i, i + 10).map(async url => {
                        try {
                            const text = await fetch(url, {cache: 'force-cache'}).then(r => r.ok ? r.text() : '');
                            const needAccount = !account && /GetWishlistGamesInUserOrder\s*\([^)]*\)\s*\{/.test(text);
                            const needCatalog = !catalog && /QueueMultipleAppRequests\s*\([^)]*\)\s*\{/.test(text);
                            if (!needAccount && !needCatalog) return;
                            const mod = await import(url);
                            if (!account) account = matchFromExports(mod, 'GetWishlistGamesInUserOrder') || account;
                            if (!catalog) catalog = matchFromExports(mod, 'QueueMultipleAppRequests') || catalog;
                        } catch {}
                    }));
                }
            }
            if (!account?.GetWishlistGamesInUserOrder || !catalog?.QueueMultipleAppRequests) {
                throw new Error('Steam wishlist data is unavailable');
            }
            return wishlistStores = {account, catalog};
        })().finally(() => { wishlistStoresPending = undefined; });
        return wishlistStoresPending;
    }

    async function loadWishlistGames() {
        const {account, catalog} = await getWishlistStores();
        await account.HintLoad?.();
        if (account.BIsLoaded && !account.BIsLoaded()) throw new Error('Steam wishlist could not be loaded');
        const wishlist = account.GetWishlistGamesInUserOrder();
        if (!Array.isArray(wishlist)) throw new Error('Steam wishlist did not return a game list');
        const ids = [...new Set(wishlist.map(Number))].filter(id => Number.isSafeInteger(id) && id > 0 && !account.BOwnsApp?.(id));
        if (!ids.length) return [];
        const status = await catalog.QueueMultipleAppRequests(ids, {include_assets: true});
        if (status !== 1 && ids.some(id => !catalog.GetApp(id) && !catalog.BIsAppMissing?.(id))) {
            throw new Error('Steam did not finish loading wishlist prices');
        }
        return ids.flatMap(appid => {
            const item = catalog.GetApp(appid);
            if (!item || item.GetAppType() !== 0 || !item.BIsReleased() || !item.GetName()) return [];
            const offer = item.GetBestPurchaseOption();
            const priceCents = Number(offer?.final_price_in_cents ?? NaN);
            if (!offer?.formatted_final_price || !Number.isSafeInteger(priceCents) || priceCents < 0) return [];
            const assets = item.GetAssets();
            return [{
                appid, app_type: 1, display_name: item.GetName(),
                wishlist: {
                    priceCents, price: offer.formatted_final_price, originalPrice: offer.formatted_original_price,
                    discount: Number(offer.discount_pct) || 0,
                    icon: assets?.GetCommunityIconURL?.(),
                    cover: assets?.GetLibraryCapsuleURL?.(),
                    hero: assets?.GetLibraryHeroURL?.(), wide: assets?.GetHeroCapsuleURL?.() || assets?.GetHeaderURL?.(),
                },
            }];
        });
    }

    async function getWinnerDetails(game) {
        const appid = Number(game.appid);
        if (game.app_type !== 1 || !Number.isInteger(appid) || appid <= 0 || appid >= 0x80000000) return null;
        let timeout;
        try {
            const catalog = window.StoreItemCache ?? (await getWishlistStores()).catalog;
            await Promise.race([
                catalog.QueueAppRequest(appid, {include_basic_info: true, include_screenshots: true, include_release: true}),
                new Promise(resolve => { timeout = setTimeout(resolve, 3500); }),
            ]);
            const item = catalog.GetApp(appid);
            const fullDescription = item?.GetShortDescription?.()?.trim() || '';
            const releaseDate = item?.GetFormattedSteamReleaseDate?.() ?? '';
            const developer = (item?.GetDeveloperNames?.() ?? []).join(', ');
            return {fullDescription, releaseDate, developer, screenshots: item?.GetScreenshots?.(true) ?? []};
        } catch {
            return null;
        } finally {
            clearTimeout(timeout);
        }
    }

    function descriptionText(doc, value) {
        if (typeof value !== 'string') return '';
        const template = doc.createElement('template');
        template.innerHTML = value.replace(/<\/?(?:br|p|div|li|ul|ol|h[1-6])\b[^>]*>/gi, ' ');
        return template.content.textContent.replace(/\s+/gu, ' ').trim();
    }

    function endsDescription(text) {
        return /[.!?。！？][»”’"')\]]*$/u.test(text) && !/(?:\.{2,}|…)$/u.test(text);
    }

    async function getStoreDescription(game, doc, russian) {
        const appid = Number(game.appid);
        if (game.app_type !== 1 || !Number.isInteger(appid) || appid <= 0 || appid >= 0x80000000) return null;
        try {
            const language = await window.SteamClient?.Settings?.GetCurrentLanguage?.() || (russian ? 'russian' : 'english');
            const result = await Millennium.callServerMethod?.('game-roulette', 'GetStoreDescription', {app_id: appid, language});
            const {description, about, screenshots} = typeof result === 'string' ? JSON.parse(result) : result ?? {};
            return {
                short: descriptionText(doc, description),
                about: descriptionText(doc, about),
                screenshots: Array.isArray(screenshots) ? screenshots.filter(source =>
                    typeof source === 'string' && /^https:\/\/(?:[\w-]+\.)*steamstatic\.com\//i.test(source)) : [],
            };
        } catch {
            return null;
        }
    }

    const completionCacheKey = 'game-roulette-completion-times';
    const completionCache = new Map();
    const completionLookups = new Map();
    const checkedPlaytimesKey = 'game-roulette-checked-playtimes';
    const checkedPlaytimes = new Set();
    const checkedDisplayPlaytimesKey = 'game-roulette-checked-display-playtimes';
    const checkedDisplayPlaytimes = new Set();
    const timeLimits = [5, 10, 20, Infinity];
    const manualPlaytimesKey = 'game-roulette-manual-playtimes';
    const manualPlaytimes = new Map();
    try {
        for (const [appid, entry] of JSON.parse(window.localStorage.getItem(completionCacheKey) || '[]')) {
            if (Number.isInteger(appid) && Array.isArray(entry?.values) && entry.values.length) {
                completionCache.set(appid, entry);
            }
        }
    } catch {}
    try {
        const saved = JSON.parse(window.localStorage.getItem(checkedPlaytimesKey) || '[]');
        for (const appid of saved) {
            if (Number.isInteger(appid) && appid > 0) checkedPlaytimes.add(appid);
        }
    } catch {}
    try {
        const saved = JSON.parse(window.localStorage.getItem(checkedDisplayPlaytimesKey) || '[]');
        for (const appid of saved) {
            if (Number.isInteger(appid) && appid > 0) checkedDisplayPlaytimes.add(appid);
        }
    } catch {}
    try {
        for (const [appid, hours] of JSON.parse(window.localStorage.getItem(manualPlaytimesKey) || '[]')) {
            if (Number.isInteger(appid) && Number.isFinite(hours) && hours > 0) manualPlaytimes.set(appid, hours);
        }
    } catch {}

    function mainStoryHours(game) {
        const appid = Number(game.appid);
        return manualPlaytimes.get(appid) ??
            completionCache.get(appid)?.values.find(([label]) => label === 'Main Story')?.[1];
    }

    function needsPlaytimeCheck(game) {
        return hasSteamPlaytimeLookup(game) && mainStoryHours(game) === undefined &&
            !checkedPlaytimes.has(Number(game.appid));
    }

    function hasSteamPlaytimeLookup(game) {
        const appid = Number(game.appid);
        return game.app_type === 1 && Number.isInteger(appid) && appid > 0 && appid < 0x80000000;
    }

    const completionValues = data => [['Main Story', data?.comp_main], ['Main + Extras', data?.comp_plus], ['100%', data?.comp_100]]
        .filter(([, hours]) => Number.isFinite(hours) && hours > 0);

    let cachedPlaytimesRequest;
    function loadCachedPlaytimes() {
        cachedPlaytimesRequest ??= (async () => {
            try {
                const response = await Millennium.callServerMethod?.('game-roulette', 'GetCachedCompletionTimes', {});
                const entries = typeof response === 'string' ? JSON.parse(response) : response;
                for (const [key, entry] of Object.entries(entries ?? {})) {
                    if (!/^\d+$/.test(key)) continue;
                    const appid = Number(key);
                    if (entry?.notFound === true) {
                        checkedPlaytimes.add(appid);
                        checkedDisplayPlaytimes.add(appid);
                    }
                    const saved = completionCache.get(appid);
                    const values = [...new Map([...completionValues(entry?.data), ...(saved?.values ?? [])])];
                    if (values.length) completionCache.set(appid, {values, savedAt: saved?.savedAt ?? entry.timestamp * 1000});
                }
                window.localStorage.setItem(completionCacheKey, JSON.stringify([...completionCache]));
                window.localStorage.setItem(checkedPlaytimesKey, JSON.stringify([...checkedPlaytimes]));
                window.localStorage.setItem(checkedDisplayPlaytimesKey, JSON.stringify([...checkedDisplayPlaytimes]));
            } catch {}
        })();
        return cachedPlaytimesRequest;
    }

    async function lookupCompletionTimes(appid, name) {
        const read = async request => {
            try {
                const response = await request();
                return typeof response === 'string' ? JSON.parse(response) : response;
            } catch {
                return null;
            }
        };
        const payload = await read(() => Millennium.callServerMethod?.('game-roulette', 'GetCompletionTimes', {
            app_id: appid,
            game_name: name,
        }));
        let values = completionValues(payload?.success ? payload.data : null);
        const hasMainStory = entries => entries.some(([label]) => label === 'Main Story');
        if (!hasMainStory(values)) {
            const lookup = window.HLTBForSteamLookup || (args =>
                Millennium.callServerMethod?.('hltb-for-millennium', 'GetHltbData', args));
            const backup = await read(() => lookup({app_id: appid, fallback_name: name, force_refresh: false}));
            const extra = completionValues(backup?.success ? backup.data : null);
            values = [...new Map([...extra, ...values])];
        }
        values = [...new Map([...(completionCache.get(appid)?.values ?? []), ...values])];
        if (values.length) {
            const savedAt = Number.isFinite(payload?.cached_at) ? payload.cached_at * 1000 : Date.now();
            completionCache.set(appid, {values, savedAt});
            try { window.localStorage.setItem(completionCacheKey, JSON.stringify([...completionCache])); } catch {}
        }
        if (!hasMainStory(values)) {
            checkedPlaytimes.add(appid);
            try { window.localStorage.setItem(checkedPlaytimesKey, JSON.stringify([...checkedPlaytimes])); } catch {}
        }
        if (!values.length) {
            checkedDisplayPlaytimes.add(appid);
            try { window.localStorage.setItem(checkedDisplayPlaytimesKey, JSON.stringify([...checkedDisplayPlaytimes])); } catch {}
            return null;
        }
        return {values};
    }

    async function getCompletionTimes(game, requireMainStory = false) {
        const appid = Number(game.appid);
        if (!hasSteamPlaytimeLookup(game)) return null;
        const cached = completionCache.get(appid);
        if (cached && (!requireMainStory || mainStoryHours(game) !== undefined)) return cached;
        if ((requireMainStory ? checkedPlaytimes : checkedDisplayPlaytimes).has(appid)) return cached ?? null;
        if (!completionLookups.has(appid)) {
            const request = lookupCompletionTimes(appid, game.display_name).finally(() => completionLookups.delete(appid));
            completionLookups.set(appid, request);
        }
        return completionLookups.get(appid);
    }

    function artSources(game) {
        const id = Number(game.appid);
        const appStore = window.appStore;
        const owned = !game.wishlist || Boolean(appStore?.GetAppOverviewByAppID?.(id));
        const edition = game.rtStoreAssetModifyTime || 0;
        const local = filename => '/assets/' + id + '/' + filename + '?c=' + edition;
        const cdn = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/' + id + '/';
        const images = game.wishlist?.cover ? [game.wishlist.cover] : [];
        if (owned) {
            try {
                images.push(...(appStore?.GetCustomVerticalCapsuleURLs?.(game) || []));
                images.push(...(appStore?.GetCachedVerticalCapsuleURL?.(game) || []));
            } catch {}
            images.push(local('library_600x900.jpg'));
        } else if (game.app_type === 1 && id < 0x80000000) {
            images.push(cdn + 'library_600x900.jpg', cdn + 'header.jpg');
        }
        try {
            const storeAssets = window.StoreItemCache?.GetApp?.(id)?.GetAssets?.();
            images.push(
                appStore?.GetVerticalCapsuleURLForApp?.(game),
                storeAssets?.GetLibraryCapsuleURL_2x?.(),
                storeAssets?.GetLibraryCapsuleURL?.(),
                appStore?.GetPregeneratedVerticalCapsuleForApp?.(game),
            );
        } catch {}
        if (game.app_type === 1 && id < 0x80000000) {
            images.push(cdn + 'library_600x900.jpg');
            if (owned) images.push(local('library_header.jpg'), local('header.jpg'));
            images.push(cdn + 'header.jpg');
        } else if (owned) {
            try { images.push(...(appStore?.GetCustomLandcapeImageURLs?.(game) || [])); } catch {}
            images.push(local('header.jpg'));
        }
        if (game.wishlist?.wide) images.push(game.wishlist.wide);
        return [...new Set(images.filter(source => typeof source === 'string' && source))];
    }

    async function getAchievementCount(game) {
        if (game.app_type !== 1) return null;
        try {
            const response = await window.SteamClient?.Apps?.GetMyAchievementsForApp?.(String(game.appid));
            const entries = response?.data?.rgAchievements;
            if (response?.result !== 1 || !Array.isArray(entries) || !entries.length) return null;
            return { unlocked: entries.filter(entry => entry?.bAchieved === true).length, total: entries.length };
        } catch {
            return null;
        }
    }

    function getWishlistAchievementCount(game) {
        const appid = Number(game.appid);
        const cached = wishlistAchievementCache.get(appid);
        if (cached) return cached;

        const request = (async () => {
            try {
                const response = await Millennium.callServerMethod?.('game-roulette', 'GetWishlistAchievementCount', {app_id: appid});
                const payload = typeof response === 'string' ? JSON.parse(response) : response;
                const total = payload?.total;
                if (Number.isSafeInteger(total) && total > 0) return {total};
            } catch {}
            return null;
        })().then(count => {
            if (!count && wishlistAchievementCache.get(appid) === request) wishlistAchievementCache.delete(appid);
            return count;
        });
        wishlistAchievementCache.set(appid, request);
        if (wishlistAchievementCache.size > 128) wishlistAchievementCache.delete(wishlistAchievementCache.keys().next().value);
        return request;
    }

    async function libraryArtSources(game, kind) {
        const id = Number(game.appid);
        if (!Number.isInteger(id) || id <= 0) return [];
        const images = [];
        const logo = kind === 'logo';
        if (game.wishlist && !logo) {
            const {hero, wide} = game.wishlist;
            if (hero) return [hero, wide].filter(Boolean);
            let screenshot;
            try {
                const {catalog} = await getWishlistStores();
                await catalog.QueueAppRequest(id, {include_assets: true, include_screenshots: true});
                screenshot = catalog.GetApp(id)?.GetScreenshots(true)?.[0];
            } catch {}
            return [screenshot, wide].filter(Boolean);
        }
        const filename = logo ? 'logo.png' : 'library_hero.jpg';
        const details = window.appDetailsStore;
        try {
            const custom = logo ? window.appStore?.GetCustomLogoImageURLs?.(game)
                : window.appStore?.GetCustomHeroImageURLs?.(game);
            if (Array.isArray(custom)) images.push(...custom);
            else if (custom) images.push(custom);
        } catch {}
        try {
            if (details?.RequestAppDetails && !details.GetAppDetails?.(id)) {
                let pending = pendingArtDetails.get(id);
                if (!pending) {
                    let timeout;
                    pending = Promise.race([
                        details.RequestAppDetails(id),
                        new Promise(resolve => { timeout = setTimeout(resolve, 1500); }),
                    ]).catch(() => {}).finally(() => {
                        clearTimeout(timeout);
                        pendingArtDetails.delete(id);
                    });
                    pendingArtDetails.set(id, pending);
                }
                await pending;
            }
            const nativeImages = logo ? details?.GetLogoImages?.(game)?.rgLogoImages
                : details?.GetHeroImages?.(game)?.rgHeroImages;
            if (Array.isArray(nativeImages)) images.push(...nativeImages);
        } catch {}
        try {
            const assets = window.StoreItemCache?.GetApp?.(id)?.GetAssets?.();
            images.push(logo ? assets?.GetLibraryLogoURL?.() : assets?.GetLibraryHeroURL?.());
        } catch {}
        images.push('/assets/' + id + '/' + filename + '?c=' + (game.rtStoreAssetModifyTime || 0));
        if (game.app_type === 1 && id < 0x80000000) {
            images.push('https://shared.steamstatic.com/store_item_assets/steam/apps/' + id + '/' + filename);
        }
        return [...new Set(images.filter(source => typeof source === 'string' && source))];
    }

    function getTransparentLogoBounds(doc, image) {
        const canvas = doc.createElement('canvas');
        const scale = 128 / Math.max(image.naturalWidth, image.naturalHeight);
        const width = canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d', {willReadFrequently: true});
        if (!context) return null;
        context.drawImage(image, 0, 0, width, height);
        const {data} = context.getImageData(0, 0, width, height);
        let left = width, right = -1, top = height, bottom = -1;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (data[(y * width + x) * 4 + 3] < 32) continue;
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
            }
        }
        if (right <= left || bottom <= top) return null;
        // Ignore transparent padding outside the artwork.
        const contentWidth = right - left + 1;
        const contentHeight = bottom - top + 1;
        const insetX = Math.round(contentWidth * .12);
        const insetY = Math.round(contentHeight * .12);
        let transparent = 0;
        let innerTransparent = 0;
        for (let y = top; y <= bottom; y++) {
            for (let x = left; x <= right; x++) {
                if (data[(y * width + x) * 4 + 3] > 24) continue;
                transparent++;
                if (x >= left + insetX && x <= right - insetX && y >= top + insetY && y <= bottom - insetY) {
                    innerTransparent++;
                }
            }
        }
        const innerArea = (contentWidth - 2 * insetX) * (contentHeight - 2 * insetY);
        if (transparent < contentWidth * contentHeight * .12 || innerTransparent < innerArea * .07) return null;
        // Keep a small margin for antialiased edges and soft shadows.
        left = Math.max(0, left - 2);
        top = Math.max(0, top - 2);
        right = Math.min(width, right + 3);
        bottom = Math.min(height, bottom + 3);
        return {x: left / width, y: top / height, width: (right - left) / width, height: (bottom - top) / height};
    }

    function iconSources(game) {
        if (game.wishlist) return game.wishlist.icon ? [game.wishlist.icon] : [];
        const store = window.appStore;
        const cached = store?.GetCachedIconURLsForApp?.(game);
        return [...new Set([
            ...(Array.isArray(cached) ? cached : [cached]),
            store?.GetIconURLForApp?.(game),
        ].filter(source => typeof source === 'string' && source))];
    }

    function artworkPath(source) {
        try {
            const url = new URL(source, 'https://steamloopback.host/');
            return url.pathname.replace(/\/{2,}/g, '/');
        } catch {
            return source;
        }
    }

    function descriptionScreenshots(game, screenshots) {
        const covers = new Set(artSources(game).map(artworkPath));
        const seen = new Set();
        return (screenshots || []).filter(source => {
            if (typeof source !== 'string') return false;
            const path = artworkPath(source);
            if (covers.has(path) || seen.has(path)) return false;
            seen.add(path);
            return true;
        });
    }

    function descriptionImageSources(source) {
        if (!URL.canParse(source)) return [source];
        const url = new URL(source);
        if (!/^(?:.+\.)?(?:steamstatic\.com|steamcontent\.com|akamaihd\.net)$/.test(url.hostname) ||
            !/\/ss_[\da-f]+\.jpg$/i.test(url.pathname)) return [source];
        url.pathname = url.pathname.replace(/\.jpg$/i, '.600x338.jpg');
        return [url.href, source];
    }

    function loadArtwork(doc, game, kind = 'cover', candidates) {
        let cache = coverCache.get(doc);
        if (!cache) {
            cache = new Map();
            coverCache.set(doc, cache);
        }
        const key = [game.appid, game.rt_custom_image_mtime, game.rtStoreAssetModifyTime, kind,
            kind === 'screenshot' ? candidates?.at(-1) : ''].join(':');
        const cached = cache.get(key);
        if (cached && cached.expires > Date.now()) return cached.request;

        const entry = {expires: Infinity, request: null};
        entry.request = (async () => {
            const sources = candidates ?? (kind === 'cover' ? artSources(game)
                : kind === 'icon' ? iconSources(game) : await libraryArtSources(game, kind));
            for (const source of sources) {
                const image = new doc.defaultView.Image();
                let timeout;
                try {
                    if (kind === 'logo' && new URL(source, doc.baseURI).origin !== doc.location.origin) {
                        image.crossOrigin = 'anonymous';
                    }
                    image.src = source;
                    const waitMs = /^https?:\/\//i.test(source) ? 6500 : 1800;
                    await Promise.race([
                        image.decode(),
                        new Promise((resolve, reject) => { timeout = setTimeout(reject, waitMs); }),
                    ]);
                    const minWidth = kind === 'icon' ? 16 : 48;
                    const minHeight = kind === 'icon' ? 16 : 32;
                    if (image.naturalWidth < minWidth || image.naturalHeight < minHeight) continue;
                    if (kind === 'banner' && image.naturalWidth * 9 < image.naturalHeight * 16) continue;
                    if (kind === 'screenshot' && image.naturalWidth < image.naturalHeight) continue;
                    if (kind === 'logo') {
                        const bounds = getTransparentLogoBounds(doc, image);
                        if (!bounds) continue;
                        const sourceWidth = image.naturalWidth * bounds.width;
                        const ratio = sourceWidth / (image.naturalHeight * bounds.height);
                        const displayWidth = Math.min(300, 84 * ratio);
                        if (sourceWidth < displayWidth) continue;
                        return {image, bounds, ratio, displayWidth};
                    }
                    return image;
                } catch {
                    image.removeAttribute('src');
                } finally {
                    clearTimeout(timeout);
                }
            }
            return null;
        })().catch(() => null).then(image => {
            entry.image = image;
            entry.expires = Date.now() + (image ? 300000 : 20000);
            return image;
        });
        cache.set(key, entry);
        if (cache.size > 160) cache.delete(cache.keys().next().value);
        return entry.request;
    }

    function cachedArtwork(doc, game, kind = 'cover') {
        const cache = coverCache.get(doc);
        if (!cache) return null;
        const key = [game.appid, game.rt_custom_image_mtime, game.rtStoreAssetModifyTime, kind, ''].join(':');
        const cached = cache.get(key);
        return cached && cached.expires > Date.now() && cached.image ? cached.image : null;
    }

    function random(games) {
        return games[Math.floor(Math.random() * games.length)];
    }

    const spinDurations = [];
    function nextSpinDuration() {
        if (!spinDurations.length) spinDurations.push(7000, 8000, 9000, 10000, 11000, 12000, 13000);
        const index = Math.floor(Math.random() * spinDurations.length);
        return spinDurations.splice(index, 1)[0];
    }

    function buildSpinCards(games, startGame, selected, firstIndex, winnerIndex, leadingGames = []) {
        const spacing = Math.min(10, games.length - 1);
        const cards = [...leadingGames];
        for (let index = cards.length; index < winnerIndex + 8; index++) {
            if (index === winnerIndex) {
                cards.push(selected);
            } else if (index === firstIndex) {
                cards.push(startGame);
            } else {
                const nextIndex = index < firstIndex ? firstIndex : winnerIndex;
                const nextFixedGame = index < firstIndex ? startGame : selected;
                const reserve = nextIndex > index && nextIndex - index <= spacing;
                const pool = reserve ? games.filter(game => game.appid !== nextFixedGame.appid) : games;
                const recent = spacing ? cards.slice(-spacing) : [];
                const candidates = pool.filter(game => !recent.some(card => card.appid === game.appid));
                // A small collection can exhaust all candidates before a fixed landing.
                const oldestAllowed = recent.find(card => pool.some(game => game.appid === card.appid));
                cards.push(candidates.length ? random(candidates) : oldestAllowed || random(games));
            }
        }
        return cards;
    }

    function makeCard(doc, game, prepareSharpCover, deferArtwork = false) {
        const card = element(doc, 'figure', 'gr-card');
        card.dataset.appid = String(game.appid);
        const art = element(doc, 'div', 'gr-card-art');
        const label = element(doc, 'div', 'gr-cover-fallback');
        const initial = [...game.display_name.trim()][0] || '?';
        label.append(element(doc, 'b', '', initial.toUpperCase()), element(doc, 'span', 'gr-cover-title', game.display_name));
        label.hidden = true;
        art.append(label);
        card.append(art);
        const applyCover = cover => {
            if (!cover) return;
            const image = cover.cloneNode();
            image.alt = '';
            const wide = cover.naturalWidth >= cover.naturalHeight;
            card.classList.toggle('gr-card-wide', wide);
            label.hidden = !wide;
            art.append(image);
            if (prepareSharpCover) {
                const sharpLayer = image.cloneNode();
                sharpLayer.classList.add('gr-cover-sharp-layer');
                art.append(sharpLayer);
            }
        };
        const ready = cachedArtwork(doc, game);
        if (ready) {
            applyCover(ready);
            return card;
        }
        const fallbackTimer = doc.defaultView.setTimeout(() => {
            if (card.isConnected && !art.querySelector('img')) label.hidden = false;
        }, 350);
        const loadCover = () => void loadArtwork(doc, game).then(cover => {
            doc.defaultView.clearTimeout(fallbackTimer);
            if (!card.isConnected) return;
            if (!cover) {
                label.hidden = false;
                return;
            }
            applyCover(cover);
        });
        if (deferArtwork) pendingCardArtwork.set(card, loadCover);
        else loadCover();
        return card;
    }

    function playSoftTone(audio, frequency, duration, peak, offset = 0) {
        if (!settings.sound || audio?.context.state !== 'running') return;
        const {context, output} = audio;
        // Schedule ahead of the audio render quantum.
        const now = context.currentTime + .020 + offset;
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(frequency, now);
        const attack = Math.max(.008, Math.min(.012, duration / 5));
        const attackCurve = Float32Array.from({length: 33}, (_, index) =>
            peak * (1 - Math.cos(Math.PI * index / 32)) / 2);
        gain.gain.setValueCurveAtTime(attackCurve, now, attack);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        gain.gain.linearRampToValueAtTime(0, now + duration + 0.004);
        osc.connect(gain).connect(output);
        osc.start(now);
        osc.stop(now + duration + 0.004);
    }

    function themeSongAvailable() {
        return Boolean(window.PLUGIN_LIST?.[themeSongPluginId]?.default &&
            typeof window.MILLENNIUM_API?.ffi === 'function');
    }

    function muteLibraryTheme(rouletteDocument) {
        const acquired = new Set();
        const watchers = [];
        for (const owner of new Set([document, rouletteDocument])) {
            const acquire = () => {
                const player = owner.getElementById('game-theme-song-audio');
                if (!player || acquired.has(player)) return;
                let mute = libraryThemeMutes.get(player);
                if (!mute) {
                    mute = {
                        count: 0,
                        restoreMuted: player.muted,
                        enforce() {
                            if (player.muted) return;
                            mute.restoreMuted = false;
                            player.muted = true;
                        },
                    };
                    libraryThemeMutes.set(player, mute);
                    player.addEventListener('volumechange', mute.enforce);
                    player.muted = true;
                }
                mute.count++;
                acquired.add(player);
            };
            const observer = new owner.defaultView.MutationObserver(acquire);
            // Game Theme Song mounts its audio element directly under the document body.
            observer.observe(owner.body, {childList: true});
            acquire();
            watchers.push(observer);
        }
        return () => {
            for (const observer of watchers) observer.disconnect();
            for (const player of acquired) {
                const mute = libraryThemeMutes.get(player);
                if (--mute.count) continue;
                player.removeEventListener('volumechange', mute.enforce);
                player.muted = mute.restoreMuted;
                libraryThemeMutes.delete(player);
            }
        };
    }

    async function readThemeSongBackend(method, ...args) {
        const reply = await window.MILLENNIUM_API.ffi(themeSongPluginId, method)(...args);
        return typeof reply === 'string' ? JSON.parse(reply) : reply;
    }

    function prepareWinnerTheme(doc, game) {
        const appid = Number(game.appid);
        if (!settings.themeSong || !themeSongAvailable() ||
            !Number.isSafeInteger(appid) || appid <= 0) return;

        const player = doc.createElement('audio');
        const view = doc.defaultView;
        player.preload = 'auto';
        let cancelled = false;
        let stopping = false;
        let audioSettings;
        let refreshing = false;
        let settingsTimer;
        let fadeTimer;
        let launchHook;
        let lifetimeHook;
        let cancelRetry;
        const stop = () => {
            if (cancelled) return;
            cancelled = true;
            cancelRetry?.();
            view.clearInterval(settingsTimer);
            view.clearInterval(fadeTimer);
            launchHook?.unregister?.();
            lifetimeHook?.unregister?.();
            player.pause();
            if (player.hasAttribute('src')) {
                player.removeAttribute('src');
                player.load();
            }
        };
        player.addEventListener('ended', stop);
        player.addEventListener('error', stop);

        const fade = (duration, targetVolume, done) => {
            view.clearInterval(fadeTimer);
            fadeTimer = undefined;
            if (!duration) {
                player.volume = targetVolume();
                done?.();
                return;
            }
            const startVolume = player.volume;
            const startedAt = view.performance.now();
            fadeTimer = view.setInterval(() => {
                const fraction = Math.min(1, (view.performance.now() - startedAt) / (duration * 1000));
                player.volume = startVolume + (targetVolume() - startVolume) * fraction;
                if (fraction < 1) return;
                view.clearInterval(fadeTimer);
                fadeTimer = undefined;
                done?.();
            }, 1000 / 30);
        };
        const fadeOut = (duration) => {
            if (cancelled || stopping) return;
            stopping = true;
            fade(duration, () => 0, stop);
        };

        const applyLimit = () => {
            const limit = audioSettings?.maxSeconds;
            if (cancelled || stopping || player.paused || !(limit > 0) || player.currentTime < limit) return;
            if (player.loop) player.currentTime = 0;
            else fadeOut(audioSettings.fadeSeconds);
        };
        player.addEventListener('timeupdate', applyLimit);

        const refreshAudioSettings = async () => {
            if (cancelled || stopping || refreshing) return;
            refreshing = true;
            try {
                const config = await readThemeSongBackend('get_settings');
                if (cancelled || stopping || typeof config?.enabled !== 'boolean') return;
                if (!config.enabled) {
                    stop();
                    return;
                }
                audioSettings = {
                    volume: Number.isFinite(config.volume) ? Math.min(1, Math.max(0, config.volume)) : .35,
                    fadeSeconds: Number.isFinite(config.fade_seconds) ? Math.max(0, config.fade_seconds) : 1.5,
                    loop: config.loop !== false,
                    maxSeconds: config.max_seconds,
                    stopOnLaunch: config.stop_on_launch !== false,
                };
                player.loop = audioSettings.loop;
                if (!player.paused && fadeTimer === undefined) player.volume = audioSettings.volume;
                applyLimit();
            } catch {
                // Keep using the last settings returned by Game Theme Song.
            } finally {
                refreshing = false;
            }
        };

        const stopForLaunch = () => {
            if (!audioSettings.stopOnLaunch) return;
            if (player.paused) stop();
            else fadeOut(.4);
        };
        const watchSteamLaunches = () => {
            const client = window.SteamClient;
            launchHook = client?.Apps?.RegisterForGameActionStart?.(stopForLaunch);
            lifetimeHook = client?.GameSessions?.RegisterForAppLifetimeNotifications?.(event => {
                if (event?.bRunning && Number(event.unAppID ?? event.appid) === appid) stopForLaunch();
            });
        };
        const startFade = () => {
            if (cancelled || stopping) return;
            fade(audioSettings.fadeSeconds, () => audioSettings.volume);
            settingsTimer = view.setInterval(refreshAudioSettings, 750);
        };

        const waitForRetry = delay => new Promise(resolve => {
            const finish = () => {
                cancelRetry = undefined;
                resolve();
            };
            const timer = view.setTimeout(finish, delay);
            cancelRetry = () => {
                view.clearTimeout(timer);
                finish();
            };
        });
        const findTrack = async forceRefresh => {
            await refreshAudioSettings();
            if (cancelled || !settings.themeSong || !themeSongAvailable()) {
                stop();
                return;
            }
            if (!audioSettings) return;
            try {
                const result = await readThemeSongBackend('get_theme_audio', appid, game.display_name, forceRefresh);
                if (!cancelled && result?.ok && result.url) {
                    const source = new URL(result.url);
                    if (source.origin === 'https://steamloopback.host' &&
                        source.pathname.startsWith('/game_theme_song/')) player.src = source.href;
                }
                return result;
            } catch {
                // Retry a failed backend request while the result is still open.
            }
        };
        const prefetch = (async () => {
            let result = await findTrack(false);
            if (!cancelled && result?.error === 'busy') {
                await waitForRetry(1500);
                if (cancelled) return;
                result = await findTrack(false);
            }
            if (!cancelled && result?.ok === false && themeSongMisses.has(result.error)) {
                return findTrack(true);
            }
            return result;
        })();

        return {
            stop,
            async playAfter(delay, stillVisible) {
                let [result] = await Promise.all([
                    prefetch,
                    new Promise(resolve => view.setTimeout(resolve, delay)),
                ]);
                let retryDelay = 8000;
                while (!cancelled && stillVisible() && !result?.ok && !themeSongTerminalErrors.has(result?.error)) {
                    await waitForRetry(retryDelay);
                    if (cancelled || !stillVisible()) return;
                    result = await findTrack(true);
                    retryDelay = Math.min(retryDelay * 2, 300000);
                }
                if (cancelled || !player.hasAttribute('src') || !stillVisible()) return;
                await refreshAudioSettings();
                if (cancelled || !stillVisible()) return;
                const app = window.appStore?.GetAppOverviewByAppID?.(appid);
                if (audioSettings.stopOnLaunch && (app?.BIsAppRunning?.() || app?.running)) {
                    stop();
                    return;
                }
                player.volume = audioSettings.fadeSeconds ? 0 : audioSettings.volume;
                try { watchSteamLaunches(); } catch {}
                try {
                    await player.play();
                    startFade();
                } catch (error) {
                    if (cancelled) return;
                    if (error?.name === 'NotAllowedError') {
                        player.muted = true;
                        try {
                            await player.play();
                            if (!cancelled) {
                                player.muted = false;
                                startFade();
                            }
                            return;
                        } catch {}
                    }
                    stop();
                }
            },
        };
    }

    function translateTrack(track, x) {
        const transform = 'translate3d(' + x + 'px, 0, 0)';
        if (track.style.transform !== transform) track.style.transform = transform;
    }

    function animateReel({view, track, reel, startX, endX, duration, firstIndex, winningCard, outline, highlight, placeReel, audio, dice}) {
        const [first, second] = track.children;
        const firstCenter = first.offsetLeft + first.offsetWidth / 2;
        const step = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth;
        const totalCards = track.children.length;
        // Card transforms do not change layout. Measure once before changing classes in the animation.
        const cardBoxes = Array.from(track.children, card => ({
            left: card.offsetLeft, width: card.offsetWidth, height: card.offsetHeight,
        }));
        const winnerIndex = Array.prototype.indexOf.call(track.children, winningCard);
        const stageCenter = reel.clientWidth / 2;
        const pixel = 1 / (view.devicePixelRatio || 1);
        const sharpnessThreshold = .25 * pixel;
        const travel = Math.abs(endX - startX);
        const tailDistance = Math.min(travel, 16 * pixel);
        // The winner becomes closest to the pointer about half a card step before landing.
        const approachDuration = 1250;
        const brakingPower = Math.log((step / 2) / travel) / Math.log(approachDuration / duration);
        const tailPower = Math.min(1.5, brakingPower);
        const tailTime = Math.pow(tailDistance / travel, 1 / brakingPower);
        const rampEnd = Math.min(360, duration);
        let startTime;
        let lastCenterIndex = firstIndex;
        let nextArtworkIndex = 0;
        const prefetchArtwork = centerIndex => {
            // Load covers ahead of the pointer without starting the whole reel at once.
            const end = Math.min(totalCards, centerIndex + 13);
            nextArtworkIndex = Math.max(nextArtworkIndex, centerIndex - firstIndex);
            for (; nextArtworkIndex < end; nextArtworkIndex++) {
                const card = track.children[nextArtworkIndex];
                const loadCover = pendingCardArtwork.get(card);
                pendingCardArtwork.delete(card);
                loadCover?.();
            }
        };
        prefetchArtwork(firstIndex);
        let lastTickTime = -Infinity;
        let lastX = startX;
        let sharpening = false;
        const glowAt = t => {
            // Keep the moving outline crisp until the final braking phase.
            const fade = Math.max(0, Math.min(1, (t - .76) / .18));
            return Math.round(100 * fade * fade * (3 - 2 * fade)) / 100;
        };
        let lastGlow = glowAt(0);
        outline.style.setProperty('--gr-glow-opacity', String(lastGlow));
        let frameId;
        let complete;
        const finished = new Promise(resolve => { complete = resolve; });
        const progressAt = elapsed => {
            const ramp = Math.min(elapsed / rampEnd, 1);
            // Ease into the existing trajectory and match its speed at the join.
            const t = Math.min(elapsed * ramp * (2 - ramp) / duration, 1);
            let remaining = Math.pow(1 - t, brakingPower);
            if (1 - t < tailTime) {
                // Match the incoming velocity, then spend less time on subpixel motion.
                const u = (1 - t) / tailTime;
                remaining = (tailDistance / travel) * Math.pow(u, tailPower) / (1 + (brakingPower - tailPower) * (1 - u));
            }
            return {t, x: t === 1 ? endX : startX + (endX - startX) * (1 - remaining)};
        };
        // Keep the track moving independently of main-thread highlight and sound updates.
        const segments = Math.ceil(duration / 16);
        const positions = Array.from({length: segments + 1}, (_, index) =>
            progressAt(duration * index / segments).x);
        const centerAt = x => Math.round((stageCenter - x - firstCenter) / step);
        const transformAt = x => 'translate3d(' + x + 'px, 0, 0)';
        const keyframes = positions.map(x => ({transform: transformAt(x)}));
        const drawDice = makeSpinDiceRenderer(dice);
        drawDice?.(0);
        const tumbleDice = travel && !view.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let lastDiceProgress = 0;
        const outlineKeyframes = [];
        const addOutlineFrame = (x, index, offset) => {
            const box = cardBoxes[Math.max(0, Math.min(totalCards - 1, index))];
            const width = Math.round(box.width * 1.03 / pixel) * pixel;
            const left = box.left + (box.width - width) / 2;
            outlineKeyframes.push({offset, transform: transformAt(x + left)});
        };
        let selectedIndex = centerAt(positions[0]);
        addOutlineFrame(positions[0], selectedIndex, 0);
        for (let index = 1; index <= segments; index++) {
            const x = positions[index];
            const previousX = positions[index - 1];
            const nextIndex = centerAt(x);
            // Duplicate the offset at each crossing to switch cards without interpolating the jump.
            while (selectedIndex < nextIndex) {
                const crossing = stageCenter - firstCenter - (selectedIndex + .5) * step;
                const fraction = Math.max(0, Math.min(1, (crossing - previousX) / (x - previousX)));
                const offset = (index - 1 + fraction) / segments;
                addOutlineFrame(crossing, selectedIndex, offset);
                addOutlineFrame(crossing, ++selectedIndex, offset);
            }
            addOutlineFrame(x, selectedIndex, index / segments);
        }
        let trackMotion;
        let outlineMotion;
        const frame = now => {
            if (startTime === undefined) {
                startTime = now;
                if (typeof track.animate === 'function') {
                    const timing = {duration, fill: 'both'};
                    trackMotion = track.animate(keyframes, timing);
                    outlineMotion = outline.animate(outlineKeyframes, timing);
                    trackMotion.startTime = outlineMotion.startTime = now;
                }
            }
            const {t, x} = progressAt(now - startTime);
            if (tumbleDice && drawDice) {
                const progress = Math.abs(x - startX) / travel;
                if (progress - lastDiceProgress >= 1 / 1200) {
                    drawDice(progress);
                    lastDiceProgress = progress;
                }
            }
            if (!sharpening && Math.abs(endX - x) <= sharpnessThreshold) {
                sharpening = true;
                winningCard.classList.add('gr-cover-settling');
            }
            const glow = glowAt(t);
            if (glow !== lastGlow) {
                outline.style.setProperty('--gr-glow-opacity', String(glow));
                lastGlow = glow;
            }
            const centerIndex = centerAt(x);
            if (centerIndex !== lastCenterIndex && centerIndex >= 0 && centerIndex < totalCards) {
                lastCenterIndex = centerIndex;
                prefetchArtwork(centerIndex);
                highlight(track.children[centerIndex], cardBoxes[centerIndex]);
                outline.classList.toggle('is-settling', centerIndex === winnerIndex && t < 1);
                if (t < 1 && now - lastTickTime >= 40) {
                    const cardsLeft = winnerIndex - centerIndex;
                    if (cardsLeft >= 1 && cardsLeft <= 3) {
                        playSoftTone(audio, 650, 0.041 - 0.003 * cardsLeft, tickPeakGain);
                    } else {
                        playSoftTone(audio, 650, 0.026, tickPeakGain);
                    }
                    lastTickTime = now;
                }
            }
            if (!trackMotion && x !== lastX) {
                placeReel(x, centerIndex === winnerIndex && Math.abs(endX - x) <= pixel ? endX : undefined);
                lastX = x;
            }
            if (t < 1) frameId = view.requestAnimationFrame(frame);
            else {
                placeReel(endX, endX);
                trackMotion?.cancel();
                outlineMotion?.cancel();
                complete(true);
            }
        };
        frameId = view.requestAnimationFrame(frame);
        return {
            finished,
            cancel() {
                view.cancelAnimationFrame(frameId);
                trackMotion?.cancel();
                outlineMotion?.cancel();
                complete(false);
            },
        };
    }

    function bindWinnerTilt(card, tilt, button) {
        const view = card.ownerDocument.defaultView;
        const allowMotion = view.matchMedia('(prefers-reduced-motion: no-preference)');
        const maxAngle = 8;
        let frame;
        let pointerX;
        let pointerY;

        const reset = () => {
            if (frame !== undefined) view.cancelAnimationFrame(frame);
            frame = undefined;
            tilt.removeAttribute('data-tilting');
        };
        const update = event => {
            if (event.pointerType !== 'mouse' || !allowMotion.matches || card.hasAttribute('data-turned')) return;
            pointerX = event.clientX;
            pointerY = event.clientY;
            if (frame !== undefined) return;
            frame = view.requestAnimationFrame(() => {
                frame = undefined;
                const bounds = button.getBoundingClientRect();
                if (!bounds.width || !bounds.height) return;
                const x = Math.max(-1, Math.min(1, (pointerX - bounds.left) / bounds.width * 2 - 1));
                const y = Math.max(-1, Math.min(1, (pointerY - bounds.top) / bounds.height * 2 - 1));
                tilt.style.setProperty('--gr-tilt-x', (-y * maxAngle).toFixed(2) + 'deg');
                tilt.style.setProperty('--gr-tilt-y', (x * maxAngle).toFixed(2) + 'deg');
                tilt.setAttribute('data-tilting', '');
            });
        };
        button.addEventListener('pointerenter', update);
        button.addEventListener('pointermove', update);
        button.addEventListener('pointerleave', reset);
        button.addEventListener('pointercancel', reset);
        return reset;
    }

    function bindExpandedDescription(dialog, card, button, face, russian, restoreCover) {
        const doc = card.ownerDocument;
        const view = doc.defaultView;
        const panel = element(doc, 'dialog', 'gr-details-dialog');
        panel.id = 'gr-expanded-description';
        panel.setAttribute('aria-label', russian ? 'Описание игры' : 'Game description');
        const frame = element(doc, 'div', 'gr-details-frame');
        frame.setAttribute('aria-hidden', 'true');
        const media = element(doc, 'div', 'gr-details-media');
        const gallery = element(doc, 'div', 'gr-details-gallery');
        const expandLabel = russian ? 'Открыть скриншот целиком' : 'View screenshot at full quality';
        const expand = element(doc, 'button', 'gr-gallery-expand');
        expand.type = 'button';
        expand.setAttribute('aria-label', expandLabel);
        expand.setAttribute('aria-haspopup', 'dialog');
        const expandIcon = element(doc, 'span', '', '⛶');
        expandIcon.setAttribute('aria-hidden', 'true');
        expand.append(expandIcon);
        const viewer = element(doc, 'dialog', 'gr-gallery-viewer');
        viewer.setAttribute('aria-label', russian ? 'Скриншот игры' : 'Game screenshot');
        const closeViewer = element(doc, 'button', 'gr-gallery-control gr-gallery-close');
        closeViewer.type = 'button';
        closeViewer.autofocus = true;
        closeViewer.setAttribute('aria-label', russian ? 'Закрыть скриншот' : 'Close screenshot');
        const previous = element(doc, 'button', 'gr-gallery-control gr-gallery-step gr-gallery-prev');
        const next = element(doc, 'button', 'gr-gallery-control gr-gallery-step gr-gallery-next');
        previous.type = next.type = 'button';
        previous.setAttribute('aria-label', russian ? 'Предыдущий кадр' : 'Previous screenshot');
        next.setAttribute('aria-label', russian ? 'Следующий кадр' : 'Next screenshot');
        for (const control of [closeViewer, previous, next]) {
            const mark = element(doc, 'span', 'gr-gallery-mark');
            mark.setAttribute('aria-hidden', 'true');
            control.append(mark);
        }
        viewer.append(closeViewer, previous, next);
        gallery.hidden = true;
        const facts = element(doc, 'dl', 'gr-details-facts');
        facts.hidden = true;
        media.hidden = true;
        media.append(gallery, facts);
        const text = element(doc, 'p', 'gr-details-text');
        text.tabIndex = -1;
        const collapse = element(doc, 'button', 'gr-action gr-details-collapse', 'Collapse');
        collapse.type = 'button';
        panel.append(frame, text, media, collapse, viewer);
        dialog.append(panel);
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', panel.id);
        button.setAttribute('aria-expanded', 'false');

        const allowMotion = view.matchMedia('(prefers-reduced-motion: no-preference)');
        let closing = false;
        let galleryTimer;
        let currentImage = 0;
        let shots = [];
        let originals = [];
        let hovered = false;
        let originalRequest;
        let viewerMotion;
        const originalCache = new Map();
        let preloading = false;
        const loadOriginal = (index, priority = 'high') => {
            const source = originals[index];
            const cached = originalCache.get(source);
            if (cached) {
                if (priority === 'high') cached.image.fetchPriority = 'high';
                return cached.ready;
            }
            const image = new view.Image();
            image.alt = viewer.getAttribute('aria-label');
            image.draggable = false;
            image.fetchPriority = priority;
            image.src = source;
            let timeout;
            const entry = {image, ready: null};
            entry.ready = Promise.race([image.decode(), new Promise((_, reject) => {
                timeout = view.setTimeout(reject, 5000);
            })]).then(() => image, () => {
                if (originalCache.get(source) === entry) originalCache.delete(source);
                image.removeAttribute('src');
                return null;
            }).finally(() => view.clearTimeout(timeout));
            originalCache.set(source, entry);
            return entry.ready;
        };
        const preloadOriginal = index => {
            const source = originals[index];
            if (doc.hidden || !panel.open || closing || !source || originalCache.has(source)) return;
            void loadOriginal(index, 'low');
        };
        const showGalleryShot = index => {
            if (index === currentImage) return;
            gallery.querySelector('[data-previous]')?.removeAttribute('data-previous');
            shots[currentImage].removeAttribute('data-current');
            shots[currentImage].setAttribute('data-previous', '');
            currentImage = index;
            shots[currentImage].setAttribute('data-current', '');
        };
        const syncGallery = () => {
            view.clearInterval(galleryTimer);
            if (!panel.open || closing || doc.hidden || !allowMotion.matches || shots.length < 2 ||
                viewer.open || originalRequest || hovered || expand.matches(':focus-visible')) return;
            galleryTimer = view.setInterval(() => {
                showGalleryShot((currentImage + 1) % shots.length);
                preloadOriginal(currentImage);
            }, 3000);
        };
        expand.addEventListener('pointerenter', event => {
            hovered = event.pointerType === 'mouse';
            syncGallery();
        });
        expand.addEventListener('pointerleave', () => { hovered = false; syncGallery(); });
        expand.addEventListener('focus', syncGallery);
        expand.addEventListener('blur', () => queueMicrotask(syncGallery));
        const showOriginal = async index => {
            if (!panel.open || closing || viewer.hasAttribute('data-closing') || !originals[index]) return;
            const opening = !viewer.open;
            const control = opening ? expand : viewer;
            const request = {};
            originalRequest = request;
            control.removeAttribute('title');
            control.setAttribute('aria-busy', 'true');
            syncGallery();

            const thumb = shots[index];
            if (thumb?.src) {
                const preview = new view.Image();
                preview.alt = viewer.getAttribute('aria-label');
                preview.draggable = false;
                preview.src = thumb.src;
                viewer.querySelector('img')?.remove();
                viewer.append(preview);
                showGalleryShot(index);
                if (opening) {
                    const ratio = thumb.naturalWidth && thumb.naturalHeight
                        ? thumb.naturalWidth / thumb.naturalHeight : 16 / 9;
                    viewer.style.setProperty('--gr-gallery-ratio', String(ratio));
                    viewer.showModal();
                    if (allowMotion.matches) viewerMotion = viewer.animate(
                        [{opacity: 0, scale: '.95'}, {opacity: 1, scale: '1'}],
                        {duration: 220, easing: 'cubic-bezier(.2,.7,.25,1)'});
                }
            }

            try {
                const image = await loadOriginal(index);
                if (originalRequest !== request || !panel.isConnected || !panel.open || closing) return;
                if (!image) {
                    control.title = russian ? 'Не удалось загрузить оригинал' : 'Could not load the original screenshot';
                    return;
                }
                viewer.querySelector('img')?.remove();
                viewer.append(image);
                showGalleryShot(index);
                if (!viewer.open) {
                    viewer.style.setProperty('--gr-gallery-ratio', String(image.naturalWidth / image.naturalHeight));
                    viewer.showModal();
                    if (allowMotion.matches) viewerMotion = viewer.animate(
                        [{opacity: 0, scale: '.95'}, {opacity: 1, scale: '1'}],
                        {duration: 220, easing: 'cubic-bezier(.2,.7,.25,1)'});
                } else if (image.naturalWidth && image.naturalHeight) {
                    viewer.style.setProperty('--gr-gallery-ratio', String(image.naturalWidth / image.naturalHeight));
                }
                if (originals.length > 1) {
                    preloadOriginal((index + 1) % originals.length);
                    preloadOriginal((index - 1 + originals.length) % originals.length);
                }
            } finally {
                if (originalRequest === request) {
                    originalRequest = undefined;
                    control.removeAttribute('aria-busy');
                    syncGallery();
                }
            }
        };
        const stepViewer = offset => {
            if (viewer.open && originals.length > 1)
                void showOriginal((currentImage + offset + originals.length) % originals.length);
        };
        expand.addEventListener('click', () => void showOriginal(currentImage));
        previous.addEventListener('click', () => stepViewer(-1));
        next.addEventListener('click', () => stepViewer(1));
        viewer.addEventListener('keydown', event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            stepViewer(event.key === 'ArrowLeft' ? -1 : 1);
        });
        const dismissViewer = async () => {
            if (!viewer.open || viewer.hasAttribute('data-closing')) return;
            viewer.setAttribute('data-closing', '');
            originalRequest = undefined;
            viewer.removeAttribute('aria-busy');
            if (allowMotion.matches) {
                const {opacity, scale} = view.getComputedStyle(viewer);
                viewerMotion?.cancel();
                viewerMotion = viewer.animate([{opacity, scale}, {opacity: 0, scale: '.96'}],
                    {duration: 190, easing: 'ease-in', fill: 'forwards'});
                await viewerMotion.finished.catch(() => {});
            }
            if (viewer.open) viewer.close();
            viewerMotion?.cancel();
            viewer.removeAttribute('data-closing');
            viewer.querySelector('img')?.remove();
        };
        closeViewer.addEventListener('click', dismissViewer);
        viewer.addEventListener('cancel', event => {
            event.preventDefault();
            event.stopPropagation();
            void dismissViewer();
        });
        viewer.addEventListener('click', event => { if (event.target === viewer) void dismissViewer(); });
        viewer.addEventListener('close', () => { hovered = false; syncGallery(); });
        const updateMedia = () => {
            media.hidden = gallery.hidden && facts.hidden;
        };
        const setImages = images => {
            if (!panel.isConnected) return;
            originals = images.map(({source}) => source);
            previous.hidden = next.hidden = originals.length < 2;
            shots = images.map(({image}) => {
                const shot = image.cloneNode();
                shot.alt = '';
                shot.draggable = false;
                return shot;
            });
            gallery.replaceChildren(...shots, expand);
            currentImage = 0;
            shots[0]?.setAttribute('data-current', '');
            gallery.hidden = !images.length;
            updateMedia();
            syncGallery();
        };
        const setDetails = details => {
            if (!panel.isConnected) return;
            const fields = [['Release date', details?.releaseDate], ['Developer', details?.developer]];
            for (const [label, value] of fields) {
                if (!value) continue;
                const row = element(doc, 'div');
                row.append(element(doc, 'dt', '', label), element(doc, 'dd', '', value));
                facts.append(row);
            }
            facts.hidden = !facts.childElementCount;
            updateMedia();
        };
        const setDescription = description => {
            if (!panel.isConnected) return;
            text.textContent = description ||
                (russian ? 'Описание игры недоступно.' : 'Game description is unavailable.');
        };
        panel.addEventListener('close', syncGallery);
        doc.addEventListener('visibilitychange', syncGallery);
        allowMotion.addEventListener('change', syncGallery);
        const cardFrame = () => {
            const origin = face.getBoundingClientRect();
            const target = frame.getBoundingClientRect();
            const x = origin.left + (origin.width - target.width) / 2 - target.left;
            const y = origin.top + (origin.height - target.height) / 2 - target.top;
            return {transform: `translate(${x}px, ${y}px) scale(${origin.width / target.width}, ${origin.height / target.height})`};
        };
        let motion;
        const content = [media, text, collapse];
        let contentAnimations = [];
        const cancelAnimations = () => {
            motion?.cancel();
            motion = undefined;
            for (const animation of contentAnimations) animation.cancel();
            contentAnimations = [];
        };
        const open = () => {
            if (!dialog.open || !panel.isConnected || panel.open || !card.hasAttribute('data-turned')) return;
            panel.showModal();
            panel.focus({preventScroll: true});
            preloadOriginal(currentImage);
            syncGallery();
            text.scrollTop = 0;
            button.setAttribute('aria-expanded', 'true');
            if (allowMotion.matches) {
                // Scale the frame and artwork. Text stays in its final typography and position.
                motion = frame.animate([
                    {...cardFrame(), opacity: .4, borderColor: 'var(--gr-accent)'},
                    {transform: 'none', opacity: 1, borderColor: 'var(--gr-details-outline)'},
                ],
                    {duration: 210, easing: 'cubic-bezier(.22, .61, .36, 1)'});
                contentAnimations = content.map(part => part.animate([{opacity: 0}, {opacity: 1}],
                    {delay: 125, duration: 95, easing: 'ease-out', fill: 'backwards'}));
            }
        };
        const finishClose = () => {
            originalRequest = undefined;
            hovered = false;
            expand.removeAttribute('aria-busy');
            panel.close();
            cancelAnimations();
            closing = false;
            button.setAttribute('aria-expanded', 'false');
            restoreCover();
            if (dialog.open && button.isConnected && !button.hidden) button.focus({preventScroll: true});
        };
        const closeDetails = () => {
            if (!panel.open || closing) return;
            if (!allowMotion.matches) {
                finishClose();
                return;
            }
            closing = true;
            syncGallery();
            const current = view.getComputedStyle(frame);
            const start = {transform: current.transform, opacity: Number(current.opacity),
                boxShadow: current.boxShadow, borderColor: current.borderTopColor};
            const contentOpacity = content.map(part => Number(view.getComputedStyle(part).opacity));
            cancelAnimations();
            // End on the visible reverse face. Fade its larger text before the two faces meet.
            motion = frame.animate([
                start,
                {transform: start.transform, boxShadow: start.boxShadow, offset: .33},
                {opacity: 1, offset: .78},
                {...cardFrame(), opacity: 0, boxShadow: '0 0 0 transparent'},
            ], {
                duration: 210, easing: 'cubic-bezier(.4, 0, .35, 1)', fill: 'forwards',
            });
            contentAnimations = content.map((part, index) => part.animate(
                [{opacity: contentOpacity[index]}, {opacity: 0}],
                {duration: 80, easing: 'ease-out', fill: 'forwards'}));
            void motion.finished.then(finishClose, () => {});
        };
        const isRouletteBackdrop = event => {
            if (event.target !== panel) return false;
            const inside = bounds => event.clientX >= bounds.left && event.clientX < bounds.right &&
                event.clientY >= bounds.top && event.clientY < bounds.bottom;
            return !inside(frame.getBoundingClientRect()) && inside(dialog.getBoundingClientRect());
        };
        let pressedBackdrop = false;
        panel.addEventListener('pointerdown', event => { pressedBackdrop = event.button === 0 && isRouletteBackdrop(event); });
        panel.addEventListener('pointercancel', () => { pressedBackdrop = false; });
        panel.addEventListener('click', event => {
            const clickedBackdrop = pressedBackdrop && event.detail > 0 && isRouletteBackdrop(event);
            pressedBackdrop = false;
            if (clickedBackdrop) closeDetails();
        });
        collapse.addEventListener('click', closeDetails);
        panel.addEventListener('cancel', event => {
            event.preventDefault();
            event.stopPropagation();
            closeDetails();
        });
        const dispose = () => {
            view.clearInterval(galleryTimer);
            doc.removeEventListener('visibilitychange', syncGallery);
            allowMotion.removeEventListener('change', syncGallery);
            cancelAnimations();
            originalCache.clear();
            viewerMotion?.cancel();
            if (viewer.open) viewer.close();
            if (panel.open) panel.close();
            panel.remove();
        };
        return {open, setDescription, setDetails, setImages, dispose};
    }

    function openRoulette(doc, collectionId, trigger) {
        const store = window.collectionStore;
        const view = doc.defaultView;
        const russian = /^(ru(?:-|$)|russian$)/i.test(doc.documentElement.lang || view.navigator.language);
        const allGames = {
            m_strId: allGamesCollectionId,
            m_strName: /^ru\b/i.test(doc.documentElement.lang || view.navigator.language)
                ? 'Все игры' : 'All Games',
            get visibleApps() {
                return (window.appStore?.allApps ?? []).filter(game => store?.BIsVisible?.(game) ?? true);
            },
        };
        let collection;
        const choices = [allGames];
        try {
            if (collectionId && collectionId !== soundtrackCollectionId) {
                collection = store?.GetCollection(collectionId);
            }
            choices.push(...(store?.userCollections ?? []).filter(choice => choice.m_strId !== soundtrackCollectionId));
        } catch {}
        if (collection && !choices.some(choice => choice.m_strId === collection.m_strId)) {
            choices.push(collection);
        }
        const collectionName = choice => {
            const id = choice.m_strId;
            if (id === 'favorite' || id === 'uncategorized') {
                return store?.SystemCollectionIdToName?.(id) || choice.m_strName;
            }
            return choice.m_strName;
        };
        collection ||= choices.find(choice => choice.m_strId === settings.collectionId)
            || choices.slice(1).find(choice => gamesIn(choice).length) || allGames;
        if (collection?.m_strId && collection.m_strId !== settings.collectionId) {
            settings.collectionId = collection.m_strId;
            saveSettings();
        }
        let wishlistMode = false;
        let wishlistGames;
        let wishlistLoad;
        let wishlistFailed = false;
        currentDialog.get(doc)?.close();

        const dialog = element(doc, 'dialog', 'gr-dialog');
        const enhanced = trigger.classList.contains('gr-enhanced-trigger') ||
            doc.body.classList.contains('se-header-actions-ready');
        if (enhanced) dialog.classList.add('gr-enhanced');
        const theme = view.getComputedStyle(doc.body);
        const spaceTheme = !enhanced && Boolean(theme.getPropertyValue('--st-background').trim());
        const glassTheme = Boolean(theme.getPropertyValue('--gd-glass').trim());
        if (!enhanced && !spaceTheme && !glassTheme && activeThemeName(doc)) {
            applyLibraryPalette(doc, dialog, theme);
        }
        dialog.setAttribute('aria-labelledby', 'gr-title');
        const head = element(doc, 'header', 'gr-head');
        const titles = element(doc, 'div');
        const title = element(doc, 'h2', '', 'Game Roulette');
        title.id = 'gr-title';
        const subtitle = element(doc, 'p');
        titles.append(title, subtitle);
        head.append(titles);
        const modeSwitch = element(doc, 'span', 'gr-mode-switch');
        modeSwitch.setAttribute('role', 'group');
        modeSwitch.setAttribute('aria-label', 'Game source');
        const libraryModeButton = element(doc, 'button', '', 'Library');
        const wishlistModeButton = element(doc, 'button', '', 'Wishlist');
        libraryModeButton.type = wishlistModeButton.type = 'button';
        libraryModeButton.setAttribute('aria-pressed', 'true');
        wishlistModeButton.setAttribute('aria-pressed', 'false');
        modeSwitch.append(libraryModeButton, wishlistModeButton);
        head.append(modeSwitch);
        const chooser = element(doc, 'select', 'gr-collections');
        chooser.setAttribute('aria-label', 'Choose a collection');
        for (const choice of choices) {
            const option = element(doc, 'option', '', collectionName(choice));
            option.value = choice.m_strId;
            chooser.append(option);
        }
        chooser.value = collection.m_strId;
        const picker = element(doc, 'span', 'gr-collection-picker');
        picker.append(chooser);
        head.append(picker);
        const offerPicker = element(doc, 'span', 'gr-collection-picker');
        offerPicker.hidden = true;
        const offers = element(doc, 'select', 'gr-collections');
        offers.setAttribute('aria-label', 'Wishlist discounts');
        offers.append(new view.Option('All games', 'all'), new view.Option('On sale', 'sale'));
        offerPicker.append(offers);
        head.append(offerPicker);
        const quickToggle = element(doc, 'button', 'gr-header-icon gr-quick-toggle');
        const arrow = element(doc, 'span', 'gr-quick-arrow');
        arrow.setAttribute('aria-hidden', 'true');
        quickToggle.append(arrow);
        quickToggle.setAttribute('aria-label', 'Spin filters');
        quickToggle.setAttribute('aria-expanded', 'false');
        quickToggle.setAttribute('aria-controls', 'gr-quick-menu');
        const quickMenu = element(doc, 'section', 'gr-quick-menu');
        quickMenu.id = 'gr-quick-menu';
        quickMenu.hidden = true;
        quickMenu.setAttribute('aria-label', 'Spin filters');
        const quickHeading = element(doc, 'h3', '', 'Spin filters');
        quickMenu.append(quickHeading);

        const settingsDialog = element(doc, 'dialog', 'gr-settings-dialog');
        settingsDialog.setAttribute('aria-labelledby', 'gr-settings-title');
        const settingsHeader = element(doc, 'header', 'gr-settings-header');
        const settingsTitle = element(doc, 'h3', '', 'Roulette settings');
        settingsTitle.id = 'gr-settings-title';
        const settingsDone = element(doc, 'button', 'gr-action', 'Done');
        settingsDone.autofocus = true;
        settingsDone.addEventListener('click', () => settingsDialog.close());
        settingsHeader.append(settingsTitle, settingsDone);
        settingsDialog.append(settingsHeader);
        const settingSwitches = new Map();
        for (const [heading, options] of rouletteSettings) {
            const group = element(doc, 'section', 'gr-settings-group');
            group.append(element(doc, 'h4', '', heading));
            for (const [key, label, inverted = false] of options) {
                const row = element(doc, 'label', 'gr-setting-row', label);
                const input = element(doc, 'input', 'gr-setting-switch');
                input.type = 'checkbox';
                input.setAttribute('role', 'switch');
                input.checked = settings[key] !== inverted;
                if (key === 'themeSong' && !themeSongAvailable()) {
                    input.disabled = true;
                    row.title = 'Requires an enabled Game Theme Song plugin';
                }
                input.addEventListener('change', () => setOption(key, input.checked !== inverted));
                settingSwitches.set(key, {input, inverted});
                row.append(input);
                group.append(row);
            }
            settingsDialog.append(group);
        }
        const close = element(doc, 'button', 'gr-close gr-header-icon');
        const closeMark = element(doc, 'span', 'gr-close-mark');
        closeMark.setAttribute('aria-hidden', 'true');
        close.append(closeMark);
        close.setAttribute('aria-label', 'Close Game Roulette');
        head.append(quickToggle, close, quickMenu);

        const field = element(doc, 'div', 'gr-field');
        const reel = element(doc, 'div', 'gr-reel');
        const track = element(doc, 'div', 'gr-track');
        const empty = element(doc, 'div', 'gr-empty', 'No eligible games in this collection');
        reel.append(track);
        const outline = element(doc, 'div', 'gr-card-outline');
        outline.setAttribute('aria-hidden', 'true');
        outline.append(element(doc, 'span'));
        outline.hidden = true;
        const pointer = element(doc, 'div', 'gr-pointer');
        pointer.setAttribute('aria-hidden', 'true');
        field.append(reel, outline, pointer, empty);

        const footer = element(doc, 'footer', 'gr-footer');
        const winnerBackdrop = element(doc, 'div', 'gr-winner-backdrop');
        winnerBackdrop.setAttribute('aria-hidden', 'true');
        const diceStage = element(doc, 'span', 'gr-dice-stage');
        diceStage.hidden = true;
        diceStage.setAttribute('aria-hidden', 'true');
        const dice = element(doc, 'canvas', 'gr-dice');
        diceStage.append(dice);
        const outcome = element(doc, 'div', 'gr-outcome');
        outcome.setAttribute('role', 'status');
        const result = element(doc, 'p', 'gr-result');
        const times = element(doc, 'p', 'gr-times');
        times.hidden = true;
        outcome.append(result);
        const metrics = element(doc, 'div', 'gr-metrics');
        const wishlistPrice = element(doc, 'span', 'gr-wishlist-price');
        wishlistPrice.hidden = true;
        const achievements = element(doc, 'span', 'gr-achievements');
        achievements.hidden = true;
        const trophy = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
        trophy.setAttribute('viewBox', '0 0 20 20');
        trophy.setAttribute('aria-hidden', 'true');
        const trophyOutline = doc.createElementNS(trophy.namespaceURI, 'path');
        trophyOutline.setAttribute('d', 'M5.5 3h9v4a4.5 4.5 0 0 1-9 0V3Zm0 1.5H2.75V6A3.5 3.5 0 0 0 6 9.5m8.5-5h2.75V6A3.5 3.5 0 0 1 14 9.5M10 11.5V16m-3.5 1h7');
        trophyOutline.setAttribute('fill', 'none');
        trophyOutline.setAttribute('stroke', 'currentColor');
        trophyOutline.setAttribute('stroke-width', '1.25');
        trophyOutline.setAttribute('stroke-linecap', 'round');
        trophyOutline.setAttribute('stroke-linejoin', 'round');
        trophy.append(trophyOutline);
        const achievementCount = element(doc, 'span', 'gr-achievement-count');
        achievements.append(trophy, achievementCount);
        metrics.append(wishlistPrice, times, achievements);
        const filters = element(doc, 'div', 'gr-filters');
        filters.setAttribute('role', 'group');
        filters.setAttribute('aria-label', 'Game filters');
        quickMenu.append(filters);
        function addFilter(text) {
            const label = element(doc, 'label', 'gr-filter');
            const checkbox = element(doc, 'input');
            checkbox.type = 'checkbox';
            const mark = element(doc, 'span', 'gr-check');
            mark.setAttribute('aria-hidden', 'true');
            label.append(checkbox, mark, text);
            filters.append(label);
            return checkbox;
        }
        const installed = addFilter('Installed');
        const neverPlayed = addFilter('Never played');
        installed.checked = settings.installed;
        neverPlayed.checked = settings.neverPlayed;
        const timeFilter = element(doc, 'fieldset', 'gr-time-filter');
        const timeSlider = element(doc, 'input');
        timeSlider.type = 'range';
        timeSlider.min = '0';
        timeSlider.max = String(timeLimits.length - 1);
        timeSlider.step = '1';
        timeSlider.id = 'gr-main-story-limit';
        timeSlider.value = timeLimits[settings.mainStoryLimit] === undefined ? timeSlider.max : String(settings.mainStoryLimit);
        const timeLabel = element(doc, 'label', '', 'Main Story');
        timeLabel.htmlFor = timeSlider.id;
        const timeValue = element(doc, 'output');
        timeLabel.append(timeValue);
        const timeTicks = element(doc, 'div', 'gr-time-ticks');
        timeTicks.setAttribute('aria-hidden', 'true');
        timeTicks.append(...['5 h', '10 h', '20 h', 'Any length'].map(label => element(doc, 'span', '', label)));
        const timeStatus = element(doc, 'p', 'gr-time-status');
        timeStatus.setAttribute('role', 'status');
        timeFilter.append(timeLabel, timeSlider, timeTicks, timeStatus);
        const budgetRow = element(doc, 'label', 'gr-budget');
        budgetRow.hidden = true;
        const budget = element(doc, 'input');
        budget.type = 'number';
        budget.min = '0';
        budget.step = '0.01';
        budget.placeholder = 'Any price';
        const currencyNote = element(doc, 'small', '', 'Steam currency');
        currencyNote.id = 'gr-budget-currency';
        budget.setAttribute('aria-describedby', currencyNote.id);
        budget.setAttribute('aria-label', 'Max price');
        budgetRow.append(element(doc, 'span', '', 'Max price'), currencyNote, budget);
        const quickFooter = element(doc, 'div', 'gr-quick-menu-footer');
        const openSettings = element(doc, 'button', 'gr-action', 'Roulette settings');
        openSettings.setAttribute('aria-haspopup', 'dialog');
        quickFooter.append(openSettings);
        quickMenu.append(budgetRow, timeFilter, quickFooter);
        const gameAction = element(doc, 'button', 'gr-action');
        const spin = element(doc, 'button', 'gr-action gr-spin', 'Spin');
        const animatePress = button => {
            if (view.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
                return button.animate([{transform: 'scale(.97)'}, {transform: 'scale(1)'}], {duration: 180, easing: 'ease-out'});
            }
        };
        const spinIcon = element(doc, 'span', 'gr-spin-icon');
        spinIcon.setAttribute('aria-hidden', 'true');
        footer.append(winnerBackdrop, outcome, metrics, gameAction, spin, diceStage);
        dialog.append(head, field, footer, settingsDialog);
        // Isolate layout from host styles and keep reel updates outside library observers.
        // Theme colors still inherit through the host.
        const dialogHost = element(doc, 'div');
        const root = dialogHost.attachShadow({mode: 'open'});
        root.append(element(doc, 'style', '', styles), dialog);
        doc.body.append(dialogHost);

        const drawnBySelection = new Map();
        let preparedSpin;
        const chosenLimit = () => timeLimits[Number(timeSlider.value)];
        const basePool = () => {
            if (!wishlistMode) return gamesIn(collection, installed.checked, neverPlayed.checked);
            const maxCents = budget.value === '' || !budget.validity.valid ? Infinity : Math.round(budget.valueAsNumber * 100);
            return (wishlistGames ?? []).filter(({wishlist}) =>
                wishlist.priceCents <= maxCents && (offers.value !== 'sale' || wishlist.discount > 0));
        };
        const activePool = () => {
            const games = basePool();
            const limit = chosenLimit();
            return limit === Infinity ? games : games.filter(game => (mainStoryHours(game) ?? Infinity) <= limit);
        };
        const selectionKey = () => JSON.stringify(wishlistMode
            ? ['wishlist', offers.value, budget.value, timeSlider.value]
            : [collection.m_strId || collection.id || collection.m_strName, installed.checked, neverPlayed.checked, timeSlider.value]);
        let timeScan;
        let spinning = false;
        function renderTimeFilter() {
            const limit = chosenLimit();
            const active = limit !== Infinity;
            timeValue.textContent = active ? 'Up to ' + limit + ' h' : 'Any length';
            timeSlider.setAttribute('aria-valuetext', timeValue.textContent);
            quickToggle.toggleAttribute('data-time-filter', active || (wishlistMode && budget.value !== '' && budget.validity.valid));
            timeStatus.hidden = !active;
            if (!active) return;
            if (timeScan) {
                const progress = timeScan.checked === undefined ? 'Loading cached playtimes…' :
                    'Checking playtimes… ' + timeScan.checked + '/' + timeScan.total;
                timeStatus.textContent = progress;
                subtitle.textContent = progress;
                return;
            }
            const unknown = basePool().filter(game => mainStoryHours(game) === undefined).length;
            timeStatus.textContent = activePool().length + ' games match · ' + unknown + ' without an estimate';
        }
        const loadWinnerVisuals = game => {
            const logoRequest = showLegacyWinnerLogo && settings.winnerLogo ? loadArtwork(doc, game, 'logo') : undefined;
            return {
                logoRequest,
                ratingRequest: settings.steamRating ? getSteamRating(game) : undefined,
                bannerRequest: settings.winnerBanner ? loadArtwork(doc, game, 'banner') : undefined,
                iconRequest: !logoRequest && !settings.hideWinnerIcon ? loadArtwork(doc, game, 'icon') : undefined,
            };
        };
        const loadWinnerDescription = async game => {
            const details = await getWinnerDetails(game);
            const summary = descriptionText(doc, details?.fullDescription);
            let storeRequest;
            const loadStore = () => storeRequest ??= getStoreDescription(game, doc, russian);
            const loadImages = async screenshots => {
                const candidates = descriptionScreenshots(game, screenshots);
                const images = await Promise.all(candidates.map(async source => ({
                    source, image: await loadArtwork(doc, game, 'screenshot', descriptionImageSources(source)),
                })));
                return images.filter(({image}) => image);
            };
            const [text, images] = await Promise.all([
                endsDescription(summary) ? summary : loadStore().then(store => {
                    if (endsDescription(store?.short ?? '')) return store.short;
                    const short = store?.short || summary;
                    const prefix = short.replace(/[\s.…]+$/u, '');
                    if (store?.about && (!prefix || store.about.startsWith(prefix))) return store.about;
                    return short;
                }),
                (async () => {
                    const cachedShots = details?.screenshots ?? [];
                    const storeShots = cachedShots.length < 4 ? ((await loadStore())?.screenshots ?? []) : [];
                    const merged = [...cachedShots, ...storeShots];
                    const images = await loadImages(merged);
                    return images.length ? images : loadImages((await loadStore())?.screenshots ?? []);
                })(),
            ]);
            return {details, text, images};
        };
        const prepareSpin = games => {
            preparedSpin = undefined;
            if (!games.length || (!wishlistMode && !settings.hltb)) return;
            const selection = selectionKey();
            const drawn = drawnBySelection.get(selection);
            const remaining = games.filter(game => !drawn?.has(game.appid));
            const eligible = remaining.length ? remaining : games;
            const game = random(eligible);
            if (game.wishlist) {
                void getWishlistAchievementCount(game);
                loadWinnerVisuals(game);
                void loadArtwork(doc, game);
            }
            preparedSpin = {
                selection, game, eligibleIds: new Set(eligible.map(item => item.appid)),
                request: settings.hltb && !checkedPlaytimes.has(Number(game.appid)) ? getCompletionTimes(game) : undefined,
                description: loadWinnerDescription(game),
            };
        };
        let winner = null;
        let winnerTheme;
        let releaseLibraryTheme;
        const syncLibraryTheme = () => {
            if (dialog.open && settings.themeSong && themeSongAvailable()) {
                releaseLibraryTheme ??= muteLibraryTheme(doc);
            } else {
                releaseLibraryTheme?.();
                releaseLibraryTheme = undefined;
            }
        };
        const stopWinnerTheme = () => {
            winnerTheme?.stop();
            winnerTheme = undefined;
        };
        let refreshWinnerOption;
        const finishTiming = {duration: 190, easing: 'ease-out'};
        const finishAnimations = [];
        const clearWinnerArt = () => {
            for (const animation of finishAnimations.splice(0)) animation.cancel();
            delete footer.dataset.winnerBanner;
            footer.style.removeProperty('--gr-winner-art');
        };
        let timingRequest;
        let timingTimer;
        const clearTimes = () => {
            clearTimeout(timingTimer);
            timingRequest = undefined;
            times.hidden = true;
            times.replaceChildren();
        };
        let motion;
        let audio;
        let centered;
        let clearWinnerTurn;
        let outlineLeft = 0;
        const snapPixel = value => {
            const scale = view.devicePixelRatio || 1;
            return Math.round(value * scale) / scale;
        };
        const measureOutline = box => {
            if (!centered) return;
            const cardWidth = box?.width ?? centered.offsetWidth;
            const width = snapPixel(cardWidth * 1.03);
            const height = snapPixel((box?.height ?? centered.offsetHeight) * 1.03);
            outlineLeft = (box?.left ?? centered.offsetLeft) + (cardWidth - width) / 2;
            const inlineSize = width + 'px';
            const blockSize = height + 'px';
            if (outline.style.inlineSize !== inlineSize) outline.style.inlineSize = inlineSize;
            if (outline.style.blockSize !== blockSize) outline.style.blockSize = blockSize;
        };
        const placeReel = (x, fixedOutlineX) => {
            translateTrack(track, x);
            if (centered) {
                translateTrack(outline, fixedOutlineX === undefined ? x + outlineLeft : snapPixel(fixedOutlineX + outlineLeft));
            }
        };
        const highlight = (card, box) => {
            if (centered === card) return;
            centered?.classList.remove('is-center');
            centered = card;
            centered?.classList.add('is-center');
            track.toggleAttribute('data-highlight', Boolean(card));
            outline.hidden = !card;
            measureOutline(box);
        };
        const draw = (games, spinningWinnerIndex = -1) => {
            highlight(null);
            // Keep the same image filter on this set of cards through the stop.
            track.toggleAttribute('data-spin-cards', spinningWinnerIndex >= 0);
            track.style.transform = '';
            if (spinningWinnerIndex >= 0) {
                for (const offset of [0, -1, 1, -2, 2, -3, 3]) {
                    const target = games[spinningWinnerIndex + offset];
                    if (target) void loadArtwork(doc, target);
                }
            }
            track.replaceChildren(...games.map((game, index) =>
                makeCard(doc, game, index === spinningWinnerIndex, spinningWinnerIndex >= 0)));
        };
        const position = card => reel.clientWidth / 2 - card.offsetLeft - card.offsetWidth / 2;
        const landingPosition = card => snapPixel(position(card));
        const centerPreview = () => {
            const fits = track.offsetWidth <= reel.clientWidth;
            const initial = track.children[fits ? Math.floor(track.children.length / 2) : Math.min(3, track.children.length - 1)];
            if (!initial) return;
            highlight(initial);
            placeReel(fits ? (reel.clientWidth - track.offsetWidth) / 2 : position(initial));
        };
        const renderPoolStatus = games => {
            const countLabel = games.length ? games.length.toLocaleString('en-US') + ' games in pool' : '';
            subtitle.textContent = wishlistMode && wishlistLoad ? 'Loading wishlist…' : countLabel;
            spin.disabled = spinning || !games.length;
            renderTimeFilter();
        };
        const renderPoolPreview = games => {
            const preview = timeScan && !games.length ? basePool() : games;
            if (timeScan) {
                empty.textContent = 'Checking playtimes…';
            } else if (wishlistMode) {
                empty.textContent = wishlistLoad ? 'Loading wishlist…' :
                    wishlistFailed ? 'Could not load the wishlist. Select Wishlist to retry.' :
                    wishlistGames?.length ? 'No games match your wishlist filters' : 'No games available to buy in your wishlist';
            } else {
                empty.textContent = collection === allGames ? 'No eligible games in your library' : 'No eligible games in this collection';
            }
            empty.hidden = Boolean(preview.length);
            reel.hidden = !preview.length;
            field.querySelector('.gr-pointer').hidden = !preview.length;
            draw(preview.slice(0, 9));
            centerPreview();
        };
        const reset = (prepare = true) => {
            stopWinnerTheme();
            clearWinnerTurn?.();
            clearWinnerTurn = undefined;
            winner = null;
            achievements.hidden = true;
            wishlistPrice.hidden = true;
            refreshWinnerOption = undefined;
            clearTimes();
            clearWinnerArt();
            delete result.dataset.winner;
            gameAction.hidden = true;
            spin.textContent = 'Spin';
            result.textContent = '';
            const games = activePool();
            renderPoolPreview(games);
            renderPoolStatus(games);
            if (prepare) prepareSpin(games);
        };

        function updateTimePool(prepare = true) {
            const selection = selectionKey();
            if (timeScan?.selection === selection) return;
            timeScan = undefined;
            const games = chosenLimit() === Infinity ? [] : basePool();
            const pending = games.filter(needsPlaytimeCheck);
            if (!pending.length) {
                reset(prepare);
                return;
            }
            const scan = {selection, total: games.length};
            timeScan = scan;
            reset(prepare);
            let hasMatches = activePool().length > 0;
            const refresh = finished => {
                const available = activePool();
                if (!winner && !spinning && (finished || (!hasMatches && available.length))) {
                    renderPoolPreview(available);
                    prepareSpin(available);
                }
                hasMatches = available.length > 0;
                renderPoolStatus(available);
            };
            void (async () => {
                await loadCachedPlaytimes();
                if (timeScan !== scan || !dialog.open) return;
                const remaining = pending.filter(needsPlaytimeCheck);
                scan.checked = games.length - remaining.length;
                if (remaining.length) refresh(false);
                for (const game of remaining) {
                    if (timeScan !== scan || !dialog.open) return;
                    if (needsPlaytimeCheck(game)) {
                        await getCompletionTimes(game, true);
                    }
                    if (timeScan !== scan || !dialog.open) return;
                    scan.checked++;
                    refresh(false);
                }
                timeScan = undefined;
                refresh(true);
            })();
        }

        const fitQuickMenu = () => {
            const space = dialog.clientHeight - head.offsetTop - quickMenu.offsetTop - 8;
            quickMenu.style.setProperty('--gr-quick-menu-space', Math.max(0, space) + 'px');
        };
        const quickMenuResize = new view.ResizeObserver(fitQuickMenu);
        const setQuickMenuOpen = open => {
            if (open === !quickMenu.hidden) return;
            quickToggle.setAttribute('aria-expanded', String(open));
            quickMenu.hidden = !open;
            if (open) {
                fitQuickMenu();
                quickMenuResize.observe(dialog);
                quickMenuResize.observe(head);
            } else {
                quickMenuResize.disconnect();
            }
        };
        const selectMode = wishlist => {
            if (wishlist === wishlistMode && !wishlistFailed) return;
            wishlistMode = wishlist;
            dialog.toggleAttribute('data-wishlist', wishlist);
            title.textContent = wishlist ? 'Wishlist Roulette' : 'Game Roulette';
            libraryModeButton.setAttribute('aria-pressed', String(!wishlist));
            wishlistModeButton.setAttribute('aria-pressed', String(wishlist));
            picker.hidden = filters.hidden = wishlist;
            offerPicker.hidden = budgetRow.hidden = !wishlist;
            quickHeading.hidden = wishlist;
            const limit = wishlist ? settings.wishlistMainStoryLimit : settings.mainStoryLimit;
            timeSlider.value = timeLimits[limit] === undefined ? timeSlider.max : String(limit);
            setQuickMenuOpen(false);
            if (wishlist && !wishlistGames && !wishlistLoad) {
                wishlistFailed = false;
                wishlistLoad = loadWishlistGames().then(games => {
                    wishlistGames = games;
                }).catch(error => {
                    wishlistFailed = true;
                    console.warn('Game Roulette could not load the wishlist', error);
                }).finally(() => {
                    wishlistLoad = undefined;
                    if (dialog.open && wishlistMode) updateTimePool();
                });
            }
            updateTimePool();
        };
        libraryModeButton.addEventListener('click', () => selectMode(false));
        wishlistModeButton.addEventListener('click', () => selectMode(true));
        offers.addEventListener('change', () => updateTimePool());
        budget.addEventListener('change', () => updateTimePool());
        quickToggle.addEventListener('click', () => setQuickMenuOpen(quickMenu.hidden));
        openSettings.addEventListener('click', () => {
            setQuickMenuOpen(false);
            settingsDialog.showModal();
        });
        settingsDialog.addEventListener('cancel', event => {
            event.preventDefault();
            event.stopPropagation();
            settingsDialog.close();
        });
        settingsDialog.addEventListener('close', () => {
            if (dialog.open) quickToggle.focus({preventScroll: true});
        });
        const isBackdrop = event => {
            if (event.target !== dialog) return false;
            const {left, right, top, bottom} = dialog.getBoundingClientRect();
            return event.clientX < left || event.clientX >= right ||
                event.clientY < top || event.clientY >= bottom;
        };
        let pressedBackdrop = false;
        dialog.addEventListener('pointerdown', event => {
            pressedBackdrop = event.button === 0 && isBackdrop(event);
        });
        dialog.addEventListener('pointercancel', () => { pressedBackdrop = false; });
        dialog.addEventListener('click', event => {
            const dismiss = pressedBackdrop && event.detail > 0 && isBackdrop(event);
            pressedBackdrop = false;
            if (dismiss) {
                dialog.close();
                return;
            }
            if (!quickToggle.contains(event.target) && !quickMenu.contains(event.target)) setQuickMenuOpen(false);
        });
        dialog.addEventListener('cancel', event => {
            if (quickMenu.hidden) return;
            event.preventDefault();
            setQuickMenuOpen(false);
            quickToggle.focus();
        });
        const updateOptions = (key, value) => {
            const toggle = settingSwitches.get(key);
            if (toggle) toggle.input.checked = value !== toggle.inverted;
            footer.toggleAttribute('data-hide-banner', !settings.winnerBanner);
            footer.toggleAttribute('data-hide-rating', !settings.steamRating);
            footer.toggleAttribute('data-hide-icon', settings.hideWinnerIcon);
            footer.toggleAttribute('data-hide-achievements', settings.hideAchievements);
            if (key === 'hltb' && !value) clearTimes();
            else if (key === 'themeSong') {
                if (!value) stopWinnerTheme();
                syncLibraryTheme();
            }
            else if (key) refreshWinnerOption?.(key);
        };
        const positionDialog = () => {
            dialog.removeAttribute('data-positioned');
            const pixelRatio = view.devicePixelRatio || 1;
            const top = Math.round(dialog.getBoundingClientRect().top * pixelRatio) / pixelRatio;
            dialog.style.setProperty('--gr-dialog-top', Math.max(0, top) + 'px');
            dialog.setAttribute('data-positioned', '');
        };
        updateOptions();
        settingChanges.add(updateOptions);
        view.addEventListener('resize', positionDialog);
        close.addEventListener('click', () => dialog.close());
        dialog.addEventListener('close', () => {
            if (settingsDialog.open) settingsDialog.close();
            timeScan = undefined;
            clearWinnerTurn?.();
            quickMenuResize.disconnect();
            settingChanges.delete(updateOptions);
            view.removeEventListener('resize', positionDialog);
            clearTimes();
            stopWinnerTheme();
            releaseLibraryTheme?.();
            releaseLibraryTheme = undefined;
            motion?.cancel();
            if (audio) void audio.context.close().catch(() => {});
            resize?.disconnect();
            dialogHost.remove();
            if (currentDialog.get(doc) === dialog) currentDialog.delete(doc);
            if (trigger.isConnected) trigger.focus({preventScroll: true});
        });
        filters.addEventListener('change', () => {
            settings.installed = installed.checked;
            settings.neverPlayed = neverPlayed.checked;
            saveSettings();
            updateTimePool();
        });
        timeSlider.addEventListener('change', () => {
            settings[wishlistMode ? 'wishlistMainStoryLimit' : 'mainStoryLimit'] = Number(timeSlider.value);
            saveSettings();
            updateTimePool();
        });
        chooser.addEventListener('change', () => {
            collection = choices.find(choice => choice.m_strId === chooser.value);
            if (collection) {
                settings.collectionId = collection.m_strId;
                saveSettings();
            }
            updateTimePool();
        });
        gameAction.addEventListener('click', async () => {
            const selected = winner;
            if (!selected || gameAction.hasAttribute('aria-disabled')) return;
            const press = animatePress(gameAction);
            if (press) {
                // Give the press time to render before Steam opens another window or closes this dialog.
                gameAction.setAttribute('aria-disabled', 'true');
                await press.finished.catch(() => {});
                gameAction.removeAttribute('aria-disabled');
                if (!dialog.open || winner !== selected) return;
            }
            stopWinnerTheme();
            const {appid, installed} = selected;
            if (selected.wishlist) {
                dialog.close();
                view.location.href = 'steam://store/' + appid;
                return;
            }
            if (!installed) {
                const installs = window.SteamClient?.Installs;
                if (installs?.OpenInstallWizard) {
                    gameAction.disabled = true;
                    try {
                        await installs.OpenInstallWizard([Number(appid)], '0');
                        dialog.close();
                        return;
                    } catch {
                        gameAction.disabled = false;
                    }
                }
                dialog.close();
                if (window.SteamUIStore?.Navigate) window.SteamUIStore.Navigate('/library/app/' + appid);
                else view.location.href = 'steam://install/' + appid;
                return;
            }
            dialog.close();
            if (window.SteamClient?.Apps?.RunGame) {
                window.SteamClient.Apps.RunGame(String(appid), '', -1, 100);
            } else {
                window.open('steam://rungameid/' + appid);
            }
        });

        const showSpin = async (games, restored) => {
            const selection = selectionKey();
            let drawn = drawnBySelection.get(selection);
            if (!drawn) {
                drawn = new Set();
                drawnBySelection.set(selection, drawn);
            }
            let eligible = games.filter(game => !drawn.has(game.appid));
            if (!eligible.length) {
                drawn.clear();
                eligible = games;
            }
            const prepared = !restored && (wishlistMode || settings.hltb) && preparedSpin?.selection === selection
                && preparedSpin.eligibleIds.size === eligible.length
                && eligible.every(game => preparedSpin.eligibleIds.has(game.appid)) ? preparedSpin : undefined;
            preparedSpin = undefined;
            const selected = restored ?? (prepared ? eligible.find(game => game.appid === prepared.game.appid) : random(eligible));
            stopWinnerTheme();
            const theme = restored ? undefined : prepareWinnerTheme(doc, selected);
            winnerTheme = theme;
            const achievementRequest = selected.wishlist ? getWishlistAchievementCount(selected) : getAchievementCount(selected);
            const request = settings.hltb ? prepared?.request ?? getCompletionTimes(selected) : undefined;
            let {logoRequest, ratingRequest, bannerRequest = loadArtwork(doc, selected, 'banner'), iconRequest} =
                loadWinnerVisuals(selected);
            const descriptionRequest = prepared?.description ?? loadWinnerDescription(selected);
            const hasPreviousResult = Boolean(winner);
            clearWinnerTurn?.();
            clearWinnerTurn = undefined;
            winner = null;
            achievements.hidden = true;
            wishlistPrice.hidden = true;
            refreshWinnerOption = undefined;
            clearTimes();
            clearWinnerArt();
            delete result.dataset.winner;
            gameAction.hidden = true;
            result.textContent = '';

            const duration = restored || games.length === 1 ? 0 : nextSpinDuration();
            const revealWinner = duration > 0 && view.matchMedia('(prefers-reduced-motion: no-preference)').matches;
            const firstIndex = 4;
            const cardsPerSecond = 6;
            const winnerIndex = firstIndex + Math.round(duration / 1000 * cardsPerSecond);
            const startGame = games.find(game => String(game.appid) === centered?.dataset.appid) || selected;
            let previousCenterX;
            if (duration && hasPreviousResult && centered?.classList.contains('gr-winner')) {
                const oldCards = Array.from(track.children);
                const centerIndex = oldCards.indexOf(centered);
                const visibleCards = oldCards.slice(centerIndex - firstIndex, centerIndex + firstIndex + 1);
                const byId = new Map(games.map(game => [String(game.appid), game]));
                const leadingGames = visibleCards.map(card => byId.get(card.dataset.appid));
                if (leadingGames.length === 2 * firstIndex + 1 && leadingGames.every(Boolean)) {
                    previousCenterX = centered.offsetLeft + new view.DOMMatrixReadOnly(track.style.transform).m41;
                    centered.classList.remove('gr-winner');
                    oldCards.slice(0, centerIndex - firstIndex).forEach(card => card.remove());
                    oldCards.slice(centerIndex + firstIndex + 1).forEach(card => card.remove());
                    const cards = buildSpinCards(games, startGame, selected, firstIndex, winnerIndex, leadingGames);
                    for (const offset of [0, -1, 1, -2, 2, -3, 3]) {
                        const target = cards[winnerIndex + offset];
                        if (target) void loadArtwork(doc, target);
                    }
                    track.append(...cards.slice(visibleCards.length).map((game, index) =>
                        makeCard(doc, game, index + visibleCards.length === winnerIndex, true)));
                    measureOutline();
                }
            }
            if (previousCenterX === undefined) {
                draw(buildSpinCards(games, startGame, selected, firstIndex, winnerIndex), duration ? winnerIndex : -1);
            }
            const firstCard = track.children[firstIndex];
            const startX = previousCenterX === undefined ? position(firstCard) : previousCenterX - firstCard.offsetLeft;
            const winningCard = track.children[winnerIndex];
            const endX = landingPosition(winningCard);
            const landingWidth = reel.clientWidth;
            if (!restored && settings.sound) {
                try {
                    const AudioContext = view.AudioContext || view.webkitAudioContext;
                    if (AudioContext && !audio) {
                        const context = new AudioContext();
                        const output = context.createGain();
                        output.gain.value = outputGain;
                        output.connect(context.destination);
                        audio = {context, output};
                    }
                    if (audio?.context.state === 'suspended') void audio.context.resume().catch(() => {});
                } catch {}
            }
            if (duration) {
                outline.classList.remove('is-settling');
                field.setAttribute('data-spinning', '');
                diceStage.hidden = false;
                result.append(element(doc, 'span', 'gr-spin-status', 'Spinning…'));
                try {
                    highlight(firstCard);
                    placeReel(startX);
                    motion = animateReel({view, track, reel, startX, endX, duration, firstIndex, winningCard, outline, highlight, placeReel, audio, dice});
                    if (!await motion.finished) return;
                } finally {
                    motion = undefined;
                    diceStage.hidden = true;
                    field.removeAttribute('data-spinning');
                }
            }
            if (!dialog.open) return;
            const finalX = reel.clientWidth === landingWidth ? endX : landingPosition(winningCard);
            highlight(winningCard);
            if (!duration || finalX !== endX) placeReel(finalX, finalX);
            winningCard.classList.add('gr-winner');
            const art = winningCard.firstElementChild;
            const cardTilt = element(doc, 'div', 'gr-card-tilt');
            const cardTurn = element(doc, 'div', 'gr-card-turn');
            const description = element(doc, 'div', 'gr-card-description');
            const orbit = element(doc, 'div', 'gr-card-orbit');
            orbit.setAttribute('aria-hidden', 'true');
            orbit.append(element(doc, 'span', 'gr-orbit-die'));
            for (let index = 0; index < 4; index++) orbit.append(element(doc, 'span', 'gr-orbit-star'));
            const backTitle = element(doc, 'p', 'gr-card-back-title', 'Game Roulette');
            description.setAttribute('aria-hidden', 'true');
            description.append(orbit, backTitle);
            cardTurn.append(art, description);
            cardTilt.append(cardTurn);
            const turnButton = element(doc, 'button', 'gr-card-turn-button');
            turnButton.type = 'button';
            const descriptionLabel = russian ? 'Открыть описание игры' : 'Open game description';
            turnButton.setAttribute('aria-label', descriptionLabel);
            turnButton.title = descriptionLabel;
            const resetTilt = bindWinnerTilt(winningCard, cardTilt, turnButton);
            const restoreCover = () => winningCard.removeAttribute('data-turned');
            const expanded = bindExpandedDescription(dialog, winningCard, turnButton, description, russian, restoreCover);
            const descriptionReady = descriptionRequest.then(({details, text, images}) => {
                expanded.setDetails(details);
                expanded.setDescription(text);
                expanded.setImages(images);
            });
            let openingDescription = false;
            turnButton.addEventListener('click', async () => {
                if (openingDescription || winningCard.hasAttribute('data-turned')) return;
                openingDescription = true;
                try {
                    await descriptionReady;
                    if (!dialog.open || !turnButton.isConnected) return;
                    resetTilt();
                    winningCard.setAttribute('data-turned', '');
                    const flip = description.getAnimations().find(animation => animation.transitionProperty === 'transform');
                    if (flip) await flip.finished.catch(() => {});
                    expanded.open();
                } finally {
                    openingDescription = false;
                }
            });
            winningCard.append(turnButton, cardTilt);
            clearWinnerTurn = () => {
                resetTilt();
                restoreCover();
                winningCard.replaceChildren(art);
                expanded.dispose();
            };
            if (restored) winningCard.classList.add('gr-restored');
            else {
                const hasFinishSound = settings.sound && audio?.context.state === 'running';
                playSoftTone(audio, 520, .044, finishPeakGain);
                playSoftTone(audio, 618, .064, .010, .052);
                void theme?.playAfter(hasFinishSound ? 140 : 0, () => dialog.open && winnerTheme === theme);
            }
            let backdropAnimation;
            const showArt = (image, banner) => {
                if (!image || !dialog.open || !track.contains(winningCard) || !winningCard.classList.contains('gr-winner')) return;
                if (!banner && footer.hasAttribute('data-winner-banner')) return;
                footer.toggleAttribute('data-winner-banner', banner);
                footer.style.setProperty('--gr-winner-art', 'url(' + JSON.stringify(image.src) + ')');
                if (revealWinner && settings.winnerBanner) {
                    backdropAnimation?.cancel();
                    backdropAnimation = winnerBackdrop.animate([{opacity: 0}, {opacity: 1}], finishTiming);
                    finishAnimations.push(backdropAnimation);
                }
            };
            void loadArtwork(doc, selected).then(cover => showArt(cover, false));
            winner = selected;
            drawn.add(selected.appid);
            if (!restored) {
                lastWinnerBySelection.delete(selection);
                lastWinnerBySelection.set(selection, selected.appid);
                if (lastWinnerBySelection.size > 64) lastWinnerBySelection.delete(lastWinnerBySelection.keys().next().value);
            }
            result.dataset.winner = '';
            const appid = Number(selected.appid);
            const hasStorePage = selected.app_type === 1 && Number.isInteger(appid) && appid > 0 && appid < 0x80000000;
            const name = element(doc, hasStorePage ? 'a' : 'span', 'gr-winner-name');
            if (hasStorePage) {
                name.href = 'steam://store/' + appid;
                name.addEventListener('click', () => dialog.close());
            }
            showWinnerTitle(doc, result, name, selected.display_name);
            const isCurrentWinner = () => dialog.open && winner === selected &&
                track.contains(winningCard) && winningCard.classList.contains('gr-winner');
            void achievementRequest.then(progress => {
                if (!progress || !isCurrentWinner()) return;
                const { unlocked, total } = progress;
                achievementCount.textContent = unlocked === undefined ? String(total) : unlocked + '/' + total;
                achievements.title = unlocked === undefined
                    ? total + ' Steam achievements'
                    : unlocked + ' of ' + total + ' Steam achievements unlocked';
                achievements.hidden = false;
            });
            void logoRequest?.then(logo => {
                if (!logo || !settings.winnerLogo || !isCurrentWinner()) return;
                const {bounds, ratio, displayWidth} = logo;
                const image = logo.image.cloneNode();
                image.alt = '';
                const frame = element(doc, 'span', 'gr-winner-logo');
                frame.style.inlineSize = displayWidth + 'px';
                frame.style.aspectRatio = String(ratio);
                image.style.width = 100 / bounds.width + '%';
                image.style.height = 100 / bounds.height + '%';
                image.style.left = -100 * bounds.x / bounds.width + '%';
                image.style.top = -100 * bounds.y / bounds.height + '%';
                frame.append(image);
                const caption = element(doc, 'span', 'gr-winner-caption');
                caption.append(...result.childNodes);
                result.append(frame, caption);
            });
            const showTimes = completionRequest => {
                const token = {};
                timingRequest = token;
                times.replaceChildren(element(doc, 'span', 'gr-times-loading', 'Loading time…'));
                times.hidden = false;
                timingTimer = setTimeout(() => {
                    if (!dialog.open || timingRequest !== token) return;
                    times.textContent = 'HLTB is taking longer than usual.';
                }, 6000);
                void completionRequest.then(completion => {
                    if (!isCurrentWinner() || timingRequest !== token) return;
                    clearTimeout(timingTimer);
                    times.replaceChildren();
                    const estimates = completion?.values ?? [];
                    const values = estimates.some(([label]) => label === 'Main Story')
                        ? estimates.filter(([label]) => label !== 'Main + Extras')
                        : estimates;
                    times.hidden = false;
                    if (!values.length) times.textContent = 'HLTB time unavailable';
                    for (const [label, hours] of values) {
                        const metric = element(doc, 'span');
                        const shortLabel = selected.wishlist
                            ? ({'Main Story': 'Story', 'Main + Extras': 'Story+'})[label] ?? label
                            : label;
                        const time = hours.toLocaleString('en-US', {maximumFractionDigits: 1}) + ' h';
                        const text = element(doc, 'span', 'gr-metric-text', shortLabel);
                        text.append(' ', element(doc, 'strong', '', time));
                        if (shortLabel !== label) metric.title = label + ' · ' + time;
                        metric.append(text);
                        times.append(metric);
                    }
                });
            };
            let bannerShown = false;
            let ratingShown = false;
            let iconShown = false;
            refreshWinnerOption = key => {
                if (key === 'hltb' && settings.hltb && !timingRequest) {
                    showTimes(request ?? getCompletionTimes(selected));
                }
                if (key === 'winnerBanner' && settings.winnerBanner && !bannerShown) {
                    bannerShown = true;
                    void bannerRequest.then(banner => showArt(banner, true));
                }
                if (key === 'steamRating' && settings.steamRating && !ratingShown) {
                    ratingShown = true;
                    ratingRequest ??= getSteamRating(selected);
                    void ratingRequest.then(rating => {
                        if (rating && isCurrentWinner()) name.append(reviewRatingBadge(doc, rating));
                    });
                }
                if (key === 'hideWinnerIcon' && !settings.hideWinnerIcon && !iconShown && !logoRequest) {
                    iconShown = true;
                    iconRequest ??= loadArtwork(doc, selected, 'icon');
                    void iconRequest.then(icon => {
                        if (!icon || !isCurrentWinner()) return;
                        const image = icon.cloneNode();
                        image.className = 'gr-winner-icon';
                        image.alt = '';
                        result.prepend(image);
                    });
                }
            };
            for (const key of settingSwitches.keys()) refreshWinnerOption(key);
            spin.replaceChildren(spinIcon, 'Spin again');
            if (selected.wishlist) {
                const {price, originalPrice, discount} = selected.wishlist;
                wishlistPrice.replaceChildren();
                if (discount > 0 && originalPrice && originalPrice !== price) {
                    wishlistPrice.append(element(doc, 's', '', originalPrice));
                }
                wishlistPrice.append(element(doc, 'strong', '', price));
                if (discount > 0) wishlistPrice.append(element(doc, 'span', 'gr-discount', '−' + discount + '%'));
                wishlistPrice.hidden = false;
                gameAction.textContent = 'Open Store Page';
            } else if (selected.installed) {
                const playIcon = element(doc, 'span', 'gr-play-icon', '▶');
                playIcon.setAttribute('aria-hidden', 'true');
                gameAction.replaceChildren(playIcon, 'Play');
            } else {
                gameAction.textContent = 'Install';
            }
            gameAction.disabled = false;
            gameAction.hidden = false;
            if (revealWinner) {
                for (const control of [outcome, metrics, gameAction, spin]) {
                    finishAnimations.push(control.animate([
                        {opacity: 0, translate: '0 3px'},
                        {opacity: 1, translate: '0 0'},
                    ], finishTiming));
                }
            }
            prepareSpin(activePool());
            return true;
        };
        const runSpin = async (restored, restoreFocus = false) => {
            if (spinning || spin.disabled) return;
            const games = activePool();
            if (!games.length) { reset(); return; }
            spinning = spin.disabled = true;
            timeFilter.disabled = true;
            installed.disabled = true;
            neverPlayed.disabled = true;
            chooser.disabled = true;
            libraryModeButton.disabled = wishlistModeButton.disabled = offers.disabled = budget.disabled = true;
            try {
                const finished = await showSpin(games, restored);
                if (!finished && dialog.open) reset();
            } catch (error) {
                console.error('Game Roulette could not finish the spin', error);
                if (dialog.open) reset();
            } finally {
                spinning = false;
                if (dialog.open) {
                    chooser.disabled = false;
                    libraryModeButton.disabled = wishlistModeButton.disabled = offers.disabled = budget.disabled = false;
                    installed.disabled = false;
                    neverPlayed.disabled = false;
                    timeFilter.disabled = false;
                    spin.disabled = !activePool().length;
                    if (restoreFocus && !spin.disabled) spin.focus({preventScroll: true});
                }
            }
        };
        spin.addEventListener('click', event => {
            animatePress(spin);
            void runSpin(undefined, event.detail === 0);
        });
        const resize = new doc.defaultView.ResizeObserver(() => {
            if (!dialog.open || motion) return;
            measureOutline();
            if (winner) {
                const target = track.querySelector('.gr-winner');
                if (target) {
                    const x = landingPosition(target);
                    placeReel(x, x);
                }
            } else centerPreview();
        });
        resize.observe(reel);
        currentDialog.set(doc, dialog);
        dialog.showModal();
        syncLibraryTheme();
        const lastAppId = collection ? lastWinnerBySelection.get(selectionKey()) : undefined;
        const restored = lastAppId === undefined ? undefined
            : activePool().find(game => game.appid === lastAppId);
        updateTimePool(!restored);
        if (restored) void runSpin(restored, true);
        positionDialog();
        (spin.disabled ? close : spin).focus();
    }

    function updateLibraryMenu() {
        const popups = window.g_PopupManager?.GetPopups();
        const main = popups?.find(view => view.m_strName?.startsWith('SP Desktop'))?.m_popup?.document;
        const popup = popups?.find(view => view.m_popup?.document?.title === 'Library Supernav')?.m_popup;
        const menu = popup?.document;
        if (!menu?.body) return;
        if (!observedLibraryMenus.has(menu)) {
            observedLibraryMenus.add(menu);
            new popup.MutationObserver(updateLibraryMenu).observe(menu.body, {subtree: true, childList: true});
        }
        const existing = menu.querySelector('.gr-library-menu-item');
        if (!main?.documentElement.hasAttribute('data-gr-library-menu')) {
            existing?.remove();
            return;
        }
        if (existing) return;
        const item = menu.querySelector('.contextMenuContents > [role="menuitem"]');
        if (!item) return;
        const button = element(menu, 'button', item.className + ' gr-library-menu-item', 'Game Roulette');
        button.type = 'button';
        button.setAttribute('role', 'menuitem');
        button.style.cssText = 'display:block;width:100%;text-align:start;font:inherit;border:0;color:inherit';
        button.addEventListener('click', () => {
            const libraryTab = main.querySelector('.SuperNav > .SuperNavMenu.Selected .MenuButton');
            if (!libraryTab || !libraryPath().startsWith('/library/')) return;
            popup.SteamClient?.Window?.HideWindow?.();
            openRoulette(main, collectionRoute(), libraryTab);
        });
        item.parentElement.append(button);
    }

    function attach(doc, libraryWindow) {
        if (!doc?.body || attached.has(doc)) return;
        attached.add(doc);
        doc.head.append(element(doc, 'style', '', styles));
        if (fontBase64) {
            const fontBytes = Uint8Array.from(atob(fontBase64), char => char.charCodeAt(0));
            const face = new doc.defaultView.FontFace('Germania One', fontBytes);
            doc.fonts.add(face);
            void face.load().catch(() => doc.fonts.delete(face));
        }
        let queued = false;
        let observedLayout = [];
        let toolbarTrigger;
        let floatingLauncher;
        let floatingTheme;
        const layoutSize = new doc.defaultView.ResizeObserver(() => schedule());
        const watchLayout = nodes => {
            if (nodes.length === observedLayout.length && nodes.every((node, i) => observedLayout[i] === node)) return;
            layoutSize.disconnect();
            nodes.forEach(node => layoutSize.observe(node));
            observedLayout = nodes;
        };
        const visible = node => node?.checkVisibility({opacityProperty: true, visibilityProperty: true});
        const extraSlotFits = (anchor, existing, minAnchorWidth = null) => {
            if (!visible(anchor)) return false;
            const row = anchor.parentElement;
            const view = doc.defaultView;
            const style = view.getComputedStyle(row);
            if (!style.display.includes('flex') || style.flexDirection !== 'row' || style.flexWrap !== 'nowrap') return false;
            const pixels = value => Number.parseFloat(value) || 0;
            const gap = pixels(style.columnGap);
            const usable = row.clientWidth - pixels(style.paddingLeft) - pixels(style.paddingRight);
            let required = 30;
            for (const child of row.children) {
                if (child === existing || !visible(child)) continue;
                const childStyle = view.getComputedStyle(child);
                if (['absolute', 'fixed'].includes(childStyle.position)) continue;
                const width = child === anchor && minAnchorWidth && pixels(childStyle.flexShrink) > 0
                    ? Math.max(minAnchorWidth, pixels(childStyle.minWidth)) : child.offsetWidth;
                required += width + pixels(childStyle.marginLeft) + pixels(childStyle.marginRight) + gap;
            }
            return usable >= required;
        };
        const footerPlacement = (anchor, existing) => {
            if (!visible(anchor)) return null;
            const row = anchor.parentElement;
            const style = doc.defaultView.getComputedStyle(row);
            if (style.position === 'static' || anchor.offsetParent !== row) return null;
            const bounds = anchor.getBoundingClientRect();
            const left = style.direction === 'rtl' ? bounds.left - 36 : bounds.right + 6;
            const rowBounds = row.getBoundingClientRect();
            if (left < rowBounds.left || left + 30 > rowBounds.right) return null;
            if ([...row.children].some(child => {
                if (child === anchor || child === existing || !visible(child)) return false;
                const box = child.getBoundingClientRect();
                return box.left < left + 30 && box.right > left && box.top < bounds.bottom && box.bottom > bounds.top;
            })) return null;
            return {
                left: anchor.offsetLeft + (style.direction === 'rtl' ? -36 : anchor.offsetWidth + 6),
                top: anchor.offsetTop + (anchor.offsetHeight - 30) / 2,
            };
        };
        const setMenuFallback = value => {
            if (doc.documentElement.hasAttribute('data-gr-library-menu') === value) return;
            doc.documentElement.toggleAttribute('data-gr-library-menu', value);
            updateLibraryMenu();
        };
        const syncLaunchers = () => {
            const glyph = toolbarTrigger?.firstElementChild;
            const hasSize = node => {
                if (!visible(node)) return false;
                const {width, height} = node.getBoundingClientRect();
                return width > 0 && height > 0;
            };
            const needsFallback = !hasSize(toolbarTrigger) || !hasSize(glyph);
            setMenuFallback(needsFallback);
            if (!libraryWindow) return;
            if (!needsFallback) {
                floatingLauncher?.remove();
                return;
            }
            if (!floatingLauncher) {
                floatingLauncher = element(doc, 'div', 'gr-floating-launcher');
                floatingLauncher.style.cssText = 'display:block!important;position:fixed!important;inset:auto 16px 54px auto!important;z-index:500!important';
                const shadow = floatingLauncher.attachShadow({mode: 'open'});
                const style = element(doc, 'style', '', `
                    button {
                        color: var(--gr-ink, var(--gd-ink, var(--se-text, #eff4f9)));
                        background: var(--gr-inset, var(--gd-card, var(--se-bg, rgb(var(--st-color-1, 33, 39, 51)))));
                        border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
                        border-radius: 999px;
                        padding: 6px 12px;
                        font: 600 12px/1.4 "Motiva Sans", system-ui, sans-serif;
                        cursor: pointer;
                        -webkit-app-region: no-drag;
                    }
                    button:hover { border-color: currentColor; }
                    button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
                `);
                const button = element(doc, 'button', '', 'Game Roulette');
                button.type = 'button';
                button.addEventListener('click', () => openRoulette(doc, collectionRoute(), button));
                shadow.append(style, button);
            }
            const themeName = activeThemeName(doc);
            if (!floatingLauncher.isConnected || floatingTheme !== themeName) {
                floatingTheme = themeName;
                floatingLauncher.style.removeProperty('--gr-ink');
                floatingLauncher.style.removeProperty('--gr-inset');
                floatingLauncher.style.removeProperty('color-scheme');
                const theme = doc.defaultView.getComputedStyle(doc.body);
                if (themeName && !['--gd-glass', '--st-background', '--se-surface'].some(token =>
                    theme.getPropertyValue(token).trim())) {
                    applyLibraryPalette(doc, floatingLauncher, theme);
                }
                if (!floatingLauncher.isConnected) doc.body.append(floatingLauncher);
            }
        };
        const triggerSize = new doc.defaultView.ResizeObserver(() => schedule());
        const triggerStyles = new doc.defaultView.MutationObserver(() => schedule());
        const watchTrigger = trigger => {
            if (trigger !== toolbarTrigger) {
                triggerSize.disconnect();
                triggerStyles.disconnect();
                toolbarTrigger = trigger;
                if (trigger) {
                    triggerSize.observe(trigger);
                    if (trigger.firstElementChild) triggerSize.observe(trigger.firstElementChild);
                    const attributes = {attributes: true, attributeFilter: ['class', 'style', 'hidden']};
                    if (trigger.firstElementChild) triggerStyles.observe(trigger.firstElementChild, attributes);
                    for (let node = trigger; node; node = node.parentElement) {
                        triggerStyles.observe(node, attributes);
                    }
                }
            }
        };
        const mount = () => {
            queued = false;
            const existing = doc.querySelector('.gr-roulette-item');
            if (!libraryPath().startsWith('/library/')) {
                existing?.remove();
                watchLayout([]);
                watchTrigger(null);
                floatingLauncher?.remove();
                setMenuFallback(false);
                currentDialog.get(doc)?.close();
                return;
            }

            const enhancedTop = doc.querySelector('body.se-header-actions-ready .se-list-top:not(.gr-enhanced-trigger)');
            const link = enhancedTop ? null : doc.querySelector('a[href$="/library/collections"]');
            const activeTheme = activeThemeName(doc);
            const useSearch = !enhancedTop && activeTheme && !['glass-dusk', 'Steam', 'Steam-Enhanced'].includes(activeTheme);
            const search = useSearch ? librarySearch(doc) : null;
            const searchRow = search?.parentElement;
            const filter = doc.querySelector('.Container > .AdvancedSearchContainer:has(.AdvancedSearchButton)');
            const home = doc.querySelector('.GameListHomeAndSearch > .HomeBox:has(a[href$="/library/home"])');
            const addGame = doc.querySelector('.BottomBar > .AddGameButton');
            watchLayout([link, searchRow, filter?.parentElement, home?.parentElement, addGame?.parentElement].filter(Boolean));
            let searchSlot = null;
            if (search?.querySelector('input') && visible(search)) {
                const rowStyle = doc.defaultView.getComputedStyle(searchRow);
                const columnGap = Number.parseFloat(rowStyle.columnGap) || 0;
                const occupied = existing?.matches('.gr-search-trigger') && existing.parentElement === searchRow;
                const currentWidth = search.getBoundingClientRect().width;
                const usableWidth = occupied ? currentWidth : currentWidth - 30 - columnGap;
                if (rowStyle.display.includes('flex') && rowStyle.flexDirection === 'row' &&
                    rowStyle.flexWrap === 'nowrap' && usableWidth >= 132) searchSlot = search;
            }
            const nativeItem = !searchSlot && visible(link) ? link.closest('._2CEKFex6JMsAse2lqMMjUp') : null;
            let extraAnchor;
            let footer;
            if (libraryWindow && !enhancedTop && !searchSlot && !nativeItem) {
                if (extraSlotFits(filter, existing)) extraAnchor = filter;
                else if (extraSlotFits(home, existing, 132)) extraAnchor = home;
                else {
                    footer = footerPlacement(addGame, existing);
                    if (footer) extraAnchor = addGame;
                }
            }
            const positionFooter = trigger => {
                if (!footer) return;
                trigger.style.left = footer.left + 'px';
                trigger.style.top = footer.top + 'px';
            };
            if (enhancedTop && existing?.classList.contains('gr-enhanced-trigger') &&
                existing.parentElement === enhancedTop.parentElement) return syncLaunchers();
            if (searchSlot && existing?.matches('.gr-search-trigger') && searchSlot.nextElementSibling === existing) return syncLaunchers();
            if (nativeItem && existing?.previousElementSibling === nativeItem) return syncLaunchers();
            if (extraAnchor && existing?.matches('.gr-anchor-trigger') && extraAnchor.nextElementSibling === existing) {
                positionFooter(existing);
                return syncLaunchers();
            }
            existing?.remove();
            if (!enhancedTop && !nativeItem && !searchSlot && !extraAnchor) {
                watchTrigger(null);
                return syncLaunchers();
            }

            let classes;
            if (enhancedTop) classes = ['se-list-top', 'gr-enhanced-trigger', 'gr-roulette-item'];
            else if (searchSlot) classes = ['gr-search-trigger', 'gr-roulette-item'];
            else if (extraAnchor) classes = ['gr-anchor-trigger', 'gr-roulette-item', ...(footer ? ['gr-footer-trigger'] : [])];
            else classes = [...link.classList].filter(name => name !== 'eNLOx4LVceeMwRvTVWh3' && name !== 'Selected');
            const trigger = element(doc, 'button', [...classes, 'gr-trigger'].join(' '));
            trigger.type = 'button';
            trigger.title = 'Game Roulette';
            trigger.setAttribute('aria-label', 'Game Roulette');
            const glyph = element(doc, 'span', 'gr-glyph');
            glyph.setAttribute('aria-hidden', 'true');
            const nativeIcon = nativeItem && link.firstElementChild;
            if (nativeIcon && doc.defaultView.getComputedStyle(nativeIcon).width === '30px') {
                glyph.dataset.stockSize = '';
            }
            trigger.append(glyph);
            trigger.addEventListener('click', () => openRoulette(doc, collectionRoute(), trigger));
            if (enhancedTop) {
                enhancedTop.before(trigger);
            } else if (searchSlot) {
                const filterContainer = searchRow.querySelector(':scope > .AdvancedSearchContainer');
                const filterButton = filterContainer?.querySelector('.AdvancedSearchButton');
                const filterIcon = filterButton?.querySelector('svg :is(path, line, use, rect)');
                if (filterIcon) {
                    const {fill, stroke, color} = doc.defaultView.getComputedStyle(filterIcon);
                    trigger.style.setProperty('--gr-toolbar-icon', stroke !== 'none' ? stroke : fill !== 'none' ? fill : color);
                }
                if (filterButton && !filterButton.matches(':hover, :focus-within')) {
                    const backdrop = doc.defaultView.getComputedStyle(filterContainer).backgroundColor;
                    const {backgroundColor, border, borderRadius} = doc.defaultView.getComputedStyle(filterButton);
                    trigger.style.setProperty('--gr-toolbar-background', backdrop);
                    trigger.style.setProperty('--gr-toolbar-fill', backgroundColor);
                    trigger.style.setProperty('--gr-toolbar-border', border);
                    trigger.style.setProperty('--gr-toolbar-radius', borderRadius);
                }
                searchSlot.after(trigger);
            } else if (extraAnchor) {
                const reference = extraAnchor.querySelector('.AdvancedSearchButton, a') || extraAnchor;
                trigger.style.setProperty('--gr-anchor-color', doc.defaultView.getComputedStyle(reference).color);
                positionFooter(trigger);
                extraAnchor.after(trigger);
            } else {
                const item = element(doc, 'div', nativeItem.className + ' gr-roulette-item');
                const surface = element(doc, 'div', link.parentElement.className);
                surface.append(trigger);
                item.append(surface);
                nativeItem.after(item);
            }
            watchTrigger(trigger);
            syncLaunchers();
        };
        const schedule = () => {
            if (queued) return;
            queued = true;
            doc.defaultView.requestAnimationFrame(mount);
        };
        const layoutChanges = new doc.defaultView.MutationObserver(schedule);
        layoutChanges.observe(doc.body, {subtree: true, childList: true});
        layoutChanges.observe(doc.head, {childList: true, subtree: true, characterData: true});
        doc.head.addEventListener('load', schedule, true);
        const browser = window.MainWindowBrowserManager?.m_browser;
        browser?.on?.('finished-request', schedule);
        mount();
    }

    console.info("Game Roulette frontend ready");
    Millennium.AddWindowCreateHook?.(view => {
        if (view.m_strName?.startsWith('SP ') && !view.m_strName.includes('BPM')) {
            attach(view.m_popup?.document, view.m_strName.startsWith('SP Desktop'));
        } else if (view.m_popup?.document?.title === 'Library Supernav') {
            updateLibraryMenu();
        }
    });

    const react = window.SP_REACT;
    const api = window.MILLENNIUM_API;
    if (!react || !api?.Field || !api?.Toggle || !api.IconsModule?.Settings) return;

    const h = react.createElement;
    function SettingsToggle({name, label, description}) {
        const [value, setValue] = react.useState(settings[name]);
        react.useEffect(() => {
            const update = (key, next) => { if (key === name) setValue(next); };
            settingChanges.add(update);
            return () => settingChanges.delete(update);
        }, [name]);
        return h(api.Field, {label, description, bottomSeparator: 'standard', focusable: true},
            h(api.Toggle, {
                value,
                disabled: name === 'themeSong' && !themeSongAvailable(),
                onChange: next => setOption(name, next),
            })
        );
    }

    return {
        title: 'Game Roulette',
        icon: h(api.IconsModule.Settings),
        content: h(react.Fragment, null,
            h(SettingsToggle, {name: 'hltb', label: 'HLTB Support', description: 'Show HowLongToBeat estimates, including Main + Extras when Main Story is unavailable.'}),
            h(SettingsToggle, {name: 'sound', label: 'Sound', description: 'Play sounds during the spin and when a game is picked.'}),
            h(SettingsToggle, {name: 'themeSong', label: 'Game Theme Song Support',
                description: 'Prepare the winner’s music during the spin. Requires Game Theme Song.'}),
            h(SettingsToggle, {name: 'winnerBanner', label: 'Winner Banner', description: 'Show the winning game’s banner behind the result.'}),
            h(SettingsToggle, {name: 'steamRating', label: 'Steam Review Rating', description: 'Show a star and arc beside the winner. The arc shows the share of positive Steam reviews. Hover for the exact percentage and review count.'}),
            showLegacyWinnerLogo
                ? h(SettingsToggle, {name: 'winnerLogo', label: 'Show Winner Logo', description: 'Show the winning game’s logo above its name when a suitable transparent logo is available.'})
                : h(SettingsToggle, {name: 'hideWinnerIcon', label: 'Hide Game Icon', description: 'Hide the game icon next to the winning game’s name.'})
        ),
    };
}

