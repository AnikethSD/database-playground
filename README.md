# Database Engine Playground

[![CI](https://github.com/AnikethSD/database-playground/actions/workflows/ci.yml/badge.svg)](https://github.com/AnikethSD/database-playground/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
![Dependencies: none](https://img.shields.io/badge/dependencies-none-brightgreen)
![Works offline](https://img.shields.io/badge/works-offline-informational)

**Understand databases, from ecosystem landscape down to the storage layer.**

Database Engine Playground opens on a **Home** landing page linking two offline, browser-only workspaces:

1. **Learn** — a categorized catalogue of **74 databases** (52 open-source & source-available + 22 Google Cloud offerings across 11 categories) paired with an **interactive 39-node decision tree** for matching workloads to engines.
2. **Playground** — a drag-and-drop workbench for assembling **PostgreSQL** and **MySQL-family** (MySQL, Percona Server, MariaDB, HeatWave) engines across six architectural layers, with live capability scoring, generated config, and **24 exam-style case-study missions**.

![Landing page with Learn and Playground workspaces](docs/images/landing-light.png)

> [!NOTE]
> Everything runs locally in the browser: no build step, no dependencies, no network calls.
> Open `index.html` directly from disk, or serve it with any static HTTP server.

---

## Table of contents

- [Features](#features)
- [Quick start](#quick-start)
- [Learn workspace](#learn-workspace)
- [Playground workspace](#playground-workspace)
- [Missions](#missions)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Testing](#testing)
- [Contributing](#contributing)
- [License](#license)

## Features

| | |
| :-- | :-- |
| 🏠 **Home landing page & routing** | Opens on a two-workspace gateway (`/`), with URL-hash routes (`#learn`, `#learn/tree`, `#playground`), browser Back/Forward support, and a `Home \| Learn \| Playground` navigation bar on sub-pages. |
| 📚 **Database catalogue (74 entries)** | 52 open-source & source-available databases (45 OSI-approved, 7 source-available) alongside 22 Google Cloud entries (15 Google-managed, 3 built-in multi-model engines, 4 partner services) across 11 categories. Switch between **OSS then GCP** and **Side by side** views, filter by license/tier/category, or search by name, engine, or API. |
| 🧭 **Interactive decision tree** | 13 decision points and 26 outcomes combining a step-by-step guided card with a synchronized, clickable SVG decision map (**Focus path** and **Full map** with zoom), clickable breadcrumbs, OSS/GCP focus toggle, Markdown rationale export, and direct handoff to the Playground. |
| 🧱 **8 colour-coded layer slots** | Each layer shares one muted pigment across its palette group, chips, and stack slot (covering 6 physical layers). With **Guide me** enabled, the matching slot highlights while you drag. |
| 🧩 **103 engine components** | 56 PostgreSQL and 47 MySQL-family components, each with capability effects, prerequisites, engine compatibility, conflicts, distribution availability, and config/SQL snippets. |
| 📊 **Live analysis** | 11 capability scores, a grade from S to D, health checks (danger, error, warning, tip), best-fit workloads with sample DDL and rows, and a generated `postgresql.conf` / `my.cnf`. |
| 🎯 **24 case-study missions** | Each mission has a story, environment, requirements with distractors, an executive quote, and a **hidden question**. Goals stay hidden until earned or revealed, alongside 3-star scoring and 9 achievements. |
| 🌗 **Light and dark themes** | Follows `prefers-color-scheme` with a toggle in the header (warm-stone light theme and obsidian-graphite dark theme, offline-safe system typography). |
| ♿ **Keyboard & screen-reader friendly** | Components, cards, navigation tabs, and tree nodes are keyboard-operable. Results panels use ARIA live regions, and the mission board and database detail views use native `<dialog>`. |

<table>
  <tr>
    <td><img src="docs/images/learn-catalogue.png" alt="Learn catalogue side-by-side comparison"></td>
    <td><img src="docs/images/learn-decision-tree.png" alt="Interactive decision tree and SVG map"></td>
  </tr>
  <tr>
    <td align="center"><sub>Learn: Open-Source vs. Google Cloud catalogue (side-by-side mode)</sub></td>
    <td align="center"><sub>Learn: interactive decision tree with synchronized map</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/playground-light.png" alt="Playground workbench in light theme"></td>
    <td><img src="docs/images/playground-dark.png" alt="Playground workbench in dark theme"></td>
  </tr>
  <tr>
    <td align="center"><sub>Playground: OLTP stack &amp; mission card (light theme)</sub></td>
    <td align="center"><sub>Playground: RAG / AI build (dark theme)</sub></td>
  </tr>
</table>

## Quick start

```bash
git clone https://github.com/AnikethSD/database-playground.git
cd database-playground

# Option 1: open directly from disk
xdg-open index.html        # macOS: open index.html

# Option 2: serve it (any static server works)
npm start                  # python3 -m http.server 8000, then visit http://localhost:8000
```

You can also link straight to a workspace with URL hashes: `#learn`, `#learn/tree`, or `#playground` (or `?view=learn` / `?view=playground`).

The app uses classic `<script>` tags rather than ES modules on purpose, so it works straight from `file://`. To host it, enable **GitHub Pages** for this repository (Settings → Pages → *Deploy from a branch* → `main` / root).

## Learn workspace

### Database catalogue

License and tier badges separate **OSI-approved open source** from **source-available** licenses (such as SSPL, BSL 1.1, and commercial SLAs), and separate **Google-managed** services from **built-in multi-model engines** (e.g. Spanner Graph, AlloyDB AI, Spanner Cassandra interface) and **partner services** on GCP. Clicking any card opens its detail dialog with storage internals, consistency, scaling profile, APIs, trade-offs, clickable cross-ecosystem counterparts, and an **Open in Playground** shortcut where applicable.

| Category | Open source / source-available | Google Cloud (GCP) |
| :-- | --: | --: |
| Relational (OLTP) | 5 | 3 |
| Distributed SQL | 4 | 1 |
| Analytical & OLAP | 7 | 1 |
| Lakehouse Table Formats | 3 | 1 |
| Key-Value & Cache | 6 | 3 |
| Document Stores | 5 | 4 |
| Wide-Column NoSQL | 3 | 2 |
| Time-Series & Telemetry | 5 | 1 |
| Graph Databases | 5 | 2 |
| Search & Full-Text | 4 | 2 |
| Vector & AI Search | 5 | 2 |
| **Total** | **52** | **22** |

### Interactive decision tree

Walk 13 workload questions (starting from OLTP, analytics, caching, specialized patterns, or embedded storage) to reach one of 26 outcomes. Each outcome recommends primary and alternative **open-source** and **Google Cloud** options, lists why they fit and what trade-offs would change the answer, lets you copy the rationale as Markdown, and stays linked to a clickable SVG decision map (**Focus path** shows the active trail and immediate choices; **Full map** shows all 39 nodes with zoom controls).

## Playground workspace

1. **Pick a family**: PostgreSQL or MySQL family (or load a preset).
2. **Drag components** from the left palette onto the matching coloured layer, or click/press Enter to add them.
   - Dropping onto the wrong layer counts as a *miss*.
   - Hover over any component for a readable card with its effects, prerequisites, and a snippet.
3. **Read the analysis** on the right:
   - **Overview:** checks, capability bars, and "what it can do".
   - **Best-fit data:** top workloads with sample DDL and rows.
   - **Config:** the generated configuration file.
4. **Take a mission**: open **Case study**, read the scenario, reveal the question, and build the stack that answers it.

<details>
<summary><b>Scoring details</b></summary>

- **Capabilities:** the engine's base scores plus the effects of every *active* component and synergy (for example GIN + `pg_trgm`), clamped to 0–100.
- A component is **inactive** (and contributes nothing) if a prerequisite is missing, it does not apply to the chosen engine, or it conflicts with another component.
- **Workload fit** is a weighted sum of capabilities. Workloads that need specialised pieces (such as a vector index for retrieval-augmented generation) are scaled down if those pieces are missing.
- **Score** = best workload fit − 8 × errors − 12 × dangers. **Grade:** S ≥ 90, A ≥ 80, B ≥ 65, C ≥ 50, otherwise D.
- **Mission stars:** 3 by default, 2 if you revealed the goals, 1 if you revealed the reference answer.

</details>

## Missions

Each mission is a ~250–340-word exam-style case study modelled on Google Cloud Professional Data Engineer / ML Engineer scenarios (company overview, situation, existing environment, requirements with distractors, executive quote, and a hidden question). Several stories include tempting "speed" suggestions such as `fsync = off`, `synchronous_commit = off`, or `full_page_writes = off` that fail the hidden goals.

| # | Mission | Company | Category | Family | Level |
| --: | :-- | :-- | :-- | :-- | :-- |
| 1 | 🛒 Checkout that never loses an order | Satan City Mart | Transactions | PostgreSQL | Associate |
| 2 | 📈 IoT firehose | Capsule Grid | Time-series | PostgreSQL | Professional |
| 3 | 🤖 RAG chatbot over 10M chunks | Shenron Support | AI & vectors | PostgreSQL | Professional |
| 4 | ⚡ Nightly load in 10 minutes | Zeni Ledger | Analytics | PostgreSQL | Professional |
| 5 | 🧊 7-year compliance archive | Fire Country Bank | Storage & tiering | Either | Professional |
| 6 | 🔎 Typo-tolerant product search | Tenten Outfitters | Search | PostgreSQL | Associate |
| 7 | 🛵 Nearest courier in 50 ms | Pakkun Courier | Geo & ranges | PostgreSQL | Professional |
| 8 | 🏨 No double bookings, ever | Kame House Stays | Geo & ranges | PostgreSQL | Expert |
| 9 | 🏦 Zero-loss payments ledger | Senzu Vault | Reliability | MySQL family | Expert |
| 10 | 🧩 Serverless connection storm | Chakra Cloud | Transactions | PostgreSQL | Associate |
| 11 | 📊 Dashboards over 2 billion events | Scouter Metrics | Analytics | Either | Professional |
| 12 | 🔥 Analytics without ETL | Byakugan Finance | Analytics | MySQL family | Professional |
| 13 | 🪨 Write-heavy social feed | Leaf Village Social | Storage & tiering | MySQL family | Expert |
| 14 | 🎮 Game session store | Budokai Games | Transactions | PostgreSQL | Professional |
| 15 | ⚖️ Half a billion legal embeddings | Hokage Legal | AI & vectors | PostgreSQL | Expert |
| 16 | 🏥 Clinical RAG on MariaDB | Konoha Hospital | AI & vectors | MySQL family | Professional |
| 17 | 🪶 Filtered semantic search per tenant | Sage Scrolls | AI & vectors | PostgreSQL | Expert |
| 18 | 🗂️ Rolling 90-day log retention | Namek Streams | Storage & tiering | MySQL family | Professional |
| 19 | 🛰️ Query the data lake from Postgres | Frieza Ads | Analytics | PostgreSQL | Professional |
| 20 | 📡 Stream changes to the warehouse | Akatsuki Parcels | Reliability | Either | Associate |
| 21 | ⚓ Silent corruption on flaky power | Kirigakure Harbor | Reliability | PostgreSQL | Professional |
| 22 | ✈️ Cold cache after failover | Flying Nimbus Air | Transactions | MySQL family | Associate |
| 23 | 🏷️ Filter by JSON tags on MySQL | Orange Star Bazaar | Search | MySQL family | Professional |
| 24 | ☕ Store locator on MySQL | Ichiraku Coffee | Geo & ranges | MySQL family | Associate |

Companies and people in the case studies are fictional, borrowed from the **Naruto** and **Dragon Ball Z** universes purely as recognisable placeholders so no real company or person is ever quoted. See [docs/authoring-missions.md](docs/authoring-missions.md) to write your own.

## Project structure

```text
.
├── index.html                 # App shell: topbar, Home/Learn/Playground views, dialogs, script order
├── src/
│   ├── data/                  # Pure data: no DOM, no side effects beyond window.DBP
│   │   ├── components.js      # Layers (SLOTS), capability dimensions (DIMS), 103 components, synergies
│   │   ├── workloads.js       # Workload archetypes + sample data, achievements, presets
│   │   ├── missions.js        # 24 case-study missions, categories, levels
│   │   └── learn.js           # 11 categories, 52 OSS + 22 GCP databases, 39-node decision tree
│   ├── core/
│   │   └── engine.js          # DBP.analyze(state) and DBP.ddlFor(); pure functions
│   ├── ui/
│   │   ├── learn.js           # Learn catalogue, detail dialog, and interactive decision tree map
│   │   └── app.js             # Landing page, hash routing, Playground rendering, DnD, persistence
│   └── styles/
│       └── app.css            # Design tokens (light/dark), typography, Home/Learn/Playground styles
├── tests/
│   ├── helpers/load-dbp.js    # Loads the browser scripts into Node for testing
│   ├── catalogue.test.js      # Referential integrity of components, workloads, presets
│   ├── engine.test.js         # Behaviour of the analysis engine
│   ├── missions.test.js       # Every mission is well-formed and solvable; traps fail
│   ├── learn.test.js          # Learn catalogue, category coverage, and decision tree integrity
│   └── ui/                    # Headless-Chrome end-to-end spec + runner
├── docs/
│   ├── architecture.md        # Design, data model, analysis algorithm
│   ├── authoring-missions.md  # How to add a case study
│   └── images/                # Screenshots used in this README
├── .github/workflows/ci.yml   # Syntax check, unit tests, UI tests
├── CONTRIBUTING.md
├── LICENSE                    # Apache 2.0
└── package.json               # Scripts only; zero dependencies
```

## Architecture

```mermaid
flowchart LR
  subgraph Data ["src/data (pure data)"]
    C[components.js] --> W[workloads.js] --> M[missions.js] --> L[learn.js]
  end
  subgraph Core ["src/core"]
    E["engine.js<br/>analyze(state)"]
  end
  subgraph UI ["src/ui"]
    A["app.js<br/>Home, routing &amp; Playground"]
    LU["learn.js<br/>catalogue &amp; decision tree"]
  end
  S[("localStorage<br/>state")]
  Data --> E
  L --> LU
  A -- state --> E
  E -- result --> A
  A <--> LU
  A <--> S
```

- **Unidirectional loop.** Every Playground action changes `state`, then calls `update()`, which runs `analyze(state)` and re-renders the palette, stack, mission card, and analysis panel.
- **Hash routing.** `app.js` coordinates the `Home`, `Learn`, and `Playground` views over allow-listed hash routes (`/`, `#learn`, `#learn/tree`, `#playground`) so Back/Forward works without a router library.
- **Pure analysis.** `engine.js` and `src/data/*` have no DOM access, so the same code runs in the browser and in Node tests.
- **Safe DOM by construction.** All HTML and SVG nodes are built with `textContent` and `createElementNS` (no `innerHTML` with data), persisted state is validated against allow-lists, and there are no external network calls.

Read more in [docs/architecture.md](docs/architecture.md).

## Testing

Requires Node.js ≥ 20. There is nothing to install.

```bash
npm run check     # syntax-check every source file
npm test          # catalogue, engine, learn, and mission tests (node:test)
npm run test:ui   # end-to-end UI spec in headless Chrome (set CHROME_BIN if needed)
npm run test:all  # everything
```

The mission tests prove every reference answer passes its hidden goals with zero configuration errors and that documented traps fail. The Learn tests verify category coverage, cross-ecosystem references, preset links, decision tree acyclicity, and reachability of every node.

## Contributing

Contributions are welcome, especially new case studies, Learn catalogue updates, and corrections to component facts. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Licensed under the [Apache License, Version 2.0](LICENSE).

*PostgreSQL, MySQL, MariaDB, Percona, HeatWave, TimescaleDB, Google Cloud, Cloud SQL, AlloyDB, Spanner, BigQuery, BigLake, Firestore, Firebase, Bigtable, Memorystore, Vertex AI, Oracle, MongoDB, Redis, Valkey, Elasticsearch, OpenSearch, Neo4j, and other product names are trademarks of their respective owners. This is an independent educational project, not affiliated with or endorsed by any of them. Capability scores and decision tree paths are simplified teaching heuristics, not benchmarks. Naruto characters and entities are the property of Masashi Kishimoto / Shueisha; Dragon Ball Z characters and entities are the property of Akira Toriyama / Bird Studio / Shueisha / Toei Animation. They appear here only as fictional placeholder names in educational case studies.*
