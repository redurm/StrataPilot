# Changelog

All notable changes to **StrataPilot** (earlier **Pi on Strata**, earlier still **pi_gui**) are
documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); the version in `package.json` is the one
that is shipped (`0.x` while the app has no packaging/installer yet).


The rule this file follows (and `test/release-hygiene.test.js` enforces): a PR adds its entry

under `Unreleased` and never touches `package.json`; cutting a release moves the `Unreleased` block

under a dated version heading, bumps `package.json` / `package-lock.json` to match, and leaves an

empty `Unreleased` behind. Parallel PRs all editing `Unreleased` conflict harmlessly (it is

append-only); parallel PRs all editing the version would fight over the same line.

## [Unreleased]

### Added

- **The Monitor now shows what fills the context window, not just how much of it is gone** - the
  ring used to be one green arc and a percentage, so a request that read 208K tokens of prompt looked
  the same as one that wrote them: `80%`, and nothing about the 208,246 of those tokens the engine
  already had cached. It is three arcs now, drawn end to end on one circle, with **Cached** / Reading /
  **Answer** / **Free** under it and the part being filled at this moment in bold. A request larger
  than the window scales the arcs down instead of overflowing the ring; the percentage keeps its
  ≥75% amber and ≥90% red, and moved from the arc to the number, because colouring all three arcs to
  say "nearly full" would erase the split the segments exist to show. When something is queued the
  ring says so instead of leaving the state badge to carry it alone.

- **Two cards the Strata web monitor has and this one did not: the conversation cache and the MCP
  servers** - the conversation cache answers from `/metrics` → `conversation_cache`: how many requests
  reused part of their prompt, the tokens that saved, and how many conversations are parked. The two
  bars (parked slots, RAM against the budget) appear only while the cache is on, which is the common
  case today: a follow-up to a long session re-reads 35 tokens out of 208,281 because the engine kept
  the state, and until now no screen said so. **MCP servers** lists what Strata can call, their state
  and the tools each offers, from `GET /mcp`, polled every 10 s and again straight away after the
  server pills move. Both hide themselves rather than showing an empty frame: an older Strata has no
  `conversation_cache` field, and `GET /mcp` is a 404 before the server grew it, so a missing answer
  is a card that is not drawn, not a card that says zero. `MCP_STATES` lives in `app.js` next to the
  other badge tables for the reason those two do - `monitor.js` loads first, so a top-level table
  there calling `i18nKey()` is a ReferenceError that kills the window before any scenario reports.
  `test/dom-refs.test.js` now scans `monitor.js` as well: the 26 lookups these cards added are exactly
  the kind that is `undefined` at runtime and invisible to every other test in this repo.

