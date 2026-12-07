# Reusable prompt: Mystery-Shop / Audit Analytics Dashboard

Copy everything below the line into Claude Code (new empty folder). Fill the `<<…>>` placeholders first.
Attach: the assignment/inventory sheet (xlsx/csv), the form PDFs/HTML exports (a sample folder is enough to start), the company logo, and (optional) a screenshot of the company website for the theme.

---

## ROLE
You are a senior full-stack engineer + data analyst. Build a complete, production-quality **analytics dashboard** for **<<COMPANY NAME>>** (website: <<URL>>) from the files I attach. Work autonomously end to end: plan, build, verify in the browser, fix, and report. Ask me only if something is truly blocking.

## 1. WHAT THE DATA IS
- **Inventory / assignment sheet** (`<<FILE>>`): one row per assignment (shop/audit/visit). Columns: A Shop ID, B Due Date, C Shop (visit) Date, E Project + shop name, F Shopper/auditor, G Status (Finalized / Excluded / other), plus optional State / Location. <<ADJUST to your real columns>>.
- **Forms**: one PDF/HTML report per completed shop (scores, sections, question answers, narrative). Clients: <<CLIENT 1 – PROJECT(S)>>, <<CLIENT 2 – PROJECT(S)>> …
- **Reporting window**: only **<<START DATE>> to <<END DATE>>**. Nothing before or after may appear anywhere (charts, month lists, date pickers, decks, tables of derived data). Put `WINDOW_FROM/WINDOW_TO/inWindow()` in `lib/dates.ts` and use it in every series, month list, date input (`min`/`max`) and report. Bucket time charts by the **due date** (assignment's own date), not the raw shop date.
- **Counts must reconcile**: number of forms shown must never exceed the number of assignments in the sheet (forms not present in the sheet are listed as "Not in sheet" but are NOT counted in totals). Use only the latest/"Form 2"-type version per shop if multiple versions exist (<<state your rule>>).

## 2. STACK
Vite 5 + React 18 + TypeScript (strict), Recharts, d3-geo + topojson-client + us-atlas (`states-albers-10m`) for the map, PapaParse + xlsx (import), pptxgenjs (PPTX export), jspdf (PDF export), pdfjs-dist (dynamic import; PDF reading/import), IndexedDB for runtime-imported docs, localStorage for filters/saved decks. No backend: static build (`npm run build` = `tsc --noEmit && vite build`), `vite.config.ts` with `preview.allowedHosts: true`, and a `render.yaml` for static hosting. Dev server port fixed (e.g. 5199); add `.claude/launch.json`.

## 3. DATA PIPELINE (Python scripts, run once, outputs committed)
1. Parse the sheet → `src/data/*.json` (normalised `Rec`: shopId, dueDate, shopDate, formName=project, shopCode, shopName, state, country, shopper, status, source, demo:false).
2. Extract every form: pdfplumber for text/answers; for HTML forms print to PDF with headless Chrome (`--print-to-pdf`, `--blink-settings=imagesEnabled=false` for speed). Produce:
   - `forms.json` records `{id:'<shop>-<version>', shopId, v, title, file, pages, pct, got, max, sections:[{name,got,max}], shopDate, dueDate, subDate, repDate, shopper, groupAvg, narrative}`
   - per-survey answer files `{q:[question defs], f:{formId:{a:answers, p:points, biz, city, st, mi}}, scored:[…]}`
   - page images `public/formpages/<id>/<n>.webp` and text `public/forms/<id>.txt` with **phone numbers and e-mail addresses blanked out** in text and images.
3. Idempotent re-runnable scripts (`ingest_new.py`, `add_missing.py`) so new folders of forms can be added later; use multiprocessing with module-level worker functions.
4. Remove all demo/sample data; show "-" for every empty value.

## 4. APP STRUCTURE (left nav, collapsible, mobile friendly)
Home · Executive Overview · Forms & Scores · Dragon View · Analytics (4 tabs) · Advanced Insights · Shop Records · Data Management · Reports & Export.

**Universal top bar** (sticky): date range (From/To, limited to the window), Month, Project, Status, State, search (Shop ID/name), Reset all, "N of M records", ☾ Dark toggle, **▶ Present** button. Filters persist per session. On Dragon View only Project, Month and date range are active; the rest are greyed out.

**Home**: client cards → project cards (assignments, finalized, excluded, forms ↗ clickable, completion %).
**Executive Overview**: title follows the selected client/project; KPI cards (no "Other / pending" card anywhere, no tiny helper texts), monthly + daily assignment trend, project mix, status donut, sparklines.
**Forms & Scores**: ONE combined table with header filters (Project, Form score band, Status), sortable, row click opens the form reader; "Average score by month" chart (window months only); score-band distribution; "Not in sheet" rows flagged.
**Form reader** (in-dashboard, PDF-like, scroll top-to-bottom): rendered page images, extracted answers by section, narrative, key fields (shopper, shop/due/submission/report dates), prev/next; imported HTML forms in a sandboxed iframe.
**Dragon View** (single project, single month, follows the Project filter; auto-picks the month; one page per survey type): score meter/gauge, company overview, state map (GeoMap: colour by value, bubble by count, hover card with section bars, ranking list, "Zoom to data / Whole US"), recent evaluations (weekly chart + table: Due date, shop, state, score, click → form), sectional change vs previous month, survey summary, per-question analytics (yes/no %, option distributions, averages). Project-specific KPI/profile definitions live in a `SURVEYS` registry (`lib/usls.ts`): `{key, client, project, title, match, sections, short, qs, forms, kpis, info, profile}`; one bespoke page if a project needs it (e.g. Speedway tiers/bands).
**Analytics** (single module, 4 tabs): Project Analytics, Shopper Performance, Time-Based, Geographic (map + state table). Charts: project comparison (Finalized vs Excluded only — **no "Other" series**), trends, heatmap of weekday × week, shopper leaderboard, lateness (shop date vs due date), state bars.
**Advanced Insights**, **Shop Records** (editable table with add/edit/delete, CSV export), **Data Management** (upload sheet with column mapping, reset, import log).
**Reports & Export**: choose project + month or from–to range → CSV/XLSX of records, plus open the report studio.
**Present (report studio)**: pick project + month or from–to range → auto-built detailed deck (16–17 slides: cover, executive summary KPIs, trend, status, project mix, shoppers, lateness, weekday pattern, geography, score distribution, sections, top/bottom shops, findings, recommendations, appendix). Slide model in inches 13.333×7.5 (text/kpi/bars/cols/table elements). In-app editing of text, save/load decks (localStorage), slideshow mode, export **PPTX (editable)** and **PDF**.
**Runtime import** (Data Management/Forms): drag-drop files or whole folders (HTML/PDF/xlsx/csv). Parse in the browser, store in IndexedDB, merge into the dashboard (an imported form replaces the same shop's bundled form); every page, chart, count and deck updates automatically; removable per document.

## 5. DESIGN
- Theme from <<WEBSITE>>: primary navy `<<#>>`, accent gold `<<#>>`, off-white background `<<#>>` (use the exact brand colours from the site screenshot). Light + dark mode via CSS variables.
- **Categorical charts must use clearly different colours** per series/bar (shared `PALETTE`, e.g. gold, navy, blue, teal, terracotta, sand, violet, olive, rose, grey). Check every bar/pie once.
- Cards with soft shadow, rounded 14–18px, Inter-like font, concise headings, no helper/tiny captions, PNG download button on charts, sticky headers, responsive down to mobile.
- Favicon from the company logo (`favicon.ico`, 32/180px PNG, `<link>` tags in `index.html`).

## 6. NON-NEGOTIABLE RULES
1. Only the reporting window dates appear anywhere. 2. Empty → "-". 3. No phone/e-mail anywhere in form text/images. 4. Counts reconcile (assignments = forms rule above); totals identical on every page. 5. No "Other / pending" card or series. 6. No demo data. 7. Every table/chart is driven by the same filtered store (`store.tsx`: `all`, `filtered`, `scoped`, `projectFiltered`, `docs`, `importDocs`, `removeDoc`).

## 7. WORKFLOW & DONE CRITERIA
- Plan first (task list), build page by page, run `npx tsc --noEmit` and `npm run build` after each chunk; start the dev server and **verify each page in the browser** (console clean, numbers reconcile, no out-of-window month, charts coloured distinctly, deck exports open correctly, import updates all pages).
- Final report: what was built, data counts (assignments/forms/by project), known gaps. Then ask whether to commit & push to GitHub (`<<REPO URL>>`). Never push without being told.

## 8. PLACEHOLDERS TO FILL BEFORE SENDING
Company, website, brand colours, logo, sheet file + real column letters, client/project list and how project names are matched to form titles, reporting window, form version rule, per-project KPI definitions (which question = "survey completed", score bands/tiers), map country (US states here), deck sections you want.
