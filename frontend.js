function startGameRoulette(fontBase64 = "") {
    const settingsKey = 'game-roulette.settings';
    const settings = {hltb: true, sound: true, winnerBanner: true, winnerLogo: true, hideWinnerIcon: false, hideAchievements: false, steamRating: true, collectionId: '', installed: false, neverPlayed: false, mainStoryLimit: 3};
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
    const quickSettings = [
        ['hltb', 'HLTB Support'],
        ['sound', 'Sound'],
        ['winnerBanner', 'Winner Banner'],
        ['steamRating', 'Steam Review Rating'],
        ['hideWinnerIcon', 'Hide Game Icon'],
        ['hideAchievements', 'Hide Achievements'],
    ];
    function setOption(name, value) {
        if (settings[name] === value) return;
        settings[name] = value;
        saveSettings();
        for (const listener of settingChanges) listener(name, value);
    }

    const attached = new WeakSet();
    const currentDialog = new WeakMap();
    const lastWinnerBySelection = new Map();
    const soundtrackCollectionId = 'type-music';
    const coverCache = new WeakMap();
    const pendingCardArtwork = new WeakMap();
    const tickPeakGain = 0.013;
    const finishPeakGain = 0.011;
    const outputGain = 10 ** (6 / 20);
    const pendingArtDetails = new Map();
    const reviewCache = new Map();

    const styles = `
        .gr-roulette-item { flex: 0 0 auto; }
        :where(.gr-trigger) {
            display: inline-flex; align-items: center; justify-content: center;
            padding: 0; border: none; color: inherit; cursor: pointer;
        }
        .gr-trigger:focus-visible { outline: 1px solid currentColor; outline-offset: -2px; }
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
            border-radius: var(--gr-radius); font: inherit; color-scheme: dark;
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
            --gr-radius: 4px;
            --gr-window-radius: 14px;
            --gr-cover-radius: 7px;
            --gr-banner-shade: var(--gr-surface);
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
        .gr-quick-menu {
            position: absolute; right: 30px; top: calc(50% + 23px); z-index: 1;
            box-sizing: border-box; width: min(256px, calc(100% - 46px));
            max-height: min(420px, 60vh); overflow-y: auto;
            padding: 12px 14px; border: 1px solid var(--gr-border); border-radius: 12px;
            background: color-mix(in srgb, var(--gr-surface) 92%, var(--gr-ink));
            box-shadow: 0 12px 32px #0008; font: 13px/1.3 system-ui, sans-serif;
        }
        .gr-quick-menu h3 { margin: 0 0 7px; font: 600 13px/1.3 system-ui, sans-serif; }
        .gr-quick-menu > label {
            display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 35px;
            border-top: 1px solid var(--gr-border); cursor: pointer;
        }
        .gr-quick-menu > input { appearance: none; position: relative; flex: 0 0 34px; height: 19px; margin: 0;
            border: 1px solid var(--gr-border); border-radius: 20px; background: var(--gr-inset); cursor: pointer; }
        .gr-quick-menu > input::before { content: ''; position: absolute; inset: 2px auto 2px 2px;
            aspect-ratio: 1; border-radius: 50%; background: var(--gr-ink); }
        .gr-quick-menu > input:checked { background: color-mix(in srgb, var(--gr-accent) 46%, var(--gr-inset)); border-color: var(--gr-accent); }
        .gr-quick-menu > input:checked::before { inset-inline: auto 2px; }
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
        .gr-dialog .gr-header-icon:focus-visible, .gr-dialog .gr-quick-menu input:focus-visible {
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
        .gr-card.is-center .gr-card-art { filter: saturate(1.05) brightness(1.05); }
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
        .gr-field[data-spinning] .gr-card-outline.is-settling > span {
            opacity: .5;
            filter: blur(.5px);
        }
        .gr-card-outline::before {
            content: ''; position: absolute; inset: -1px; border-radius: inherit;
            box-shadow: 0 0 24px color-mix(in srgb, var(--gr-accent) 38%, transparent), 0 8px 24px rgb(0 0 0 / .55);
            opacity: var(--gr-glow-opacity, 1);
        }
        .gr-footer[data-hide-banner]::before { display: none; }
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
        .gr-footer {
            --gr-chip-fill: color-mix(in srgb, var(--gr-ink) 6%, transparent);
            --gr-chip-border: color-mix(in srgb, var(--gr-ink) 7%, transparent);
            --gr-chip-height: 31px;
            position: relative; isolation: isolate; display: flex; align-items: center;
            flex-wrap: wrap; justify-content: flex-end; gap: 12px 16px; padding-block-start: 25px;
            box-sizing: border-box; min-block-size: clamp(126px, min(14.1vw, 29vh), 150px);
            align-content: center;
        }
        .gr-footer::before {
            content: ''; position: absolute; z-index: -1; pointer-events: none;
            inset: 0 16% 0 0; background: var(--gr-winner-art, none) center 55% / cover;
            filter: blur(22px) saturate(2) brightness(.66); opacity: .55; clip-path: inset(0);
            mask-image: linear-gradient(to right, #000 28%, transparent 96%), linear-gradient(to bottom, #000 34%, transparent 100%);
            mask-composite: intersect;
        }
        .gr-footer[data-winner-banner]::before {
            inset: 0;
            z-index: -2;
            background: var(--gr-winner-art) center 52% / cover no-repeat;
            filter: saturate(1.32); opacity: 1; mask-image: none;
        }
        .gr-footer[data-winner-banner]:not([data-hide-banner])::after {
            content: ''; position: absolute; z-index: -1; pointer-events: none; inset: 0;
            background:
                linear-gradient(90deg, var(--gr-banner-shade),
                    color-mix(in srgb, var(--gr-banner-shade) 93%, transparent) 17%,
                    color-mix(in srgb, var(--gr-banner-shade) 14%, transparent) 50%,
                    color-mix(in srgb, var(--gr-banner-shade) 14%, transparent) 63%,
                    color-mix(in srgb, var(--gr-banner-shade) 75%, transparent) 85%, var(--gr-banner-shade)),
                linear-gradient(0deg, var(--gr-banner-shade),
                    color-mix(in srgb, var(--gr-banner-shade) 60%, transparent) 28%,
                    color-mix(in srgb, var(--gr-banner-shade) 15%, transparent) 50%,
                    color-mix(in srgb, var(--gr-banner-shade) 10%, transparent) 75%);
        }
        .gr-dialog[data-darker-banner-color] {
            --gr-banner-shade: color-mix(in srgb, var(--gr-surface) 35%, black);
        }
        .gr-dialog[data-space-theme] { --gr-banner-shade: black; }
        .gr-dialog .gr-footer > button.gr-action {
            display: inline-flex; align-items: center; justify-content: center; gap: 7px;
            flex: 0 0 auto; min-inline-size: 92px; padding: 0 16px;
            font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
            border-radius: 999px !important;
            box-shadow: none !important; text-shadow: none !important;
            background: var(--gr-chip-fill) !important;
            color: var(--gr-ink) !important;
        }
        .gr-footer > button.gr-action { min-block-size: 35px; }
        .gr-footer > .gr-action:hover:not(:disabled) {
            background: color-mix(in srgb, var(--gr-ink) 11%, transparent) !important;
        }
        .gr-dialog .gr-footer > .gr-action:focus-visible { outline: 1px solid var(--gr-accent) !important; outline-offset: 2px; }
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
        .gr-times > span:not(.gr-times-loading), .gr-achievements, .gr-footer > .gr-action {
            box-sizing: border-box; min-block-size: var(--gr-chip-height);
            border-radius: 999px; background: var(--gr-chip-fill);
            border: 1px solid var(--gr-chip-border);
            backdrop-filter: blur(8px);
        }
        .gr-times > span:not(.gr-times-loading), .gr-achievements {
            display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px;
            line-height: 16px;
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
        if (game.app_type !== 1 || !Number.isSafeInteger(appid) || appid <= 0 || appid >= 0x80000000) return;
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

    async function lookupCompletionTimes(appid, name) {
        const getValues = data => [['Main Story', data?.comp_main], ['Main + Extras', data?.comp_plus], ['100%', data?.comp_100]]
            .filter(([, hours]) => Number.isFinite(hours) && hours > 0);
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
        let values = getValues(payload?.success ? payload.data : null);
        const hasMainStory = entries => entries.some(([label]) => label === 'Main Story');
        if (!hasMainStory(values)) {
            const lookup = window.HLTBForSteamLookup || (args =>
                Millennium.callServerMethod?.('hltb-for-millennium', 'GetHltbData', args));
            const backup = await read(() => lookup({app_id: appid, fallback_name: name, force_refresh: false}));
            const extra = getValues(backup?.success ? backup.data : null);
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
        const edition = game.rtStoreAssetModifyTime || 0;
        const local = filename => '/assets/' + id + '/' + filename + '?c=' + edition;
        const images = [];
        try {
            images.push(...(appStore?.GetCustomVerticalCapsuleURLs?.(game) || []));
            images.push(...(appStore?.GetCachedVerticalCapsuleURL?.(game) || []));
        } catch {}
        images.push(local('library_600x900.jpg'));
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
            const cdn = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/' + id + '/';
            images.push(cdn + 'library_600x900.jpg', local('library_header.jpg'), local('header.jpg'), cdn + 'header.jpg');
        } else {
            try { images.push(...(appStore?.GetCustomLandcapeImageURLs?.(game) || [])); } catch {}
            images.push(local('header.jpg'));
        }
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

    async function libraryArtSources(game, kind) {
        const id = Number(game.appid);
        if (!Number.isInteger(id) || id <= 0) return [];
        const images = [];
        const logo = kind === 'logo';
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
        const store = window.appStore;
        const cached = store?.GetCachedIconURLsForApp?.(game);
        return [...new Set([
            ...(Array.isArray(cached) ? cached : [cached]),
            store?.GetIconURLForApp?.(game),
        ].filter(source => typeof source === 'string' && source))];
    }

    function loadArtwork(doc, game, kind = 'cover') {
        let cache = coverCache.get(doc);
        if (!cache) {
            cache = new Map();
            coverCache.set(doc, cache);
        }
        const key = [game.appid, game.rt_custom_image_mtime, game.rtStoreAssetModifyTime, kind].join(':');
        const cached = cache.get(key);
        if (cached && cached.expires > Date.now()) return cached.request;

        const entry = {expires: Infinity, request: null};
        entry.request = (async () => {
            const sources = kind === 'cover' ? artSources(game)
                : kind === 'icon' ? iconSources(game) : await libraryArtSources(game, kind);
            for (const source of sources) {
                const image = new doc.defaultView.Image();
                let timeout;
                try {
                    if (kind === 'logo' && new URL(source, doc.baseURI).origin !== doc.location.origin) {
                        image.crossOrigin = 'anonymous';
                    }
                    image.src = source;
                    await Promise.race([
                        image.decode(),
                        new Promise((resolve, reject) => { timeout = setTimeout(reject, 2200); }),
                    ]);
                    const minWidth = kind === 'icon' ? 16 : 48;
                    const minHeight = kind === 'icon' ? 16 : 32;
                    if (image.naturalWidth < minWidth || image.naturalHeight < minHeight) continue;
                    if (kind === 'banner' && image.naturalWidth * 9 < image.naturalHeight * 16) continue;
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
            entry.expires = Date.now() + (image ? 300000 : 20000);
            return image;
        });
        cache.set(key, entry);
        if (cache.size > 160) cache.delete(cache.keys().next().value);
        return entry.request;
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
        art.append(label);
        card.append(art);
        const loadCover = () => void loadArtwork(doc, game).then(cover => {
            if (!cover || !card.isConnected) return;
            const image = cover.cloneNode();
            image.alt = '';
            const wide = cover.naturalWidth >= cover.naturalHeight;
            card.classList.toggle('gr-card-wide', wide);
            if (!wide) label.hidden = true;
            art.append(image);
            if (prepareSharpCover) {
                const sharpLayer = image.cloneNode();
                sharpLayer.classList.add('gr-cover-sharp-layer');
                art.append(sharpLayer);
            }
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

    function translateTrack(track, x) {
        const transform = 'translate3d(' + x + 'px, 0, 0)';
        if (track.style.transform !== transform) track.style.transform = transform;
    }

    function animateReel({view, track, reel, startX, endX, duration, firstIndex, winningCard, outline, highlight, placeReel, audio}) {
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

    function openRoulette(doc, collectionId, trigger) {
        const store = window.collectionStore;
        const view = doc.defaultView;
        let collection;
        let choices = [];
        try {
            if (collectionId && collectionId !== soundtrackCollectionId) {
                collection = store?.GetCollection(collectionId);
            }
            if (!collection) {
                choices = (store?.userCollections || []).filter(choice => choice.m_strId !== soundtrackCollectionId);
            }
        } catch {}
        const collectionName = choice => {
            if (!choice) return 'Steam Collections';
            const id = choice.m_strId;
            if (id === 'favorite' || id === 'uncategorized') {
                return store?.SystemCollectionIdToName?.(id) || choice.m_strName;
            }
            return choice.m_strName;
        };
        collection ||= choices.find(choice => choice.m_strId === settings.collectionId)
            || choices.find(choice => gamesIn(choice).length) || choices[0];
        if (collection?.m_strId && collection.m_strId !== settings.collectionId) {
            settings.collectionId = collection.m_strId;
            saveSettings();
        }
        currentDialog.get(doc)?.close();

        const dialog = element(doc, 'dialog', 'gr-dialog');
        const enhanced = trigger.classList.contains('gr-enhanced-trigger');
        if (enhanced) dialog.classList.add('gr-enhanced');
        const theme = view.getComputedStyle(doc.body);
        const spaceTheme = !enhanced && Boolean(theme.getPropertyValue('--st-background').trim());
        dialog.toggleAttribute('data-space-theme', spaceTheme);
        dialog.toggleAttribute('data-darker-banner-color', enhanced ||
            (!theme.getPropertyValue('--gd-glass').trim() && !spaceTheme));
        dialog.setAttribute('aria-labelledby', 'gr-title');
        const head = element(doc, 'header', 'gr-head');
        const titles = element(doc, 'div');
        const title = element(doc, 'h2', '', 'Game Roulette');
        title.id = 'gr-title';
        const subtitle = element(doc, 'p');
        titles.append(title, subtitle);
        head.append(titles);
        let chooser;
        if (choices.length) {
            chooser = element(doc, 'select', 'gr-collections');
            chooser.setAttribute('aria-label', 'Choose a collection');
            for (const choice of choices) {
                const option = element(doc, 'option', '', collectionName(choice));
                option.value = choice.m_strId;
                chooser.append(option);
            }
            chooser.value = collection?.m_strId || "";
            const picker = element(doc, 'span', 'gr-collection-picker');
            picker.append(chooser);
            head.append(picker);
        }
        const quickToggle = element(doc, 'button', 'gr-header-icon gr-quick-toggle');
        const arrow = element(doc, 'span', 'gr-quick-arrow');
        arrow.setAttribute('aria-hidden', 'true');
        quickToggle.append(arrow);
        quickToggle.setAttribute('aria-label', 'Quick settings');
        quickToggle.setAttribute('aria-expanded', 'false');
        quickToggle.setAttribute('aria-controls', 'gr-quick-menu');
        const quickMenu = element(doc, 'section', 'gr-quick-menu');
        quickMenu.id = 'gr-quick-menu';
        quickMenu.hidden = true;
        quickMenu.setAttribute('aria-label', 'Quick settings');
        quickMenu.append(element(doc, 'h3', '', 'Quick settings'));
        const quickInputs = new Map();
        for (const [key, label] of quickSettings) {
            const row = element(doc, 'label', '', label);
            const input = element(doc, 'input');
            input.type = 'checkbox';
            input.setAttribute('role', 'switch');
            input.checked = settings[key];
            input.addEventListener('change', () => setOption(key, input.checked));
            quickInputs.set(key, input);
            row.append(input);
            quickMenu.append(row);
        }
        const close = element(doc, 'button', 'gr-close gr-header-icon');
        const closeMark = element(doc, 'span', 'gr-close-mark');
        closeMark.setAttribute('aria-hidden', 'true');
        close.append(closeMark);
        close.setAttribute('aria-label', 'Close Game Roulette');
        head.append(quickToggle, close, quickMenu);

        const field = element(doc, 'div', 'gr-field');
        field.setAttribute('aria-hidden', 'true');
        const reel = element(doc, 'div', 'gr-reel');
        const track = element(doc, 'div', 'gr-track');
        const empty = element(doc, 'div', 'gr-empty', 'No eligible games in this collection');
        reel.append(track);
        const outline = element(doc, 'div', 'gr-card-outline');
        outline.append(element(doc, 'span'));
        outline.hidden = true;
        field.append(reel, outline, element(doc, 'div', 'gr-pointer'), empty);

        const footer = element(doc, 'footer', 'gr-footer');
        const outcome = element(doc, 'div', 'gr-outcome');
        outcome.setAttribute('role', 'status');
        const result = element(doc, 'p', 'gr-result');
        const times = element(doc, 'p', 'gr-times');
        times.hidden = true;
        outcome.append(result);
        const metrics = element(doc, 'div', 'gr-metrics');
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
        metrics.append(times, achievements);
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
        quickMenu.append(timeFilter);
        const gameAction = element(doc, 'button', 'gr-action');
        const spin = element(doc, 'button', 'gr-action gr-spin', 'Spin');
        const spinIcon = element(doc, 'span', 'gr-spin-icon');
        spinIcon.setAttribute('aria-hidden', 'true');
        footer.append(outcome, metrics, gameAction, spin);
        dialog.append(head, field, footer);
        // Isolate layout from host styles and keep reel updates outside library observers.
        // Theme colors still inherit through the host.
        const dialogHost = element(doc, 'div');
        const root = dialogHost.attachShadow({mode: 'open'});
        root.append(element(doc, 'style', '', styles), dialog);
        doc.body.append(dialogHost);

        const drawnBySelection = new Map();
        let preparedSpin;
        const chosenLimit = () => timeLimits[Number(timeSlider.value)];
        const basePool = () => gamesIn(collection, installed.checked, neverPlayed.checked);
        const timeMatches = game => (mainStoryHours(game) ?? Infinity) <= chosenLimit();
        const spinPool = () => chosenLimit() === Infinity ? basePool() : basePool().filter(timeMatches);
        const selectionKey = () => JSON.stringify([collection.m_strId || collection.id || collection.m_strName, installed.checked, neverPlayed.checked, timeSlider.value]);
        let timeScan;
        function renderTimeFilter() {
            const limit = chosenLimit();
            const active = limit !== Infinity;
            timeValue.textContent = active ? 'Up to ' + limit + ' h' : 'Any length';
            timeSlider.setAttribute('aria-valuetext', timeValue.textContent);
            quickToggle.toggleAttribute('data-time-filter', active);
            timeStatus.hidden = !active;
            if (!active) return;
            if (timeScan) {
                const progress = 'Checking playtimes… ' + timeScan.checked + '/' + timeScan.total;
                timeStatus.textContent = progress;
                subtitle.textContent = progress;
                return;
            }
            const unknown = basePool().filter(game => mainStoryHours(game) === undefined).length;
            timeStatus.textContent = spinPool().length + ' games match · ' + unknown + ' without an estimate';
        }
        const prepareSpin = games => {
            preparedSpin = undefined;
            if (!settings.hltb || !games.length) return;
            const selection = selectionKey();
            const drawn = drawnBySelection.get(selection);
            const remaining = games.filter(game => !drawn?.has(game.appid));
            const eligible = remaining.length ? remaining : games;
            const game = random(eligible);
            preparedSpin = {
                selection, game, eligibleIds: new Set(eligible.map(item => item.appid)),
                request: checkedPlaytimes.has(Number(game.appid)) ? undefined : getCompletionTimes(game),
            };
        };
        let winner = null;
        let refreshWinnerOption;
        const clearWinnerArt = () => {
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
        const reset = (prepare = true) => {
            winner = null;
            achievements.hidden = true;
            refreshWinnerOption = undefined;
            clearTimes();
            clearWinnerArt();
            delete result.dataset.winner;
            const games = timeScan ? [] : spinPool();
            const preview = timeScan ? basePool() : games;
            const countLabel = games.length ? games.length.toLocaleString('en-US') + ' games in pool' : '';
            subtitle.textContent = timeScan ? 'Checking playtimes…' :
                (chooser ? countLabel : (collectionName(collection) + (countLabel ? ' · ' + countLabel : '')));
            gameAction.hidden = true;
            spin.textContent = 'Spin';
            spin.disabled = !games.length;
            result.textContent = '';
            empty.textContent = timeScan ? 'Checking playtimes…' :
                (collection ? 'No eligible games in this collection' : 'No Steam collections available');
            empty.hidden = Boolean(preview.length);
            reel.hidden = !preview.length;
            field.querySelector('.gr-pointer').hidden = !preview.length;
            draw(preview.slice(0, 9));
            centerPreview();
            renderTimeFilter();
            if (prepare) prepareSpin(games);
        };

        function updateTimePool(prepare = true) {
            if (timeScan && timeScan.collection === collection && chosenLimit() !== Infinity) {
                reset(false);
                return;
            }
            timeScan = undefined;
            const allGames = chosenLimit() === Infinity ? [] : gamesIn(collection);
            const pending = allGames.filter(needsPlaytimeCheck);
            if (!pending.length) {
                reset(prepare);
                return;
            }
            const scan = {collection, total: allGames.length, checked: allGames.length - pending.length};
            timeScan = scan;
            reset(false);
            void (async () => {
                for (const game of pending) {
                    if (timeScan !== scan || !dialog.open) return;
                    if (needsPlaytimeCheck(game)) {
                        await getCompletionTimes(game, true);
                    }
                    if (timeScan !== scan || !dialog.open) return;
                    scan.checked++;
                    renderTimeFilter();
                }
                timeScan = undefined;
                reset();
            })();
        }

        const setQuickMenuOpen = open => {
            quickToggle.setAttribute('aria-expanded', String(open));
            quickMenu.hidden = !open;
        };
        quickToggle.addEventListener('click', () => setQuickMenuOpen(quickMenu.hidden));
        dialog.addEventListener('click', event => {
            if (!quickToggle.contains(event.target) && !quickMenu.contains(event.target)) setQuickMenuOpen(false);
        });
        dialog.addEventListener('cancel', event => {
            if (quickMenu.hidden) return;
            event.preventDefault();
            setQuickMenuOpen(false);
            quickToggle.focus();
        });
        const updateOptions = (key, value) => {
            const input = quickInputs.get(key);
            if (input) input.checked = value;
            footer.toggleAttribute('data-hide-banner', !settings.winnerBanner);
            footer.toggleAttribute('data-hide-rating', !settings.steamRating);
            footer.toggleAttribute('data-hide-icon', settings.hideWinnerIcon);
            footer.toggleAttribute('data-hide-achievements', settings.hideAchievements);
            if (key === 'hltb' && !value) clearTimes();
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
            timeScan = undefined;
            settingChanges.delete(updateOptions);
            view.removeEventListener('resize', positionDialog);
            clearTimes();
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
            settings.mainStoryLimit = Number(timeSlider.value);
            saveSettings();
            updateTimePool();
        });
        chooser?.addEventListener('change', () => {
            collection = choices.find(choice => choice.m_strId === chooser.value);
            if (collection) {
                settings.collectionId = collection.m_strId;
                saveSettings();
            }
            updateTimePool();
        });
        gameAction.addEventListener('click', async () => {
            if (!winner) return;
            const {appid, installed} = winner;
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

        const runSpin = async (restored, restoreFocus = false) => {
            if (timeScan) return;
            const games = spinPool();
            if (!games.length) { reset(); return; }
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
            const prepared = !restored && settings.hltb && preparedSpin?.selection === selection
                && preparedSpin.eligibleIds.size === eligible.length
                && eligible.every(game => preparedSpin.eligibleIds.has(game.appid)) ? preparedSpin : undefined;
            preparedSpin = undefined;
            const selected = restored ?? (prepared ? eligible.find(game => game.appid === prepared.game.appid) : random(eligible));
            const request = settings.hltb ? prepared?.request ?? getCompletionTimes(selected) : undefined;
            const achievementRequest = getAchievementCount(selected);
            let ratingRequest = settings.steamRating ? getSteamRating(selected) : undefined;
            let bannerRequest = settings.winnerBanner ? loadArtwork(doc, selected, 'banner') : undefined;
            const logoRequest = showLegacyWinnerLogo && settings.winnerLogo ? loadArtwork(doc, selected, 'logo') : undefined;
            let iconRequest = !logoRequest && !settings.hideWinnerIcon ? loadArtwork(doc, selected, 'icon') : undefined;
            const hasPreviousResult = Boolean(winner);
            winner = null;
            achievements.hidden = true;
            refreshWinnerOption = undefined;
            clearTimes();
            clearWinnerArt();
            delete result.dataset.winner;
            spin.disabled = true;
            timeFilter.disabled = true;
            installed.disabled = true;
            neverPlayed.disabled = true;
            if (chooser) chooser.disabled = true;
            gameAction.hidden = true;
            result.textContent = 'Spinning…';

            const duration = restored || games.length === 1 ? 0 : nextSpinDuration();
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
                highlight(firstCard);
                placeReel(startX);
                motion = animateReel({view, track, reel, startX, endX, duration, firstIndex, winningCard, outline, highlight, placeReel, audio});
                const completed = await motion.finished;
                motion = undefined;
                field.removeAttribute('data-spinning');
                if (!completed) return;
            }
            if (!dialog.open) return;
            const finalX = reel.clientWidth === landingWidth ? endX : landingPosition(winningCard);
            highlight(winningCard);
            if (!duration || finalX !== endX) placeReel(finalX, finalX);
            winningCard.classList.add('gr-winner');
            if (restored) winningCard.classList.add('gr-restored');
            else {
                playSoftTone(audio, 520, .044, finishPeakGain);
                playSoftTone(audio, 618, .064, .010, .052);
            }
            const showArt = (image, banner) => {
                if (!image || !dialog.open || !track.contains(winningCard) || !winningCard.classList.contains('gr-winner')) return;
                if (!banner && footer.hasAttribute('data-winner-banner')) return;
                footer.toggleAttribute('data-winner-banner', banner);
                footer.style.setProperty('--gr-winner-art', 'url(' + JSON.stringify(image.src) + ')');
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
                achievementCount.textContent = unlocked + '/' + total;
                achievements.title = unlocked + ' of ' + total + ' Steam achievements unlocked';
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
                        const text = element(doc, 'span', 'gr-metric-text', label);
                        text.append(' ', element(doc, 'strong', '', hours.toLocaleString('en-US', {maximumFractionDigits: 1}) + ' h'));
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
                    bannerRequest ??= loadArtwork(doc, selected, 'banner');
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
            for (const [key] of quickSettings) refreshWinnerOption(key);
            installed.disabled = false;
            neverPlayed.disabled = false;
            timeFilter.disabled = false;
            if (chooser) chooser.disabled = false;
            spin.disabled = false;
            spin.replaceChildren(spinIcon, 'Spin again');
            if (selected.installed) {
                const playIcon = element(doc, 'span', 'gr-play-icon', '▶');
                playIcon.setAttribute('aria-hidden', 'true');
                gameAction.replaceChildren(playIcon, 'Play');
            } else {
                gameAction.textContent = 'Install';
            }
            gameAction.disabled = false;
            gameAction.hidden = false;
            if (restoreFocus) spin.focus({preventScroll: true});
            prepareSpin(spinPool());
        };
        spin.addEventListener('click', event => { void runSpin(undefined, event.detail === 0); });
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
        const lastAppId = collection ? lastWinnerBySelection.get(selectionKey()) : undefined;
        const restored = lastAppId === undefined ? undefined
            : spinPool().find(game => game.appid === lastAppId);
        updateTimePool(!restored);
        if (restored && !timeScan) void runSpin(restored);
        positionDialog();
        (spin.disabled ? close : spin).focus();
    }

    function attach(doc) {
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
        const mount = () => {
            queued = false;
            const existing = doc.querySelector('.gr-roulette-item');
            if (!libraryPath().startsWith('/library/')) {
                existing?.remove();
                currentDialog.get(doc)?.close();
                return;
            }

            const enhancedTop = doc.querySelector('body.se-header-actions-ready .se-list-top:not(.gr-enhanced-trigger)');
            if (enhancedTop && existing?.classList.contains('gr-enhanced-trigger') &&
                existing.parentElement === enhancedTop.parentElement) return;
            const link = doc.querySelector('a[href$="/library/collections"]');
            const nativeItem = link?.closest('._2CEKFex6JMsAse2lqMMjUp');
            if (!enhancedTop && nativeItem && existing?.previousElementSibling === nativeItem) return;
            existing?.remove();
            if (!enhancedTop && !nativeItem) return;

            const classes = enhancedTop
                ? ['se-list-top', 'gr-enhanced-trigger', 'gr-roulette-item']
                : [...link.classList].filter(name => name !== 'eNLOx4LVceeMwRvTVWh3' && name !== 'Selected');
            const trigger = element(doc, 'button', [...classes, 'gr-trigger'].join(' '));
            trigger.type = 'button';
            trigger.title = 'Game Roulette';
            trigger.setAttribute('aria-label', 'Game Roulette');
            const glyph = element(doc, 'span', 'gr-glyph');
            glyph.setAttribute('aria-hidden', 'true');
            const nativeIcon = enhancedTop ? null : link.firstElementChild;
            if (nativeIcon && doc.defaultView.getComputedStyle(nativeIcon).width === '30px') {
                glyph.dataset.stockSize = '';
            }
            trigger.append(glyph);
            trigger.addEventListener('click', () => openRoulette(doc, collectionRoute(), trigger));
            if (enhancedTop) {
                enhancedTop.before(trigger);
                return;
            }
            const item = element(doc, 'div', nativeItem.className + ' gr-roulette-item');
            const surface = element(doc, 'div', link.parentElement.className);
            surface.append(trigger);
            item.append(surface);
            nativeItem.after(item);
        };
        const schedule = () => {
            if (queued) return;
            queued = true;
            doc.defaultView.requestAnimationFrame(mount);
        };
        new doc.defaultView.MutationObserver(schedule).observe(doc.body, {subtree: true, childList: true});
        const browser = window.MainWindowBrowserManager?.m_browser;
        browser?.on?.('finished-request', schedule);
        mount();
    }

    console.info("Game Roulette frontend ready");
    Millennium.AddWindowCreateHook?.(view => {
        if (view.m_strName?.startsWith('SP ') && !view.m_strName.includes('BPM')) {
            attach(view.m_popup?.document);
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
            h(SettingsToggle, {name: 'winnerBanner', label: 'Winner Banner', description: 'Show the winning game’s banner behind the result.'}),
            h(SettingsToggle, {name: 'steamRating', label: 'Steam Review Rating', description: 'Show a star and arc beside the winner. The arc shows the share of positive Steam reviews. Hover for the exact percentage and review count.'}),
            showLegacyWinnerLogo
                ? h(SettingsToggle, {name: 'winnerLogo', label: 'Show Winner Logo', description: 'Show the winning game’s logo above its name when a suitable transparent logo is available.'})
                : h(SettingsToggle, {name: 'hideWinnerIcon', label: 'Hide Game Icon', description: 'Hide the game icon next to the winning game’s name.'})
        ),
    };
}