- **Fenced code blocks are coloured - `renderer/highlight.js`, a hand-written highlighter (393 lines, still zero runtime dependencies)** - the transcript used to print every code block in one flat colour, and an answer that mixes a diff, a JSON body and a shell session read like a wall of monospace. Eighteen rule sets cover what answers are actually written in (js/ts, json, bash, powershell, python, the C family, java, go, rust, sql, yaml, ini, css, html, diff, mermaid) plus an alias table, so ` ```javascript `, ` ```py3 ` and ` ```c++ ` all land on the same grammar. An unknown fence info string is **not** an error: the block is escaped and left uncoloured, which is the safe failure, and the copy button reads `code.textContent`, so colour can never corrupt what lands on the clipboard. Highlighting happens when the answer finishes, not per delta - streaming text is painted as it arrives and re-tokenising a block on every token would rebuild its DOM each time. Why hand-written instead of vendored: highlight.js v11 ships no browser bundle, so taking it would mean adding a bundler to a repo that has no build step, roughly 1 MB of vendored code, and 190 languages no answer uses (`docs/INSTALL.md` states the no-build-step rule). `test/highlight.test.js` (11 tests) pins the order of importance: the **first** assertion is that colouring cannot change a single character (strip the spans and the block must equal `escapeHtml(code)`, tried against `<script>`/`<img onerror>` payloads in every grammar), then that a comment wins over the quotes inside it, that an unterminated quote stops at the line end instead of painting the rest of the answer in string colour, that keywords and numbers do not fire inside an identifier, and that `diff` colours a line start but never a mid-line `+`.

- **A Markdown Viewer button hands over what this app cannot draw** - a Mermaid block, or any answer whose markdown the transcript refuses to render, now has a **viewer** action: main writes the source to a `.md` file under `%TEMP%\stratapilot-viewer` and opens it in an external program, so diagrams, math and long documents are someone else's problem instead of being flattened into text here. `lib/md-viewer.js` (165 lines) owns the rules and is unit-tested without Electron: the message title becomes a file name that cannot leave the handoff folder (separators, leading and trailing dots, a name that is only dots), two handoffs of the same title get two files instead of the viewer showing a stale answer, an over-long answer is cut at a 512 KiB cap without splitting a multi-byte character, handoff files older than a week are pruned on the next handoff, and the fence wrapped around a copied block is sized longer than anything inside it (`fenceFor()`) because a Mermaid sample quoted inside a fence would otherwise close itself. Which program opens it: the new `markdownViewerPath` setting (a file picker in the Settings dialog), then `STRATAPILOT_MD_VIEWER`, then the operating system's own `.md` handler - and a configured path that no longer exists is **reported**, never quietly replaced, because silently falling back to Notepad is how "the diagram opened a wall of text" turns into a bug report nobody can reproduce. `test/md-viewer.test.js` (14 tests) covers those rules and the channel wiring across `main.js` / `preload.js` / `renderer/app.js`; `STRATAPILOT_SMOKE_MDVIEW=1` drives the same channel inside the real app with a viewer that cannot exist, so no desktop window is opened during a CI run: `missing=true bytes=73 named=true distinct=true empty_refused=true restored=true real_viewer=not_configured`. The launch branch itself needs a program that exists, so the scenario takes an optional `STRATAPILOT_SMOKE_MDVIEW_EXE=<executable>` that CI never sets - with `node.exe` named there, main reports `opened …\stratapilot-viewer\smoke real handler.md with C:\Program Files\nodejs\node.exe (markdownViewerPath)` and the line ends `real_viewer=true`. The whole safe set reports `tally ran=17/17 crashed=0 fail_lines=0` with `check-smoke-log --safe` PASS.

- **A clicked column in the Usage dialog now shows what that period is made of - `renderUsageComposition()` / `usageBarParts()` in `renderer/storage.js`** - the breakdown used to be one long sentence, and a sentence gives every part the same weight: on a day that read 54.4M cache against 1.8M real prompt tokens, nothing in `in 1.79M · out 564.9k · cache read 54.41M · cache write 0 · total 56.76M · 509 model calls · …` said out loud that 96% of that day was re-read context. Under the chart there is now a horizontal stacked bar of the clicked period, in the same four colours and the same order as the column above it (the two are visibly one thing), with the exact figures and their shares written beside it - `cache read 54.41M · 95.9%`, and `cache write 0` stated rather than drawn as a gap - while the calls, sessions and models stay in the sentence underneath, which is where they belong. A non-zero part is floored to 1.5% of the bar, because a 1% part is a hairline nobody can see, and the biggest part pays for that width so the parts still add to exactly 100: an overflowing bar clips the thin part on the right, which is the one the floor exists to rescue. The printed shares stay the true shares, floored or not, and an empty period is a flat bar rather than a division by zero (`usageBarParts()`, `usageShareText()`, 5 more tests in `test/usage-cost.test.js`, now 17). The bar follows the **stack cache read / write** checkbox (two parts, shares rescaled to in / out) and **cost (USD)** mode (the bar turns into money), and the clicked column is now remembered across redraws: typing a rate, switching the granularity or a live ledger refresh no longer throws away what is being looked at, and the hint comes back when the chosen period leaves the range. The bar is `aria-hidden` while its figures stay text, because a screen reader gains nothing from a colour and an exact number cannot be read off a width. `STRATAPILOT_SMOKE_USAGE=1` counts what it drew instead of trusting a screenshot: `composition_parts=4 composition_segments=3 bar_widths="…" parts_no_cache=2 segments_no_cache=2 selection_kept=true`.

### Changed

- **The transcript's markdown renderer is rewritten: `renderer/markdown.js` 255 lines to 612, and what it refuses is now a written-down decision instead of an accident** - nested ordered and unordered lists used to flatten into one `<ul>`, a task list `- [x] done` printed its brackets, a blockquote lost its continuation lines, `1.` nested under `1.` broke, `===` under a heading did nothing, four-space indented code became a paragraph, and reference links (`[foo][1]` with `[1]: url`) printed as literal text. It handles those now, along with `~~~` fences, a fence of any length, an unclosed fence (it runs to the end of the answer, which is where an answer ends), CJK emphasis (`**粗體**中文`, where the closing marker is followed by a non-space that is not punctuation), inline code protected from emphasis, autolinks, GitHub alerts (`> [!WARNING]` and friends, which get a class rather than an emoji), and a single newline inside a paragraph as a line break - pi tells models CJK prose needs no blank lines between paragraphs, and a renderer that joins those lines produces one unreadable wall. The syntax cases are taken from the sibling project **MarkdownViewer** (`web/check.mjs`, 27 cases): that app renders the full CommonMark set with markdown-it, Mermaid and KaTeX, and bringing it in here would have meant a bundler, 255 MB of `node_modules` and a relaxed CSP, so what crossed over is its *checklist*, not its runtime (`test/markdown.test.js`, 50 tests). What is still not rendered is pinned with a reason beside it: raw HTML (everything is escaped first, so model output cannot become markup), images (a labelled chip instead of `<img>`, because under `img-src 'self' data: blob:` a remote image would be a tracker the user never asked for), Mermaid and math (the Markdown Viewer handoff in **Added** above), footnotes, `==mark==`, `::: containers`. An unsafe link target (`javascript:`, `file:`, `data:`, a path that traverses) is never made clickable and shows as a dead-link marker rather than disappearing.

- **A thinking block is folded while it streams, not only after it finishes** - the live `<details>` used to be created with `open = true` and the finished block, which `finishStreaming()` rebuilds through `buildMessageNode()`, came out closed: reasoning scrolled past during the run and vanished into a `thinking` line once it was over. It now starts closed, shows `thinking…` as its summary, and the `toggle` listener that already existed for that case redraws the whole buffer from `_raw` when you open it mid-stream. Cheaper on the way: with the block closed `appendPreText()` keeps taking only the string append and skips every DOM write.

- **The chrome now lives in `renderer/chrome.js`** - the tab strip, the env bar, the stats and the bars, the cwd chip, the attachments and the open-sessions list: 424 lines out of `app.js`, now **4 129** against 7 445 when the split started. The two slash/path menus went to `composer.js`, where the composer they serve lives. This step is also the second time the same trap fired: the pinned-bar table (`REQUEST_SOURCE_LABEL`) is built with `i18nKey()` while `app.js` loads, the move took it along, and the app logged `ReferenceError: i18nKey is not defined` - caught by the smoke log checker before anything was committed. The move is now delimited by the brace that closes each function, and the load-time guard covers every moved script (#12, step 8).

- **The Monitor panel now lives in `renderer/monitor.js`** - 275 lines out of `app.js` (now 4 631). The metric-card tables stay in `app.js` deliberately: they are built with `i18nKey()` while that file loads, and a moved script that calls into `app.js` at load time is a dead window. The guard asserts both directions - the functions moved, the tables did not. `smoke-servers` and the #30 monitor-language assertion in `smoke-i18n` drive the moved code on Windows and Linux (`pills=4`, `monitor_translated=true`), and the run still reports `tally ran=16/16 crashed=0 fail_lines=0` with `check-smoke-log --safe` PASS (#12, step 7).

- **The transcript renders itself in `renderer/transcript.js`** - 392 more lines out of `app.js`, now **4 931** against 7 445 when the split started: the message node, the tool card, the bash card, the system note, and the append/renderAll that keep the view in step with the session log. The #45 rule that keeps notes translatable now scans every renderer script rather than `app.js` alone, otherwise a moved `pushNote` call site simply stops being checked.

- **The composer, the queue and the outbox now live in `renderer/composer.js`** - 604 lines out of `app.js`, which is now 5 298 lines against 7 445 when the split started. Seventeen functions that were scattered rather than one block, so the boundary is the vocabulary, not the line numbers. Two failed attempts are worth recording: a move that also carried the statements sitting under a function (tab drag state, the bash timer, a `setInterval`) produced a file that `node --check` rejected, and a move that split a comment block in half produced a dead window - both caught before anything was committed, by `node --check` and by the smoke log checker. The rule now enforced by `test/storage-split.test.js`: move whole functions, leave top-level statements where they are, and a comment block moves only if it is balanced.

- **The dialog machinery now lives in `renderer/modals.js`, together with the state it owns** - one modal at a time, the focus trap and the opener stack, plus `FOCUSABLE`, `dialogOpener` and `dialogStack`. Those three had drifted into `renderer/storage.js` during the storage move (they sat between the usage functions): nothing broke, because the names are global, which is precisely why it was worth undoing - a split that is invisible in behaviour is invisible in review, and the next reader meets it while debugging a focus bug. `app.js` is down to 5 902 lines from 7 445 when the split started (#12).

- **The Settings dialog now lives in `renderer/settings.js`** - 331 more lines out of `app.js` (6 053 after the move, from 7 445 when this split started). The load-order trap stopped being a lesson and became two tests: a moved script may not declare the same name twice, and it may not **call into app.js while it loads** (step 2 shipped a dead window that way with 294 unit tests green). `smoke-settings`, `smoke-theme` and `smoke-i18n` all drive the moved code on Windows and Linux, and the run still reports `tally ran=16/16 crashed=0 fail_lines=0` with `check-smoke-log --safe` PASS (#12, step 4).

- **The session tree now lives in `renderer/tree.js`** - another 229 lines out of `app.js` (6 612 -> 6 384), still without touching a function body. The load-order trap from the previous step is now a test instead of a lesson: `test/tree-split.test.js` refuses any load-time statement in the moved file, and the duplicate-name guard in `test/storage-split.test.js` scans every `renderer/*.js`, so a name declared in two scripts is caught wherever it happens. `scripts/i18n-extract.js` and the two source-reading tests now look at all three scripts, otherwise moved keys read as stale. Evidence: `smoke-tree` exercised the moved code (`modal=true rows=2 on_path=2`) and the run still reports `tally ran=16/16 crashed=0 fail_lines=0` with `check-smoke-log --safe` PASS (#12, step 3).

- **The storage and usage dialogs now live in `renderer/storage.js`** - 774 lines moved out of `app.js` without changing a single function body, because a body that has to change to compile means the boundary was wrong. What a scripted move can get wrong is invisible to `node --check`: three tables built with `i18nKey()` at load time (`USAGE_*`, `PRICE_LABELS`) cannot live in a script that loads before `app.js`, and the window died with `ReferenceError: i18nKey is not defined` before any scenario reported - the log checker caught it, not the unit tests. `test/storage-split.test.js` now refuses a top-level name declared in two renderer scripts (a duplicate `const` is a SyntaxError for the whole page and shows up as a blank window) and pins the load order. Evidence: `tally ran=16/16 crashed=0 fail_lines=0` and `check-smoke-log --safe` PASS, same as before the move (#12, step 2).

- **`renderer/app.js` starts splitting: every cached DOM lookup now lives in `renderer/dom-refs.js`** - the 165 top-level functions in `app.js` all reach into one `els` object, which is the reason the file could not be split at all: every candidate boundary first has to answer "what does this area do with the shared DOM lookups". That object, and the `$` helper it calls at load time, is now its own classic script loaded before `app.js`, so the next boundaries (storage and usage dialogs, the cron editor, the session tree, settings, the composer, the transcript) become moves instead of rewrites. The UI does not change: the scenario suite is the evidence, `tally ran=16/16 crashed=0 fail_lines=0` before and after. `test/dom-refs.test.js` pins the parts that would fail quietly - the page must load `dom-refs.js` **before** `app.js` (a lookup built too early is a null, i.e. a button whose handler never fires), `els` may be declared in exactly one place, every `els.<name>` the code reads must exist, `els[...]` dynamic access is refused because it would hide a lookup from that check, and `build.files` must keep covering `renderer/**` so an installed app cannot lose a script and open a blank window (#12, step 1).

### Fixed

- **A picture sent with a sentence disappeared from the transcript** - drag & drop or paste an image together with text, send it, and the answer came back under a `you` row with the prose and nothing else. The picture was never lost where it counts: the RPC payload carries `images`, and `~/.pi/agent/sessions/**.jsonl` holds the block (measured: a `['text','image']` user message with a 64,548-character PNG, so the model saw it and a reopen drew it). What was broken was the row on screen. `deliverPrompt()` sends a string and appends that same string, because a string is all it had; pi echoes the whole message back with image blocks, and `message_start` recognised the echo by its text (`pendingUserTexts.indexOf(text)`) and left the node alone. The node had been built from text only, so the `<img>` that `buildMessageNode()` already knew how to draw was never created. An image alone hit the same path - `collectMessage()` writes "Look at the attached image(s)." when there is no prose - and so did anything sent while another session owned the queue, because the outbox goes through `deliverPrompt()` too. The pending entry now carries the key it was appended under (`{text, itemKey}`), the lookup is a `findIndex`, and an echo with image blocks is handed to a new `replaceUserNode()` in `renderer/transcript.js`, which rebuilds the node from the echoed message, swaps it in, and keeps the stored item in step. A node that is not on screen (transcript windowing, or another tab showing) still gets its item updated, so the next render draws the picture. `test/user-image-node.test.js` (4 tests) runs the swap against a fake DOM and pins both call sites. `STRATAPILOT_SMOKE_IMAGE=1` is the live half: it appends the row through `appendUserMessage()`, feeds `handleRecord()` the echo pi sends, and reads the DOM - `before=0 imgs=1 src_ok=true stored=text+image plain_imgs=0 offscreen_stored=1 pending_left=0 OK`, where `before=0` is the bug (the row as first drawn holds no `<img>`). Putting the old splice back makes the same run print `imgs=0 src_ok=false stored=string … FAIL` and `fail_lines=1`; the append that records the key moved into its own function so the scenario drives the product's code instead of a copy of it.

- **A four-backtick fence leaked its own placeholder text into the transcript** - a fence opened with more backticks than three (and `~~~` entirely) was scanned with a pattern that matched the *shortest* run first, so an answer quoting a fenced block - markdown about markdown, which is a large share of what this app is asked - printed as `` `\u0000CODE0\u0000js `` in the visible text: the block pass had stashed the code span in a placeholder and no closing fence was ever found. `~~~js` blocks were not code at all, they printed as three lines of paragraph. Fences are now recognised by the exact run that opened them, and `test/markdown.test.js` pins the case that used to print placeholders plus the `~~~` case; a live check of both: old renderer `<p>\u0000CODE0\u0000js<br>let a=1;<br>````</p>`, new one `<pre class="code" …><code>```js\nlet a=1;</code></pre>`.

- **A Chinese answer's `*emphasis*` was not emphasis, and a footnote definition ate its own text** - two defects in `renderer/markdown.js`, both found by pushing a whole syntax-sample document through the renderer instead of trusting the case list. (1) `*斜體*` and `***粗斜體***` stayed literal asterisks whenever the opener sat after CJK punctuation (`、*斜體*、`, `（*注意*）`) or a CJK letter (`中文*斜體*中文`), while `**粗體**` in the same sentence worked: the `**` rule never asked for a boundary, the `*` and `_` rules only accepted ASCII whitespace and `(`. The boundary list now carries CJK punctuation and - for `*` only - CJK letters, and the pair "opener not followed by a space / closer not preceded by one" removes the false positive the old rule had: `2 * 3 * 4` used to render as `2 <em> 3 </em> 4`. `_` deliberately does **not** take CJK letters, which is what keeps `snake_case_name` and `foo_bar_baz` alive in an answer about code. (2) A `[^1]: …` line matched `LINK_DEF_RE`, so it was swallowed as a link-reference definition whose target goes nowhere and the note's text disappeared from the answer. A footnote is still not rendered - a transcript has no page bottom to park one at - but refusing a construct and losing it are different things: the line stays on screen. The test that has always claimed "footnotes stay visible text" never asserted it, so it passed over the bug; it does now. `test/markdown.test.js` is up to 56 tests (emphasis boundaries, arithmetic asterisks, snake_case, footnote definitions, and the syntax the sample document proved was undocumented), and the "not rendered, on purpose" list in `docs/COMPOSER.md` gained `++underline++`, `~sub~` / `^sup^`, `:emoji:` shortcodes, smart punctuation, definition lists, `*[HTML]: …` abbreviations and `{#custom-id}` heading ids.

- **Pasting text out of Word, Excel, PowerPoint or a PDF reader attached a picture and threw the text away - `renderer/paste.js`, a new file (#61)** - the composer's paste handler asked one question, "is `clipboardData.files` non-empty?", and read any yes as "the user meant to attach a file". Those sources put a **bitmap rendering of the selection** on the Windows clipboard *next to* the text (Excel does it for every cell copy, because Word's "Paste as picture" needs something to paste), and Chromium turns that bitmap into a `files` entry - so a sentence copied out of Excel arrived as a `pasted-1.png` chip, with no sentence. Measured on Windows with the Electron 40 this repo pins, filling the clipboard with raw Win32 `SetClipboardData` and pasting into a `<textarea>` through `webContents.paste()`: that shape is `types ["text/plain","Files"]`, `files [image.png 286 B path ""]`, `text "hello from word"`. What separates a clipboard *rendering* from a copied *file* is the path: `api.pathForFile()` answers `''` for a bitmap and a real path for a file (a file copy measured the same way arrives as `types ["Files"]`, `path C:\…\local-img.png`, and **no `text/plain` at all**, so prose can never steal a file paste). The decision now has four named reasons - `no-files`, `file-on-disk`, `text-with-clipboard-image`, `clipboard-image-only` - and lives in `renderer/paste.js` together with the `pastedFiles` / `pasteName` helpers that used to sit in `app.js` (which is why it can be unit-tested at all: `app.js` is not requireable). A pathless bitmap beside prose lets the browser paste the text, and takes focus into the composer first - an un-cancelled paste goes to whatever holds focus when the default action runs, verified by focusing a second textarea inside a paste handler and reading where the text landed - with a toast naming what was skipped, because "I copied a table and got a picture of it" is exactly what the user saw. A screenshot and a browser's **Copy image** still attach, because both were measured to carry no `text/plain` (`copyImageAt` was probed for no other reason than that). `test/paste.test.js` (16 tests) pins those four shapes, the `items` fallback in `pastedFiles`, the `pasted-N.ext` renaming rules and the wiring - index.html load order, and `app.js` no longer declaring the moved names, because a top-level `const` declared in two classic scripts is a load-time `SyntaxError` that `node --check` cannot see file by file. `STRATAPILOT_SMOKE_PASTE=1` grew the same cases: `bitmap_plus_text: prevented=false images=4->4`, `intents=no-files,clipboard-image-only,text-with-clipboard-image,file-on-disk`, `page_built_file: app_pathForFile_reason=…`. Switching the fix off in a live run makes it print `prevented=true images=4->5` and a `FAIL` line - the guard was shown to bite before it was committed: `check-smoke-log` exits 1 on the old behaviour, and PASS on the new with `tally ran=1/1 crashed=0 fail_lines=0`. `docs/TROUBLESHOOTING.md` held the sentence this bug disproves ("a paste is only hijacked when the clipboard actually carries a file/image, plain text always reaches the composer"); the table now states the four-case rule, and the toast has zh-TW / zh-CN entries.

## [0.2.2] - 2026-10-21

### Added

- **A tag now publishes a GitHub Release** - the installers built by the `Release build` workflow were only Actions artifacts: behind a GitHub login, buried in the run that built them, and deleted after 30 days, so `v0.2.0` and `v0.2.1` had no Release page at all. A `publish-release` job (tag pushes only) collects the three platforms' artifacts, takes the notes from that version's `CHANGELOG.md` section through `scripts/release-notes.js`, and runs `gh release create --verify-tag` with the job's own `GITHUB_TOKEN` - no new secret, and electron-builder's implicit publish stays off (#38). Re-running the same tag tops the assets up with `gh release upload --clobber` instead of failing. `test/release-notes.test.js` and two more `release-hygiene` assertions pin it: the version in `package.json` must always have a CHANGELOG section, and no version section may carry the Unreleased rule text (that is how the 0.2.1 section ended up with no entries of its own).

- **CI now runs the smoke scenarios that need no model** - 16 UI scenarios (settings, storage, usage, diagnostics, i18n, a11y, theme, servers, tree, tab tag, outbox, retry, paste, export, setup, auto-compaction) run on every push and PR on Windows and Linux against a real pi with no credentials, switched on by one flag: `STRATAPILOT_SMOKE_SAFE` (`lib/smoke-flags.js`, unit tested). The scenarios used to be launched all at once on staggered timers, which produced two kinds of false result: scenarios fighting over the one dialog the app allows (a Close click landing in the settings dialog instead of the storage one), and the startup window closing while a scenario was still working, so its summary line never printed and nothing failed. They now run one at a time in `SCENARIO_TABLE` order, print one tally line - `[smoke-scenarios] tally ran=16/16 crashed=0 fail_lines=0` - and quit the app once every one of them has reported. `node scripts/check-smoke-log.js smoke.log --safe` decides the verdict from the log: a scenario printing FAIL, throwing, finishing without printing its `[smoke-…]` line, or a missing tally fails the build, and adding a scenario to the safe set makes CI demand its line automatically. pi is installed from npm pinned to `TESTED_PI_VERSION` - the managed installer at pi.dev refuses Windows and tracks its own channel, so without the pin a scenario run would mean something different on every platform. That also exposed a small lie in the env bar: it printed `pi ?` with a warning beside a pi that was running fine, because the version was only ever read from the managed install's `current-version` file - it now comes from the package the CLI actually lives in, so an npm-installed pi (and every CI run) reports its real version. Two scenarios that had been quietly vacuous in every combined run are real now: `smoke-copy` printed "skipped" in every log ever captured (it acted on whatever tab the scenario before left behind, so its prompt parked in the outbox and there was nothing to copy) and `smoke-export` SKIPped in every combined run (the active tab was ephemeral while a session file sat on disk); both take the tab they need now and print `copy_ok=true resend_ok=true assistant_copy="COPY-OK"` and `ok=true … bytes=295862` (#47).

### Changed

- **The i18n smoke scenario stopped racing the scenario next door** - it opened the Settings dialog unconditionally while other scenarios were opening their own (storage, the cron editor, the setup wizard), and the app allows only one modal at a time. It then found no language dropdown (`options=` empty in its own log line), switched nothing, and printed the #30 failure text - a false alarm that read like the monitor-language regression had come back, twice. It now waits up to 20s for the modal slot, and says `SKIP` when the switch genuinely could not be exercised, so `monitor_translated=false` only appears when something really is broken. Verified against the full 26-scenario run: `options=auto,en,zh-TW,zh-CN`, `switched=true`, `monitor_translated=true`, zero `FAIL` lines (#43).



### Fixed

- **A session that is open in a tab can no longer end up on the cleanup delete list** - `openSessionPaths()` only knew the paths main had been told about: the `--session` flag at spawn, or a renderer report on switch/fork. A brand-new tab has no flag, and pi writes the session file during its own startup, so from that moment until the first settled run the file was a deletion candidate - deleting it leaves pi appending to a file that no longer exists. `PiRpcProcess` now owns the question: it reads `--session` itself, resolves the path through `get_state` right after spawn and again on settle (3 probes max, skipped entirely for `--no-session` tabs), and emits `session-path`; `bootstrap()` hands the path to main the moment it sees it, which costs no extra round trip and in practice wins the race, making main's own probe pure fallback. `cleanupPlan` also refuses `keepNewestPerGroup < 1` - `index >= 0` is always true, so 0 means every file in every folder is a candidate - while `olderThanDays: 0` ("everything on disk") stays legal because the skip set, not the age rule, is what protects open files. The storage smoke scenario now **fails** instead of merely recording when the open session is listed: before `open_in_list=true` with `everything=14 scanned=14`; after, `open_in_list=false` with `everything=14 scanned=15` (#46).

- **The transcript's system notes are translated** - thirty of them (`retrying…`, `compaction failed: …`, `pi process exited (code=…)`, the queued-messages warning, the `/stats` and `/commands` dumps, and the rest) were pushed as raw English, while three others were hardcoded Chinese, so an English user read Chinese and a Chinese user read English. `pushNote()` now translates its text argument the way `toast()` has since #32, and every call site passes a catalog key plus the values for its `{placeholders}` instead of an interpolated string - 36 new keys in each catalog, 543 entries, none missing and none stale. The i18n smoke scenario now pushes a note of its own and asserts the transcript really shows `這次執行已中止` after switching to zh-TW (`pushnote="這次執行已中止" pushnote_translated=true`), and it fails when the central translation is taken back out. `test/i18n.test.js` also refuses a template literal in a `pushNote` call, which is the shape that kept this invisible for so long (#45).

## [0.2.1] - 2026-10-20

Bug fixes on top of 0.2.0. The headline is that releases are now downloadable: the 0.2.0 tag built
nothing, because the Linux packaging config was invalid and electron-builder's implicit GitHub publish
failed without a token after every artifact had already been built.

### Changed
- **The export smoke scenario now actually exports** - it used to fire while the tab was still running (so `runExport()` refused, and the scenario logged `ok=false error="no export result recorded"`, which reads like a product failure but was the scenario not waiting) against a tab that smoke starts with `--no-session`, so the export path - timeout, path validation, reveal-in-file-manager, minutes-long big sessions - had zero coverage in every run. It now skips loudly when the tab is ephemeral, waits for idle plus a real session file, and prints `FAIL` when the exported HTML is missing or under 1 KB. `STRATAPILOT_SMOKE_PERSIST=1` runs a smoke session against a real session file so those paths can be exercised; the default stays ephemeral so smoke runs do not litter the sessions folder (#36).
- **The smoke scenarios left `renderer/app.js`** - the 25 `smoke*Scenario()` functions (~1 200 lines, 15% of the file) are now `renderer/smoke.js`, and `app.js` fetches that file only when the app was started with `STRATAPILOT_SMOKE=1`. A normal launch no longer parses test scaffolding, and the file that holds the real UI code went from 8 545 to 7 371 lines. `test/smoke-split.test.js` pins the arrangement: no scenario may be defined in `app.js`, `index.html` may not reference `smoke.js` (a `<script src>` would put the scaffolding back into every launch), `smoke.js` must stay a classic script because it reads `app.js` globals from the shared scope, and `app.js` may not mention `smoke` on more than 20 lines (#12).

### Fixed
- **`/stats` called every saved session ephemeral** - the last line read `d.sessionFile`, but pi's `get_session_stats` payload has no such field (its keys are `sessionId, userMessages, assistantMessages, toolCalls, toolResults, totalMessages, tokens, cost, contextUsage`), so the fallback always won and the app told users their session was not saved on disk when it was. It now prints `tab.sessionPath`, and `runExport()` asks `get_state` (which does carry `sessionFile`) before refusing, so a tab whose `bootstrap()` raced pi's session-file creation can still export (#36).
- **A release tag produced zero downloadable artifacts** - the `v0.2.0` release build failed on all three platforms. Two independent causes: (1) `package.json` had `"author": "Chris Chou"` with no email, and electron-builder needs a maintainer email for the `.deb` control file, so the Linux job died before building anything; (2) on a tag push, electron-builder v26 starts an **implicit GitHub Release publish**, and with no `GH_TOKEN` in the workflow it failed *after* every artifact had been built - the step exited 1, `upload-artifact` never ran, and the packaged-app smoke job was skipped. `author` is now `{ name, email }` (GitHub noreply, not a personal address), `build.publish` is `null` and all three build steps pass `--publish never` (the workflow uploads artifacts itself), and `test/release-hygiene.test.js` now pins all three so packaging config can no longer regress silently (#38).



## [0.2.0] - 2026-10-20

The first release with packaging, the Strata monitor, the token ledger, scheduled jobs and the
### Fixed


- **The Strata monitor kept the labels of the language it was first opened in** - the card titles, the state badges and the Decode/Prefill subs are baked in with `tr()` when `buildMonitorCards()` runs, and that function returns early once `monitor.built` is set. The invalidation lived inside `if (!els.monitorView.classList.contains('hidden'))`, so a language change taken from Settings - the normal path, with the panel closed - never invalidated anything, and reopening the monitor later showed the old language forever. The flag is now cleared unconditionally: an open panel rebuilds immediately, a closed one on the next `openMonitor()` (#30).
- **Toast messages stayed English for zh users** - about fifty `toast(...)` call sites pass a bare string, and `toast()` used to do `textContent = message`, so every one of them had to remember to wrap in `tr()`; forgetting was invisible, because the extractor only scanned `tr(` and `i18nKey(`. The translation now happens once inside `toast()` (`tr()` falls back to the key, so already-wrapped calls are unaffected), `toast` is part of the extractor's scanned functions so **every bare toast string is a catalog key** and a missing entry fails `test/i18n.test.js`, and 50 zh-TW / zh-CN entries were added - including the ones users actually hit: `this tab is already running`, `cannot export while this session is running or compacting`, `The interface answered again`, `failed to start pi`, `serial queue on: one session runs at a time...` (#32).
- **The i18n extractor treated template literals as catalog keys** - `toast(\`...${x}...\`)` carries interpolation and can never be looked up, yet it was collected as a key, producing entries no code would ever ask for. Template literals are consumed but no longer become keys (#32).

- **A deferred ledger write could land after the app had already finished flushing** - `refreshAsync()` schedules the rollup write on a timer and `cancelScheduledFlush()` was exported for the quit path but never called, so `before-quit` flushed, `onAllGone` flushed again, and an armed timer could write a third time if the quit was aborted or a window reopened during shutdown (#28).


- **Fifteen exports nothing imported are gone** - `MONTHS`, `DAYS`, `dayOfWeekValues` (`lib/cron.js`), `SECRET_KEY_RE`, `SECRET_VALUE_RES`, `scrubValue` (`lib/diagnostics.js`), `MAX_BYTES`, `KEEP` (`lib/log.js`), `LEDGER_VERSION`, `UNKNOWN_MODEL`, `scanFile` (`lib/usage-ledger.js`) and `wrappedKeys`, `staticHtmlKeys`, `unescapeJs` (`scripts/i18n-extract.js`). An export is a surface the next reader has to reason about, and the answer was "nobody". The four job-list caps that were exported but never exercised (`MAX_NAME_CHARS`, `MAX_CWD_CHARS`, `MAX_SCHEDULE_CHARS`, `MAX_TARGET_CHARS`) are now asserted by name in `test/cron.test.js` instead of by a hardcoded 200/120/600. A new `test/dead-exports.test.js` fails on any export no other file references, so the surface cannot quietly widen again (#28).
### Added

- **Packaging** - `electron-builder` configuration (`npm run dist`, `dist:win`, `dist:mac`, `dist:linux`), an
  app icon (a π over three Strata layers, used by the window and the taskbar), and a `Release build`
  workflow that packages on all three platforms and then starts the packaged Windows build in smoke mode
  before uploading it. Windows gets an NSIS per-user installer plus a portable zip; nothing is code-signed.
- **First-run check** - the first run opens a wizard (`/setup`, Help, First-run check): it reports the pi it
  resolved (with the install command to copy and a re-check button when pi is missing), checks the Strata
  address against `/health` with the latency, and lets you pick the folder new tabs start in. It records
  `firstRunSeen` so it stays out of the way afterwards, and never installs anything by itself.
- **Cross-platform CI (C7)** - a new `electron smoke` job installs the Electron binary and pi and starts a
  real window on Linux (under `xvfb-run`, must pass) and macOS (`continue-on-error`), asserting the window
  opened, the env bar reported, and no renderer error was logged. The `pi install smoke` job now runs on
  both POSIX runners, and the README has a **Linux and macOS** section stating what is proven and what is
  not.
- **Session tree and branching** - the stats row gets a **tree** chip (and `/tree` works) opening the entry
  tree from pi's `get_tree`: the branch you are on highlighted, entries pi stopped following dimmed, branch
  and leaf markers. **jump** scrolls the transcript to an entry, **fork here** moves the session back to an
  earlier user prompt (append-only, nothing is deleted), **clone branch** duplicates it into a new session
  file. Everything goes through pi's RPC, so the GUI still never writes a session file.
- **`@` path completion in the composer** - typing `@` opens the palette with the contents of the
  session's working folder (one level at a time, listed by the background process, never above that
  folder; `node_modules`/`.git`/`dist`/... are hidden unless typed on purpose). `Up`/`Down` then
  `Enter` or `Tab` inserts the path, and picking a folder keeps the menu open for the next level.
- **Several Strata servers in the Monitor** - a pill per address (`active tab`, every known server,
  `+ add server`, `x` to remove). Clicking one points the cards at that server, and each watched address
  carries its own `/health` dot (green with latency, red with the error), polled every 4 seconds. Extra
  addresses live in the new `strataUrls` setting.
- **Session storage dialog** - the sidebar footer now shows what the sessions folder costs
  (`Storage: 8.2 MB in 15 files`); clicking it lists every working-folder group by size and offers two
  cleanup rules (age, or keep the N newest per folder) with a mandatory preview and a second
  confirmation. A session that is open in a tab is filtered out by the main process, paths outside the
  sessions folder are refused, and a bulk delete invalidates the metadata cache in one pass.
- **Token usage ledger and chart** - the sidebar footer gained a second chip (`Usage: 41.3M tok`) and
  **Usage** (`/usage`) opens a stacked column chart of **in / out / cache read / cache write** per
  **day / week / month / year** over the last 7 / 30 / 90 / 365 days or everything, with the per-model
  breakdown under it. pi already writes usage per message, but only into the session file - so a storage
  cleanup deleted the history along with it. `lib/usage-ledger.js` keeps its own rollup in
  `%APPDATA%\StrataPilot\token_usage.json`: one entry per session file (keyed by the file *name*, which
  embeds the session uuid, so moving a session to another folder group keeps its history instead of
  double counting), day buckets, and the same `(mtime, size)` stamp cache as the session list so an
  unchanged file is never opened again. Because cache reads dwarf everything else (39.9M against 1.0M
  real prompt reads here), a checkbox takes cache out of the stack so in / out can be compared. The
  chart is inline SVG - no dependency, no CSP change.
  The ledger's rule is that **tokens are never written off**: day buckets are only ever added to, so a
  session file being rewritten (`SessionManager._rewriteFile()` reopens it with `"w"`) or truncated
  cannot subtract what was banked, and a watermark (`countedCount` + `lastRecordId`) makes the re-scan
  add only records it has not seen. Every usage-bearing entry is counted, not just replies: pi stamps
  usage on `message`, `usage`, **`compaction`** and **`branch_summary`**, and those summaries are real
  model calls (one compaction here cost 72,124 tokens by itself), so compacting and switching branches
  are charged for what they spend. Forks and clones are deduplicated by entry id, because pi copies the
  parent's entries verbatim - ids included - into the new file; a fork whose parent file is already gone
  is reported rather than quietly double counted. Deleted sessions stay in the chart until **Recount
  from files** (which asks first - it is the one action that can lower the totals); buckets older than
  3 years are pruned; a session over the 12 MB scan cap is reported rather than silently undercounted.
  33 unit tests on a temp sessions root - including "a rewritten session file cannot write off banked
  tokens", "a compaction entry's usage is counted" and "a fork's copied entries are not counted twice"
  - plus `STRATAPILOT_SMOKE_USAGE=1` (read-only for sessions, three screenshots). The **Diagnostics**
  report now carries the ledger summary (totals, how many calls were compaction / branch summaries, and
  the deleted-session / scan-cap / fork-dedup flags), so a "the numbers look wrong" ticket arrives with
  the data attached.
- **What it costs** (same dialog): Strata reports no prices - pi's `usage.cost` is `0` for every call
  here - so the Usage dialog carries a **rate table**: **USD per 1,000,000 tokens**, one row per model
  plus a **default rate** row, saved into `usagePrices` in the settings file as soon as a box loses
  focus. Picking **cost (USD)** turns the columns into money, split into the same four stacked parts and
  rescaled; the totals line spells the sum out (`$6.91 = $1.17 in + $0.99 out + $4.75 cache read + $0
  cache write`), each model row shows its own money, and the sidebar chip gains the total. The ledger
  keeps storing only token counts, so changing a rate re-prices every past day instantly and never
  rewrites what was banked. `test/usage-cost.test.js` (11 tests) covers rate lookup (bare model id vs
  provider-qualified, both directions), per-model pricing, the four priced fields adding up to the priced
  total, and `$0` instead of `NaN` when no rates are set. A model row is a **patch** over the default row
  - filling in only `in` does not make that model's output and cache free - and an all-empty model row is
  not stored at all (`pruneRateRows()`), so it keeps falling back to the default instead of quietly making
  that model free; each box's placeholder shows the value that currently applies. The **Diagnostics**
  report carries the rates as well (`ledger rates` with the default row, `rate rows` with every model row
  that has one), or says plainly that no rates were entered.
- Fixed on the way: `.modal input { width: 100% }` stretched every checkbox in a dialog across its row -
  the Usage dialog's cache toggle showed up as a stray white square with its label 300px away. `.field-row
  input[type="checkbox"]` now gets `width: auto`, the way `.set-check` already did.
- **Fixed: the Usage total needed an app restart to move.** The ledger was only re-scanned at startup and
  when a pi process exited, so a session that was still running never showed up in the footer chip. Now a
  settled run, a compaction, the window regaining focus, a storage cleanup and a process exit all refresh
  it: the renderer pulls a fresh summary 1.5 s after the settle (the chip follows, and an open dialog is
  redrawn only when the numbers actually moved, so hovering a column is not yanked away), and the main
  process re-scans 2.5 s later so the ledger file on disk is current for the diagnostics report too. It
  logs `[usage-live] ledger total X → Y` when that happens. Proven end to end against a throwaway
  sessions root with records being appended while the app ran:
  `[usage-live] ledger total 100378346 → 100448046` and `chip_before="Usage: 100.36M tok" chip_after="Usage: 100.38M tok"`.
  A unit test covers the ledger half: a session file that is still being written is picked up by the next
  refresh with every record counted exactly once, and an idle refresh re-reads nothing.
- **Accessibility pass** - dialogs are now real dialogs (`role="dialog"`, labelled by their heading,
  focus moved in, `Tab` wrapped, `Esc` closing through the Cancel button, focus returned to the
  opener), icon-only buttons get an accessible name from their `title`, queue rows are focusable and
  describe their state in words (`queued, 2 pending, queue position 1 of 3`), the tab strip / lists /
  transcript / toasts carry roles and live regions, keyboard focus is visible (`:focus-visible`) and
  the animations stop under `prefers-reduced-motion`. Checked by
  `PI_ON_STRATA_SMOKE_A11Y=1`.
- **Light theme** - Settings, Theme: `Dark` (default), `Light`, or follow the system theme. Every
  colour in `styles.css` now goes through a variable, so the light theme is one variable block
  (`[data-theme="light"]`) rather than a second stylesheet, and `renderer/theme-boot.js` mirrors the
  last theme in `localStorage` so a light start does not flash dark. `PI_ON_STRATA_SMOKE_THEME=1`
  checks the computed colours and writes a screenshot of each theme.
- **Smoke-only screenshot hook** (`app:smoke-shot`, registered only when `PI_ON_STRATA_SMOKE` is set)
  so a scenario can prove what the interface actually looks like.
- **Tab strip shows the model** each tab is on (plus the thinking level when it is not the default),
  next to the queue position and outbox count.
- **Restart button** for a tab whose pi process died - the draft in the editor survives, instead of
  the old "press Send to restart" hint.
- **Keyboard queue reordering** - `Alt+Up` / `Alt+Down` moves the active session in the serial queue,
  and a focused queue row answers to plain `Up` / `Down` (rows are focusable now).
- **Scheduled prompts (cron)** - `/jobs` or Settings, Manage scheduled jobs: 5-field cron jobs
  (`minute hour day month weekday`, local time) stored in the settings file and armed by the
  background process. A due job never sends anything itself: it emits `cron:fire` and the renderer
  queues the prompt into the target session's outbox, so the serial queue stays the only sender.
  Targets `new-tab` (ephemeral by default), `session:<path>` or `tab:<id>`; there is a **run now**
  button, runs missed while the machine slept are reported instead of replayed, and `powerMonitor
  resume` re-arms the schedule. Parser in `lib/cron.js`, no new dependency, 18 unit tests.

- **Diagnostics report** — topbar **Diagnostics** button, `/diagnostics`, and menu
  Help ▸ Copy Diagnostics: one pasteable block with versions and paths, the pi install, Strata
  `/health` and `/v1/models`, both model configurations, every open tab's queue state and the log
  tail, with keys redacted. The same text is saved under
  `%APPDATA%\Pi on Strata\diagnostics\`. (`lib/diagnostics.js`)
- **Settings dialog** — topbar **Settings**, `Ctrl+,`, `/settings`: working folder, serial queue,
  `restoreTabs`, fixed Strata address, Strata config path for the report, Monitor open/width and
  sidebar, plus one-click access to the settings file, the log file and the sessions folder. Nothing
  needs a hand edit of the JSON file any more.
- **Retry controls** — `auto-retry` checkbox per session (`set_auto_retry`), a **stop retry** button
  that only appears while a retry is sitting in its delay (`abort_retry`), and
  `/retry [on|off|stop]`. The `auto_retry_start` / `auto_retry_end` notes now also drive the composer.
- **Crash recovery** — a renderer crash, a >30 s hang or a failed page load now opens a dialog
  offering **Reload interface** instead of leaving a white window; tab ids are persisted, so a reload
  re-attaches to the pi processes that are still running instead of starting a second pi per session.
  A toast reports when the interface starts answering again by itself.
- **pi version guard** — the env bar shows the pi version first and turns amber (different minor) or
  red (different major, or pi not resolved) when it is not the version this GUI was tested against
  (`TESTED_PI_VERSION` in `lib/pi-launch.js`).
- **File logging** — everything the main process prints is mirrored to
  `%APPDATA%\Pi on Strata\logs\pi_on_strata.log` (rotates at ~2 MB, keeps two generations): startup
  banner, pi spawn/exit/stderr, `uncaughtException` / `unhandledRejection`, `child-process-gone`,
  `render-process-gone`, `unresponsive`, `did-fail-load`, `preload-error`, and renderer
  `error` / `unhandledrejection` forwarded from `renderer/error-report.js`. Menu
  Help ▸ Open Log Folder.
- **Paste an image with `Ctrl+V`** — a screenshot on the clipboard is attached exactly like a drag &
  drop (thumbnail chip, sent as RPC `images`); plain-text paste is untouched.
- **Per-message actions** — hovering a message reveals `copy` (raw markdown source of that message,
  never the rendered HTML) and, on user messages, `resend` (back through the normal Send path, so
  busy mode and the serial queue behave as for a typed message).
- **`/export [path]`** — save the session as HTML through pi's `export_html`; no argument opens the
  native Save dialog, an argument must be an absolute `*.html`.
- **Unit tests** — `npm test` runs `node --test` over the three hand-written parsers
  (`renderer/markdown.js`, `lib/sessions.js`, `lib/pi-process.js`), the log writer, the diagnostics
  report and the pi version guard, with no Electron, pi or Strata needed.

- **Session list cache** - `listSessions()` no longer re-parses every session file on every
  sidebar refresh: metadata is cached per file and only re-read when the file's `mtimeMs`/`size`
  changed (an 86 MB session used to be re-scanned after almost every message).

- **Windowed transcript** - opening a big session renders only the last 120 messages instead of
  building every node at once; `show 150 earlier` at the top pulls in older pages without moving the
  part you are looking at, and jumping to an older message renders the page that holds it.

- **The outbox survives a restart** - messages that were still queued when the app closed are
  stored in the settings file and come back as a **pending** badge (plus a transcript note). They are
  never sent on their own: the modal offers `queue it` / `queue all` / `drop`. Images are only stored
  while the whole outbox stays under ~400 KB, otherwise they are dropped and the note says so.

- **Interface language - English, 繁體中文, 简体中文** - **Settings ▸ Interface ▸ Language** (`/settings`)
  switches the whole interface while the app runs, no restart. `Auto (follow the system language)` is the
  default; `zh-Hant` / `zh-HK` / `zh-MO` resolve to `zh-TW`, `zh-Hans` / `zh-CN` / `zh-SG` to `zh-CN`, and
  an explicit choice always beats the OS. The English source string is the key (`tr('New session')`), so a
  missing entry falls back to English rather than printing a blank or a `[[key]]`; the catalogs are flat
  JSON maps (`locales/zh-TW.json`, `locales/zh-CN.json`, 444 entries each). Static chrome is translated by
  one DOM walk (`I18N.applyDom()` - text nodes plus `title` / `placeholder` / `aria-label`, skipping the
  regions `app.js` renders), dynamic chrome by wrapping the strings in `tr()` and re-running the renderers,
  and the native menu is rebuilt in the main process from the same catalog (`renderer/i18n.js` is required
  by `main.js`, so there is no second implementation). Electron 40 has no `app.setLocale`, so the handful of
  Electron role items (**Quit**, **Zoom In**, **Zoom Out**, **Reset Zoom**) carry explicit translated labels
  and `--lang` is set before ready for Chromium's own locale. `html[lang]` picks the Traditional or
  Simplified font fallback so a Simplified reader does not get Traditional glyph forms. Deliberately left
  English: pi's answers, the log file, the diagnostics report, session titles and message text, model and
  thinking values, device names and units. Helpers: `npm run i18n` (coverage), `npm run i18n:missing`
  (what the catalogs still need), `npm run i18n:unwrapped` (English strings not wrapped yet). Proven by
  `test/i18n.test.js` (every key the code asks for exists, no translation changes a `{placeholder}`, no
  entry is "translated" to itself unless it is on the leave-English list, `locales/**` is packaged) and by
  `STRATAPILOT_SMOKE_I18N=1`, which drives the Settings dialog itself and checks the visible text changes
  in both Chinese catalogs and comes back (`switched=true cjk=true monitor_translated=true restored=true`).

- **The Monitor's server switcher rendered as three tall capsules** - `.monitor-view` is a CSS grid with a hand-written `grid-template-rows: auto 1fr`, which was correct while the panel had two in-flow children. D6 inserted the server switcher between the header and the scroll area, so the switcher landed on the `1fr` track, absorbed every leftover pixel of height, and its buttons - flex items, `align-items: stretch` by default - were pulled into stadium shapes with the label floating in the middle. The template now has one track per child and the switcher pins `align-items: center`. A new `test/monitor-layout.test.js` asserts the track count against the number of in-flow children in `index.html`, because inserting an element into that grid used to be silently wrong (#25).

- **A pi upgrade kept spawning the old CLI until the app was restarted** - `resolvePiInvocation()` cached its answer in a module-level `cached` that nothing ever invalidated, while pi rewrites `current-version` on an automatic upgrade. There is now a 5 minute TTL plus an explicit `invalidatePiInvocationCache()` (#13).
- **An old Node on PATH was accepted, and the failure surfaced as an unexplained pi crash** - `findSystemNode()` only checked `status === 0`, so a Node 18 became the runtime for a CLI whose package declares `engines.node >= 22.19`. The probed version is compared against a `MIN_NODE_VERSION` that `test/pi-launch.test.js` pins to `package.json`, and the answer (`nodeVersion` / `nodeTooOld`) travels with the invocation into the env bar and the diagnostics report. The probe timeout also dropped from 5 s to 1.5 s: the probe runs inside `app.whenReady()`, so it was holding the main process before a window existed (#13).
- **`deleteSession()` / `renameSession()` could follow a link out of the sessions folder** - `assertInsideRoot()` used `path.resolve()`, which is purely lexical: a path that reached the root through a symlink or a Windows junction passed the containment check while naming a real file somewhere else. The deepest existing ancestor is realpath'd now and the real path is checked against the real root; callers still receive the lexical path they passed in, so cache keys and log lines do not move (#13).
- **The diagnostics report went blind on a half-written config file** - `readConfig()` wrapped `statSync` + `readFileSync` + `JSON.parse` in one `try`, so a `models.json` caught mid-save produced `error: Unexpected end of JSON input` and the report said nothing about the one file the user was asking about. The content is included now, run through `redactText()` - which had no production call site at all - with the parse failure named alongside it. An empty file still reports `ok: false` (#13).
- **Every "Copy diagnostics" click left another report on disk forever** - `userData/diagnostics` grew without bound; the newest 20 are kept now (#13).
- **The log file was `statSync`'d once per line** - the app logs every RPC record, so a busy run issued thousands of stats for a file whose size the process already tracks. The in-memory counter carries the common case now, with a re-measure every 5 s and an unconditional one at startup, so an external truncation is still noticed and a restart still rotates an oversized file (#13).
- **`applyDom()` leaked every translated node** - the original text was stored in a strong `Map` hung off the element as `rootEl.__i18nOrigText`, so a node could not be collected while its store lived, and replacing a subtree left the store behind. It is a module-level `WeakMap` now (#13).
- **The docs anchor check could pass while a link pointed at the wrong heading** - `slug()` ignored GitHub's rule that repeated headings get `-1`, `-2`, so a link to the second "## Testing" resolved against the first. The page list and the page contents are also read inside the tests now instead of at module load, where a read failure looked like a broken test file rather than a missing doc (#13).

- **Sending a prompt broke the whole interface** (`TypeError: Cannot read properties of undefined
  (reading 'length')`) - the queue row's screen-reader text declared its status word in a local named
  `state`, which hid the module-level `state` object, so `state.order.length` read a property of a
  string. It threw on every row in the **Working** group, i.e. on the first prompt you send: the tab
  strip and the queue were left empty, the message was lost before it reached pi, and the stuck
  `running` flag made every later render throw as well. The status word is now `status`, and the row is
  told how many tabs are working so the label reads `queue position 1 of 3` (the working group, not the
  tab list). Covered by `test/queue-label.test.js` and by a working row in
  `PI_ON_STRATA_SMOKE_A11Y=1` (`working_row_label=...`); the two `get_state` results that were also
  called `state` were renamed for the same reason.
- **A tab that switched sessions is protected from the storage cleanup** - `switch_session` is an RPC the
  background process never sees, so the tab now reports its new session file (`pi:session-path`) and a
  cleanup can no longer delete the file a live process is writing to. The same reporting happens after
  a fork or clone, which may hand the process a different file.
- **The session tree was unreadable on a long session** - pi's tree is a chain (every entry's parent is the
  entry before it), and the view indented one level per entry. A 76-entry session was 76 levels deep:
  `8 + 76 * 14 = 1072px` of padding inside a 900px modal, so the row's content box collapsed, the text and
  the time column spilled over the edge, the time drifted further right the deeper the row was, and the list
  grew a horizontal scrollbar. The indent now grows one level per **branch point** instead of one per entry
  (a single child keeps its parent's level), capped at 12, so a session with no branch points renders as the
  flat list it is and the time column lines up again. The **branch you are on** marker moved from a
  `border-left` - which sits outside the indent, so it drew one unbroken stripe down the whole list, detached
  from the rows it marked - to a tick drawn at the row's own indent, stepping with the tree and breaking where
  the branch does. The list no longer scrolls sideways, and entry text is clipped by css alone with the full
  text on hover (the old js slice plus css ellipsis meant the js `…` was itself hidden). Covered by
  `test/tree-depth.test.js`.

- **Session titles came out garbled for CJK sessions** - `forEachLine()` in `lib/sessions.js` read session
  files in 256 KB chunks and decoded each chunk on its own (`buf.toString('utf8')`), so a multi-byte
  character that straddled a chunk boundary decoded as `U+FFFD` and the tail bytes of it were gone. With
  CJK text (3 bytes per character) a 12 MB session has ~48 boundaries, so the sidebar title, the first/last
  user and assistant previews and the search index all carried replacement characters - and
  `lib/usage-ledger.js` scans through the same helper, so the ledger was reading the same damaged text.
  The decoder is now kept across reads (`decoder.decode(chunk, { stream: true })` plus a final flush), the
  same rule `splitRecords()` in `lib/pi-process.js` already follows for stdout. Note: the review also
  claimed such a line fails `JSON.parse` and that the usage records on it were therefore never banked -
  that did not reproduce: the broken sequence decodes to `U+FFFD` *inside a JSON string*, which is still
  valid JSON, and the tokens were banked. The new `test/usage-ledger.test.js` case pins both halves
  anyway (tokens banked, text undamaged) because the two scanners share this one helper.

- **A tab whose pi never started looked alive, and the UI said `unknown error` when pi died** - two
  separate holes in `lib/pi-process.js`, both about what happens when the child is gone.
  - A spawn failure (`ENOENT`, `EACCES`) fires `'error'` and **not** `'exit'`, and the old handler only
    logged. `exited` stayed false, so `alive` kept answering `true` for a process that never started:
    `spawnTab()` returned `{ ok: true }`, the renderer believed the tab was live, and every `pi:cmd`
    then waited the **full 120 s default timeout** - the interface looked frozen rather than broken. The
    zombie also stayed in the `processes` map, so `pi:alive` reported it and a storage cleanup refused
    to delete a session file nothing was writing to, and the **Restart** button never appeared because
    it only shows while the tab's process is known to be dead. The handler now marks the process
    exited, settles every in-flight command, and emits `exit` (once - `emitExit()`), so `main.js`
    removes the tab and the renderer can offer Restart.
  - Pending commands were stored with `reject` aliased to `resolve`, so the exit path "rejected" by
    resolving with an **`Error` instance** - a value with `message` and no `success`, no `error`, no
    `command`. `main.js` forwards it verbatim, and all 34 `res.error || '...'` call sites in the
    renderer therefore printed `unknown error` for the single most common real failure, the pi process
    dying mid-session, while the log line right above said exactly why. There is now one
    `settlePending()` producing the same envelope every other failure in the file uses
    (`{ success:false, error, exited:true }`), and the `reject` alias is gone.
  The exit note in the transcript distinguishes the two cases (`pi process failed to start: …` vs
  `pi process exited (code=… signal=…)`), the `[pi exit tab=…]` log line carries the spawn error, and
  `stdout`/`stderr` got `'error'` listeners - they had none, so a stream error was an uncaught
  exception. Covered by four cases in `test/pi-process.test.js`, including one that asserts a command
  on a dead process answers in well under the timeout instead of waiting it out.
- **The diagnostics report could paste a credential into a public issue** - `lib/diagnostics.js` is the
  module whose whole job is "this text is about to be pasted into a public GitHub issue", and two of its
  rules did not hold. `isSecretKey()` tested the metadata exception **first**, and that list ended in
  `(…|name|…|header|headers)$`, so a secret key that merely *ended* in one of those words was treated as
  metadata: `authorization_header`, `api_key_name` and `password_name` all went through verbatim (the
  first of those reaches the report through `jsonBlock(data.strata.engineConfig)` and
  `jsonBlock(data.pi.modelsJson)`). The order is now secret-first, and `name`/`names`/`header`/`headers`
  are out of the exception list - `token_type: "Bearer"` stays, `authorization_header: "Bearer sk-…"`
  does not, which is the module's own "a false positive costs nothing, a leaked key costs a credential
  rotation" rule applied to itself. Second: `scrubInline()` only knew the `Bearer …` and `key = value`
  shapes, so a bare token in free text (`model loaded with key sk-…`, `jwt eyJ…`) was untouched. There is
  now a shared `scrubValue()` over the credential shapes (`sk-…`, `gh[pousr]_…`, `xox[baprs]-…`,
  `AIza…`, `AKIA…`, JWTs), used by `scrubInline()`, by the `redactText()` line fallback, and by `redact()`
  for every string leaf - so a credential under a harmless-looking key (`{"note":"sk-…"}`) is scrubbed
  too. Six cases in `test/diagnostics.test.js`, including one that runs a payload carrying an `sk-…`, a
  JWT, a `ghp_…` and an `authorization_header` through `format()` and asserts none of them appear in the
  text.
- **The API key went to any address the renderer named, and the renderer could read any file on disk** -
  `strata:metrics`, `strata:health` and the diagnostics `/health` + `/v1/models` fetches all took a base
  URL from the renderer and attached `Authorization: Bearer $STRATAPILOT_KEY` to it. The only check was
  the protocol, and `http:` passed, so one injection point could point the app at a host of an
  attacker's choosing, read the key off the wire in clear text, and persist that host in `strataUrls` so
  the key kept going there on every later poll. `fs:read-text` read **any** absolute path with a
  caller-supplied byte cap (`~/.pi/agent/settings.json` and `models.json` were one call away),
  `fs:stat-paths` had no bounds, `app:settings-set` was `{ ...loadSettings(), ...patch }` with no key
  whitelist (so a compromised renderer could rewrite `jobs` and bypass `sanitizeJobs()` entirely), and
  the window had no `sandbox: true`. Now:
  - `lib/net-policy.js` decides the key: it travels only to a local / LAN address (loopback, RFC1918,
    `.local`/`.lan`/`.home`/`.internal`) or to a server the user configured (`strataUrl` /
    `strataUrls`, matched by **origin**, not by prefix). Everything else is fetched without the key and
    the log says `[strata] key withheld for <host>: <reason>`; the Monitor line shows
    `key withheld (add this server in Settings)` rather than letting it read as a mystery. `http:` to a
    non-local host is refused outright.
  - `lib/fs-guard.js` confines `fs:read-text` to the sessions folder, userData and folders the user
    picked in a dialog (main records those as they are chosen) - and the preload binding is gone
    altogether, because nothing in the renderer ever called it: the channel was pure attack surface.
    `fs:stat-paths` stays open (drag & drop stats files from anywhere the user drops them from, and it
    returns metadata only) but denies `~/.pi/agent`, the settings file and the ledger file, and caps one
    call at 50 paths.
  - `app:settings-set` accepts only the 14 keys the Settings dialog and the app actually write; anything
    else is refused and logged, and `jobs` is reachable only through `cron:save` + `sanitizeJobs()`.
  - `sandbox: true` on the window. Verified rather than assumed: a sandboxed preload still has
    `contextBridge`, `ipcRenderer` and `webUtils.getPathForFile` (so drag & drop keeps working) while
    `require('node:fs')` is blocked, and the app boots in smoke mode with no renderer error.
  `test/net-policy.test.js` pins the whole decision table (8 cases: which hosts count as local, the
  protocol rule, origin-vs-prefix allowlisting, the read roots, the denied stat targets).

- **A child that never wrote a newline could grow the stdout buffer without bound** -
  `PiRpcProcess.onData()` appended every stdout chunk to `lineBuf` and only trimmed it at LF, with no
  cap on the remainder. `stderrTail` is capped (20 KB) and the renderer's `pi:stderr` payload is capped
  (4 KB), so stdout was the one unbounded channel in the process pair: a crashed pi, an extension
  printing binary, or a tool dumping one huge line grew it for as long the child lived (40 MB in 40
  chunks in the repro). It is capped at 8 MB now; on overflow the buffered bytes are dropped, counted
  (`droppedBytes` / `droppedRecords`), said out loud in a `log` record that says a record was discarded
  rather than saved, and the counters ride on the exit event so the `[pi exit tab=…]` line - and
  therefore the diagnostics report's log tail - mentions them. Framing recovers: the buffer restarts
  empty, so the next complete record is still parsed. Three cases in `test/pi-process.test.js`.

- **A scheduled job that never ran was reported as having run** - `cronTick()` fired the job and marked
  it run in the same tick: `send('cron:fire', …)` then `job.lastRun = …`, `job.nextRun = …`, saved.
  But `send()` drops the event silently when the window is gone or reloading - and the renderer is
  exactly the part C9 reloads after `render-process-gone` / `unresponsive` / `did-fail-load`. The
  prompt was lost, the log said `firing "…"`, `lastRun` was set and the next run was armed for
  tomorrow, and the user got no notice because `cronRecompute()` only reports runs whose *stored*
  `nextRun` was slept through. A fire now waits for the renderer to ack it with the same key
  (`cron.fireKey` → `cron:fire { key }` → `cron:ack`), and only then does `cron.commitFire()` move
  `lastRun` and re-arm `nextRun`. If nothing acks within 5 s the job keeps its old `lastRun`, is
  re-armed (so the 30 s tick cannot fire the same prompt four times before the grace window closes)
  and a `cron:notice` of a new kind `undelivered` reaches the user as a toast: *it did NOT run, next
  run is scheduled*. The same one-way shape on **run now** is fixed too - the button used to get
  `{ ok: true }` without the job having been queued anywhere, and now reports whether the renderer is
  there at all. Four cases in `test/cron.test.js` pin the state machine (key stability, commit moves
  `lastRun` and arms the next occurrence rather than re-firing today, re-arm leaves `lastRun` alone,
  an invalid schedule cannot throw the tick).

- **Opening the Usage chart could look like the app had crashed** - both usage endpoints re-scanned the
  session files **synchronously on the main process** before answering, and `usage:summary` is called
  after every settled run, every compaction, every window focus and every cleanup (the “the total
  follows the ledger live” behaviour from D9), plus on a timer. `refresh()` walked every session file
  with `fs.openSync` / `fs.readSync` (up to 12 MB each) and then `JSON.stringify`'d and wrote the whole
  ledger. Anything that blocks the main process blocks window messages, so with a few thousand session
  files the window stopped answering input and Electron fired `unresponsive` after 30 s - which is
  exactly the path `createWindow()` turns into the “The interface has stopped responding / Reload
  interface” dialog. A chart refresh could therefore present itself as a crash. `refreshAsync()` now
  yields to the event loop every 25 files, coalesces concurrent callers into ONE scan with a
  “someone asked while it ran” flag (instead of one scan per caller), and keeps the ledger write off
  the request path (mark dirty, write on a timer; `flush()` still runs on quit). `series()` and
  `summary()` are asserted to touch no session file at all, which pins the split between “scan” and
  “report”. While in there: the same field list was written out four times and two copies disagreed -
  the bucket/model passes included `other`, the totals passes did not - so `totals.other` was pinned at
  0 (and the chart's bucket objects did not carry it at all) while every day bucket had a value; there
  is one `FIELDS` constant and one `addFields()` now, and `series()` reports the catch-all (#13).
- **The smoke screenshot fallback threw instead of taking a screenshot** - `app:smoke-shot` resolved the
  window as `BrowserWindow.fromWebContents(event.sender) || win()`. `win` is a module-level `let`, not a
  function, and the local `const win` shadowed it, so the fallback read the local binding while it was
  still being initialised: `ReferenceError: Cannot access 'win' before initialization`. The fallback is
  unreachable in the happy path, which is why nothing complained - it only fires when the asking window
  is already gone (a reload in flight, a crash recovery, a closed window), i.e. exactly when a scenario
  is already going wrong, so the code meant to report a broken scenario was itself the failure. The
  window choice moved to `lib/smoke-shot.js` as a pure `resolveCaptureTarget(senderWindow, appWindow)`
  so it can be tested without Electron, and a window that is missing or destroyed is now reported as
  `{ ok:false, error:'no window to capture' }`. Covered by `test/smoke-shot.test.js`. The same paste had
  also left the `// Smoke-only` block and `ipcMain.handle('app:diagnostics', …)` at column 0 inside
  `registerIpc()` - `node --check` passes, so CI could not see it; re-indented.

- **Quitting mid-run could truncate a session file** - both shutdown paths disposed the pi children
  with `graceMs: 300`. pi appends to the session JSONL as it goes, and its documented orderly shutdown
  is closing stdin (`docs/rpc.md`: “Close the child's stdin to request an orderly shutdown. Pi disposes
  the active runtime before exiting”) - there is no shutdown command to send, so the grace period IS
  the shutdown, and 300 ms is shorter than a model round trip and shorter than a session-file flush on
  a slow disk. The last entry could end up half-written in a file the user expects to reopen intact
  (and the ledger then under-counts that run, because the corrupted line fails `JSON.parse`). The grace
  is 5 s now, it is logged per tab (`[pi quit tab=…] grace=5000ms (closing stdin; pi flushes the
  session before it exits)`), and a failsafe timer covers a child whose `exit` event never arrives. The
  other half was ordering: `usageLedger.flush()` ran while the children were still writing, so the
  rollup missed whatever landed after it - it now also runs once every child is gone. Nothing was ever
  written off either way (the ledger re-scans changed files on the next start), but the rollup the app
  writes should be the complete one. `lib/shutdown.js` holds the logic; `test/shutdown.test.js` pins
  the grace, the ordering, the no-children case and the failsafe.


- **The jobs list is now bounded** - `sanitizeJobs()` validated the shape of every field but bounded nothing: an unbounded number of jobs, prompt, name, cwd and target was one `cron:save` away from a file the app re-reads on every tick, with each prompt handed to pi as a turn. Limits: 50 jobs, 4000 characters of prompt, 200 schedule, 120 name, 500 cwd/target. The validator moved to `lib/cron.js` so it can be unit tested (`main.js` has no test harness), and the "not a 5-field cron expression" message no longer interpolates `cron.parseCron.name` - a function name is not user-facing text and changes when the helper is renamed (#13).
- **The Jobs list schedule text follows the language setting** - `describeCron()` was hardcoded English with no way for a caller to translate it, so a zh-TW user had translated every label around a row that still read "every weekday, at 09:30". Every phrase now goes through the catalog (`lib/cron.js` was added to the extractor's sources so a missing entry fails the test), with the phrases filled by the same `{token}` substitution the renderer uses (#13).
- **Dead code that read like intent is gone** - `module.exports` in `lib/pi-process.js` exported the `path` module by accident; `dispose()` read `this.listeners('exit')[0]` into a `prev` variable and threw it away with `void prev`; `resolvePiInvocation()` built a `nodeArgPrefix` array nothing ever assigned to and `start()` spread it into every argv. A line that looks deliberate but does nothing is a trap for the next reader (#13).
- **`npm run lint`** - a structural check with no third-party dependency, run in the existing `syntax check` CI job. It flags the one bug class a linter would have caught for free and this repo shipped: a block dedented to column 0 while still inside another scope, which is exactly how `win()` resolved as a global and broke the smoke screenshot (#5, #13). Narrow on purpose - a general "statement at column 0" rule needs a real tokenizer, and a linter that cries wolf gets ignored.

- **The README now starts from a fresh clone instead of from the feature list.** A first-time user used to
  read ~300 lines of prose before learning that Node.js 22.19+ has to be installed at all. Added:
  **What you are installing (three moving parts)** (Strata / pi / this GUI, who installs what, how to prove
  each one is there), a nine-step **Set up from a fresh clone** (machine requirements, the toolchain per
  platform, Strata, pi, the provider config, `npm ci` - what it really downloads, where the Electron binary
  is cached, proxy and mirror settings, no build step - `npm start`, a verification table covering every
  layer, the first run in the window, and where the app keeps its files plus how to reset or uninstall),
  and **When the install itself fails** (blocked Electron download, TLS-intercepting proxy, the wrong Node
  on PATH, the Linux system libraries and `--no-sandbox`, SmartScreen and Gatekeeper, a locked
  `node_modules` on Windows). Also: a table of contents, the old numbered "Installation, configuration and
  first run" chapter became **Configuration reference** (its prerequisites and install steps moved up into
  the new walkthrough), the Quick start's "single devDependency: Electron (~100 MB)" corrected to what is
  actually installed (`electron` + `electron-builder`, 422 MB of `node_modules`), `npm install` replaced by
  `npm ci` throughout, eight smoke-scenario rows that had been pasted into the wrong tables moved back to
  the smoke table, and the pipes inside the Usage scenario's axis strings escaped so that table renders.
- **Auto-compact and auto-retry are always on: the two composer checkboxes are gone.** Both were off
  switches nobody asked for, and leaving them off only produced avoidable context overflows and
  failed requests. `bootstrap()` now calls `ensureAlwaysOn()` at every (re)start of a tab: it reads
  `get_state.autoCompactionEnabled` and, if pi came up without it (a `"compaction": { "enabled": false }`
  in `~/.pi/agent/settings.json`), sends `set_auto_compaction {enabled:true}`; `set_auto_retry
  {enabled:true}` goes out every time, because `get_state` does not report the retry policy. What is
  left in the composer is the **`stop retry`** button (`abort_retry`, only while a retry waits) and
  `/retry [on|off|stop]` as the per-session escape hatch; a restarted session is always on again. If
  the force-on RPC fails, the amber `auto-compact off · compact before it overflows` warning is still
  what stops an overflow from arriving blind. `STRATAPILOT_SMOKE_AUTO_COMPACT=1` and
  `STRATAPILOT_SMOKE_RETRY=1` now assert the always-on behaviour instead of the checkboxes
  (`boot=true … now=false … ensureOn=true`, `bootOn=true setOff=true tabOff=true setOn=true tabOn=true`).
- **The project is renamed `Pi on Strata` -> `StrataPilot`.** Everything that carried the old name
  moved with it: `package.json` `name` (`stratapilot`) / `productName` (`StrataPilot`), the
  `appId` (`com.pionstrata.app` -> `com.stratapilot.app`), the artifact names
  (`stratapilot-<version>-<os>-<arch>…`), the window title, the diagnostics header, the log file
  (`logs/stratapilot.log`), the settings file (`stratapilot_settings.json`), the diagnostics file
  (`stratapilot_diagnostics_<timestamp>.txt`), the smoke profile (`%TEMP%/stratapilot_smoke_profile`)
  and the environment prefix (`PI_ON_STRATA_*` -> `STRATAPILOT_*`).
  Nothing is left behind on an existing install: `migrateSettings()` in `main.js` also looks for
  `%APPDATA%\Pi on Strata\pi_on_strata_settings.json` (and the older `pi-gui` file) and copies it to
  the new folder, and `migrateEnv()` mirrors any `PI_ON_STRATA_*` variable onto its `STRATAPILOT_*`
  name, so old shells, CI run blocks and IDE launch configs keep working - the new name always wins.
  The **project folder** rename is a separate, manual step (`..\rename_to_stratapilot.ps1`) because
  Windows refuses it while a live process holds the folder; that script also fixes the pi sessions
  folder name, the `cwd` recorded in session headers and the paths stored in the app settings.
  Renderer-only state (the `localStorage` theme mirror) does not survive the userData move - the
  theme itself does, it lives in the settings file.
  Entries below keep the name they shipped under, so older rows still say `Pi on Strata` and
  `PI_ON_STRATA_*`.
- `package.json` gained a `test` script and `engines: { "node": ">=22.19" }`, the version the README
  already called a hard requirement.
- Smoke mode grew scenarios for each of the above (`PI_ON_STRATA_SMOKE_PASTE / _COPY / _EXPORT /
  _DIAG / _SETTINGS / _RETRY`), and `PI_ON_STRATA_SMOKE_PI_VERSION` fakes the pi version to exercise
  the guard.
- **The Jobs dialog no longer asks for a cron expression.** The schedule field is now a builder: pick
  *every weekday / every day / on chosen weekdays (chips) / on one day each month / every N hours /
  every N minutes*, set a time, and the expression is written for you - the raw cron box only appears
  under **custom cron (advanced)**, and the expression in use is always echoed above the preview line.
  Reading an expression back into the builder lives in `lib/cron.js` (`schedulePreset`, unit-tested,
  served by `cron:preview`) so the builder and the parser cannot disagree. The target field got pickers
  too (**pick an open tab…** / **pick a recent session…**) instead of asking for a `tab:<id>` or a
  session path, and the job list now spells each schedule out ("every weekday, at 09:30 · next …")
  instead of showing only `30 9 * * 1-5`. `describeCron` says "every 15 minutes" rather than listing
  the 60 minutes a step expands to.

- **Token counts are shown as *in*, *out* and *cache*, never as one blended total.** The stats row
  chip is now `tok in 36.5k / out 26.4k / cache 2.3M` instead of `tok 2.3M`, each assistant message
  header shows `in 2.2k / out 99 / cache 60.9k` instead of `62.5k tok`, and the session list spells
  the same triple out. A single total could not tell you *where* a session was spending, and worse,
  it was mostly *not* new work: pi defines `total = input + output + cacheRead + cacheWrite`, so the
  total is dominated by the context every tool round re-reads from prompt cache. One real session
  reads `in 36.5k / out 26.4k` but totals `2.33M` - 2.26M of it is cache, and its last turn had only
  156 uncached prompt tokens against 60,934 re-read ones. Showing all three makes the chip add up and
  matches the Monitor panel's `read / reused / written` wording; `cache` is left out when it is zero,
  which is exactly when in + out already equals total. The exact figures (uncached prompt read,
  generated, cache read/write, total, and thinking tokens when the provider reports them) sit in the
  chip's tooltip, spelled out as the sum. `tokenLabel()` and `usageTooltip()` keep the stats row, the
  message headers, the session list and `/stats` on one wording. `lib/sessions.js` accumulates
  `inputTokens` / `outputTokens` / `cacheReadTokens` / `cacheWriteTokens` alongside the existing
  `totalTokens`, so old session files (which only carry a total) still render.
  `STRATAPILOT_SMOKE_SESSION` now also prints
  `[smoke-tokens] bar="tok in … / out … / cache …" message_chips=N first="in … / out …" tooltip="…"`.

- **The README is an index now: the reference is split into eleven topic files under `docs/`.** It had
  grown to 1 400 lines / 109 KB, so a first-time reader scrolled past the Monitor, the token ledger and
  the streaming notes before learning that Node.js 22.19+ has to be installed at all, and every section
  had to be found by anchor inside one page. Kept in the README: the intro, a **Documentation** table,
  a short **Quick start** (three commands plus the four "prove this layer" checks), the feature list,
  **Known limitations** and the licence. Moved: `docs/INSTALL.md` (the three moving parts, the nine
  steps, install failures), `docs/CONFIGURE.md` (`/setup`, pi ↔ Strata, the environment variables, the
  settings file), `docs/SESSIONS.md` (the two sidebar lists, export, the serial queue, the tree and
  branching, storage), `docs/COMPOSER.md` (`!`, `/`, `@`, links, shortcuts), `docs/TOKENS.md` (the
  ledger, the chart, the rates, in / out / cache), `docs/MODEL.md` (auto-compaction, retry, compaction
  while a request is in flight, the fake-timeout note, streaming performance), `docs/MONITOR.md`,
  `docs/SCHEDULER.md`, `docs/APPEARANCE.md` (theme, language, accessibility), `docs/LOGS.md` (the log
  file, crash recovery, the diagnostics report) and `docs/DEVELOP.md` (architecture, CI, smoke mode,
  packaging, Linux and macOS). Text was moved verbatim; what changed is the plumbing - every `#anchor`
  and relative path rewritten for its new home - and the split caught two things out on the way: the
  cross-links had been written in lower case (`install.md` against `INSTALL.md`, a 404 on Linux and
  nothing on Windows), and the troubleshooting list ended with a duplicated item 5. The architecture map
  in `docs/DEVELOP.md` also finally lists what the last months added (`lib/usage-ledger.js`,
  `lib/cron.js`, `lib/diagnostics.js`, `renderer/i18n.js`, `locales/`, `scripts/i18n-extract.js`).
  `test/docs-links.test.js` (5 tests) keeps it honest: every relative link names a file that exists,
  every `#anchor` names a heading, using GitHub's own slug rules (CJK letters are kept - the Language
  heading is the one that proves the slugger right), the README index links every docs page and no
  phantom one, and README.md stays under 320 lines so it cannot grow back into one long file. Links
  inside fenced blocks and inline code are skipped, because the links section quotes `[text](url)` as
  an example rather than meaning it.

## [0.1.0] - 2026-10-15

First version of the app, replacing the `pi_gui` prototype (the app name, the settings file
`pi_on_strata_settings.json` and the `PI_ON_STRATA_*` environment prefix all moved; the old settings
file is migrated on first launch).

### Added

- **Multi-session tabs**, each one a real `pi --mode rpc` process: new session (`Ctrl+T`), new session
  inside the current tab (`Ctrl+Shift+N`), rename (`F2`), close (`Ctrl+W`), restore up to 4 tabs on
  the next launch.
- **Serial queue** — Strata answers one request at a time, so the sidebar's
  `OPEN SESSIONS (QUEUE)` splits open tabs into Working / Idle and runs one session at a time in list
  order (drag to reorder, `top`, per-tab outbox, `serial` switch).
- **Session switcher** — every saved session of every project in one list, each row showing the
  working folder it was started in; open in a new tab, load into this tab (`switch_session`), rename
  or delete from the row.
- **Strata Monitor** (`Ctrl+M`) — model state, speed, GPU/VRAM/temperature/power/PCIe/CPU/disk,
  context fill and recent requests, read from `/metrics` by the main process (no CSP/CORS problems).
- **Streaming output** — assistant text, collapsible thinking, tool call cards with live partial
  output, plus `!command` / `!!command` bash cards with streaming output.
- **`/` command palette** — app commands (`/compact`, `/model`, `/thinking`, `/stats`, `/new`,
  `/rename`, `/abort`, `/resume`, `/monitor`, `/commands`) plus pi's own extension commands, prompt
  templates and skills from `get_commands`.
- **Pinned request bars** — the request pi is working on right now at the top of the chat (`↓ jump`
  scrolls to it), everything not processed yet above the editor.
- **Markdown rendering with no dependencies** (`renderer/markdown.js`) — headings, lists, quotes,
  code blocks with a copy button, and GFM tables with `:---:` alignment, `\|` escaping and column
  count repair, taking shape while streaming.
- **Model / thinking dropdowns**, **steer / follow-up while busy**, **manual and automatic
  compaction** with a per-session `auto-compact` switch, context usage / tokens / cost in the status
  bar.
- **Extension UI bridging** — `select` / `confirm` / `input` / `editor` become in-window dialogs,
  `notify` / `setStatus` / `setWidget` / `setTitle` / `set_editor_text` are shown.
- **File drag & drop** anywhere on the window: images go to the RPC `images` payload, everything else
  becomes a list of absolute paths pi can `read`.

### Fixed (relative to the `pi_gui` prototype)

- Compaction no longer reports a fake timeout: the RPC waits on pi's own `compaction_end` event
  instead of a short timer (an 86 MB session really does take minutes).
- Links in chat output open in the default browser; they can no longer open a second Electron window
  or navigate the app away.
