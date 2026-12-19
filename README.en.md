# Race Radar · 赛事雷达

> **Never miss a contest deadline again.** — a local, privacy-first **AI hackathon & contest deadline tracker** for Windows.

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Windows EXE](https://img.shields.io/badge/Windows-EXE%20%E2%80%A2%20v0.1.0-blue)](https://github.com/Ron-dali/race-radar/releases)

**⬇️ Download (Windows x64)**: <https://github.com/Ron-dali/race-radar/releases>
Unzip `race-radar-0.1.0-win-x64.zip` → double-click `race-radar.exe`.

> 中文说明见 [README.md](README.md)

![Race Radar main screen — timeline list](docs/screenshot-main.png)

## What is it?

Race Radar uses **AI web search (DeepSeek native `deepseek_web_search`)** to find competitions that are
**still open for registration** — hackathons, startup contests, innovation awards, student competitions,
government grant programs — and puts them on **one sortable timeline** with a Gantt-style view of
registration windows and event dates.

You mark what you entered (★) → it automatically searches official **shortlist / finalist / award lists**
for your project name and shows your progress.

Everything runs **locally on your computer** (`127.0.0.1`). Your API key and data stay in a local `data/` folder.

## Features

| | |
|---|---|
| 🔍 **AI finds the contests** | One prompt asks DeepSeek to search the web and return structured JSON (name, dates, host, prize, contact, link…). No separate search-provider subscription. |
| 🕒 **Only "still open" contests** | Every scan reads **your computer's clock** and only keeps entries whose registration end date is today or later; a local filter double-checks. |
| 📊 **Timeline list** | One row per contest: name + summary · draggable divider · Gantt bar (registration / event / today) + dates · 4 buttons. Drag the vertical bar to resize; double-click resets. |
| ⭐ **Registered → pinned to top** | Click the star (lit gold = registered). Registered rows get a gold border and a "★ Registered · Pinned" tag. |
| ✅ **Progress tracking** | After registering, type your project name → it searches the official shortlist/finalist/award lists and reports: screening / shortlisted / final / awarded / not listed / unknown (never guesses). |
| 🗂 **Multiple tracks (tabs)** | Each track has its own keywords; rotation + cap per scan (all keywords are used, max 8 per run, cursor carries over). |
| 📄 **Detail sheet** | Organizer · "prestige" S/A/B/C + reason · prizes · next stage · city & online/offline · contact · **one-click open the official sign-up page**. |
| ➕ **Manual add** · 🔁 **hide / restore** · 🧹 **clean duplicates** · 🌐 **中文 / English** · ⏰ **schedule** (manual / 6h / daily / weekly) · 🚀 optional autostart. |
| 💻 **Single EXE** (Node SEA) · **zero runtime dependencies** · runs from source too: `node src/cli.mjs`. |

## Quick start (Windows)

1. Download the zip from [Releases](https://github.com/Ron-dali/race-radar/releases), unzip, double-click `race-radar.exe`
   - Windows may show "Windows protected your PC" → **More info → Run anyway** (unsigned binary).
2. Your browser opens `http://127.0.0.1:3344` → **first-run wizard** (4 steps: language → tracks → identity/region → API key)
3. Next time: double-click → straight to the board.

**No key needed to look around**: 6 sample rows + the timeline work offline. AI search needs a key.

### One DeepSeek API key is all you need

| Use | How | Cost |
|---|---|---|
| **Model** (reads pages, returns JSON) | `deepseek-chat` · `https://api.deepseek.com/v1` | per token (cheap) |
| **Web search** | **DeepSeek native `deepseek_web_search` server tool** (`deepseek-flash`) | token billing only (since 2026-11-18) |

Get a key at <https://platform.deepseek.com> → API keys. Put it in **⚙ Settings → DeepSeek API Key**.

> `deepseek_web_search` is a server-side tool: the model decides when to search, may rewrite queries,
> open pages and iterate (we observed 3 steps / 8 tool calls for one keyword). We use it to do
> "search + extract" in one call, so no separate search API (Tavily, Serper…) is required.

## Using it

| Want to… | Where |
|---|---|
| switch / rename / add a track | tabs at top (✎ rename); `+ New track` |
| edit this track's keywords | "✎ Edit keywords" under the tabs |
| **resize** the info column ↔ timeline | drag the vertical bar between them (also in the header); double-click = reset; width is remembered (localStorage) |
| **register** a contest | the ★ button on the row (lit gold = registered, pinned to top) |
| **details** | "Details" button (or click the row) |
| open the official page | "↗ Website" button or the gold button in the detail sheet |
| **hide** a contest you don't care about | "Not for me" — hidden from the list, won't be reported again by later scans; restore from the **Hidden** filter |
| **add a contest manually** | `+ Add a race` (top right of the list) |
| see progress | "My entries" cards / "My progress" in the detail sheet |
| change language | 「中 / EN」 top right |
| reset | ⚙ Settings → "Reset settings" (contest data is kept) |

## Where is my data?

- EXE: `data\` next to the exe (`config.json`, `races.json`, `scans.json`)
- Source: `data\` in the project
- Override with env `RR_DATA_DIR`

Your **API key lives only in `data/config.json` on your machine** and is never sent anywhere else.
Don't paste screenshots/issues with your key visible.

## CLI

```bash
race-radar                 # open the UI (default)
race-radar --no-open       # serve only
race-radar --scan          # scan once silently
race-radar --boot          # on-boot mode: scan only if the schedule says it's due
race-radar --reset         # reset config
```

## How it works (30-second version)

```
your track keywords ──▶ DeepSeek web search (deepseek_web_search) ──▶ model returns JSON (name/dates/host/prize/link)
                                            │
                                            ├─▶ races.json  (mark "AI found · unconfirmed")
                                            │
"registered + my project name" ──▶ search "contest + project + shortlist" ──▶ status (screening/shortlist/final/award)
```

**Rules we never break**

- first real scan **removes the sample rows** automatically (`seedsRemoved`)
- only contests whose **registration end ≥ today** (using your local clock)
- **no cap on number of results**
- every AI result must have a **source URL** — otherwise it's dropped
- dates unknown → left **empty**, never invented
- shortlist not found → "**No list found**", never guessed
- status is inferred from official list keywords → the UI says **the organizer's notice prevails**
- dedupe understands variants (full-width brackets / traditional Chinese / subtitles / same host + fuzzy)
- hide is soft-delete (`hidden: true`) so you can restore it; hidden entries still block duplicates

## Development

```bash
git clone https://github.com/Ron-dali/race-radar.git && cd race-radar
node src/cli.mjs                    # dev run (Node ≥ 20, zero dependencies)
node tests/smoke.mjs                # 15 checks
node tests/e2e-mock.mjs             # 25 checks (mock DeepSeek web search)
node tests/features.mjs             # 33 checks
node tests/clean-dup.mjs            # 9 checks
```

Directory layout / build-EXE instructions live in the Chinese [README.md](README.md).

## FAQ

**Windows says "Windows protected your PC"?** The EXE is unsigned — More info → Run anyway.
**No API key?** Sample data, timeline and tracks still work; AI search + progress need a key.
**Does my data go anywhere?** No — everything is in local `data\`.
**Dates look wrong?** AI extraction can err — every row links to its source. Unknown dates stay empty.
**Why "No list found"?** No official list text found. The tool doesn't guess.

## License

[MIT](LICENSE) — use it, fork it, commercial use OK, keep the copyright notice.
