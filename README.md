# MergeForge (`Akash-C17/projecthub`)

> **Want to build & open a PR right now?**
> 1. Browse the **99 starter folders** inside [`projects/`](projects/README.md) (`01-online-bookstore` … `99-devops-dashboard`).
> 2. Pick an open task on [**Issues**](https://github.com/Akash-C17/projecthub/issues) (or claim a folder) and comment to get assigned.
> 3. Build inside `projects/<id>-<slug>/` and open a Pull Request!

- **Live 3D Hub:** [https://akash-c17.github.io/projecthub/](https://akash-c17.github.io/projecthub/)
- **99 Starter Folders (`projects/`):** [projects/README.md](projects/README.md)
- **Full 99-Project Descriptions:** [PROJECTS.md](PROJECTS.md)
- **Open Issues to Claim:** [github.com/Akash-C17/projecthub/issues](https://github.com/Akash-C17/projecthub/issues)
- **Live Data Branch:** [github.com/Akash-C17/projecthub/tree/data](https://github.com/Akash-C17/projecthub/tree/data)

---

## Features

- **Interactive 3D Molecular Space (`/`)** — 99 project nodes arranged on a 3D Fibonacci sphere around the MergeForge core, with drag-to-orbit, pinch-to-zoom, `+`/`−` zoom controls, difficulty filtering, **Random Project ↻** spin-and-pick, and a floating **Corner Project Info Box**.
- **Projects Catalog (`/projects`)** — Browse, search, and filter all 99 projects (`30` Beginner, `35` Intermediate, `34` Advanced) in `Card Grid` or `All-99 Table` view with live `data`-branch badges (`language`, `stars`, `issues`, `PRs`).
- **Live Project Detail Pages (`/projects/[id]`)** — Static-first pages (`/projects/1`–`/projects/99`) showing live GitHub stats, **Assigned Coders**, **Top Contributors**, **Open Issues** (`Assigned` / `Unassigned` badges), **Open Pull Requests**, **Live README Preview**, and **Share Contribution**.
- **Live Open Issues Board (`/issues`)** — Select any catalog project or enter any `owner/repo` to filter open issues by label/search and expand **PR Quick Steps** git commands.
- **Interactive PR Guide (`/how-it-works`)** — Step-by-step first-PR workflow with `?repo=` / `?issue=` command pre-fill and an interactive **PR Checklist Progress** bar.
- **Submit Repo (`/submit`)** — Verify any public `owner/repo` live against the GitHub API, generate a `src/data/projects.json` PR entry, save locally, or launch a pre-filled GitHub issue.
- **Student Progress Tracker & Theme Toggle** — Track projects locally (`Saved`, `In Progress`, `PR Submitted`) via `localStorage` and switch between **Light** and **Dark** modes.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, static export for GitHub Pages)
- **UI:** React 19, TypeScript, Tailwind CSS v4, HTML5 Canvas 3D engine
- **Live Data:** Automated GitHub Actions `data` branch (`raw.githubusercontent.com`) + browser-side GitHub REST API with `sessionStorage` caching
- **Client State:** Browser `localStorage` for student progress, custom repos, and theme preference

---

## Repository Structure

```text
projecthub/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md
│   │   └── suggest_project.md
│   ├── workflows/
│   │   ├── deploy-pages.yml    # Static export & deploy to GitHub Pages
│   │   └── sync-data.yml       # Scheduled 6h sync to the `data` branch
│   └── PULL_REQUEST_TEMPLATE.md
├── scripts/
│   └── sync-projects-data.mjs  # Polls 99+ repos and writes data branch JSON
├── src/
│   ├── app/
│   │   ├── how-it-works/       # Interactive 4-step PR guide
│   │   ├── issues/             # Live open issues board
│   │   ├── projects/
│   │   │   ├── [id]/           # Static-exported project detail pages (1-99)
│   │   │   └── page.tsx        # 99-project catalog explorer
│   │   ├── submit/             # Verify & propose a new repository
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx            # Home (3D Molecular Space)
│   ├── components/             # 3D engine, explorer, issues board, PR guide, theme toggle
│   ├── data/
│   │   └── projects.json       # Curated 99-project catalog
│   ├── lib/                    # Data-branch client, GitHub client, localStorage store
│   └── types/                  # Shared TypeScript interfaces
├── .env.example
├── CONTRIBUTING.md
├── LICENSE
├── next.config.ts              # Static export + basePath when GITHUB_PAGES=true
├── package.json
└── tsconfig.json
```

---

## Getting Started

1. **Clone the repository**
   ```bash
   git clone https://github.com/Akash-C17/projecthub.git
   cd projecthub
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Run locally**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Lint & build**
   ```bash
   npm run lint
   npm run build
   ```

---

## Live Data Branch (`data`)

A GitHub Actions workflow ([`.github/workflows/sync-data.yml`](.github/workflows/sync-data.yml)) runs every 6 hours (and whenever `src/data/projects.json` changes) to poll all 99+ projects via [`scripts/sync-projects-data.mjs`](scripts/sync-projects-data.mjs) and publish live JSON snapshots to the [`data` branch](https://github.com/Akash-C17/projecthub/tree/data):

- `summary.json` — Aggregate counts (projects synced, open issues, open PRs, `good first issue` count, unique assigned coders, contributors) and last sync timestamp.
- `projects.json` — Summary array for every project in the catalog.
- `projects/<id>.json` — Full open issues (with labels & assignees), open PRs (with authors & draft status), assigned coders, and top contributors.
- `README.md` — Auto-generated live status table.

Adding a new project to `src/data/projects.json` on `main` automatically includes it in the next sync.

---

## Deployment (GitHub Pages)

[`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) automatically builds a static export (`GITHUB_PAGES=true`, `output: "export"`, `basePath: "/projecthub"`) on every push to `main` and deploys `./out` to **[https://akash-c17.github.io/projecthub/](https://akash-c17.github.io/projecthub/)**.

---

## Contributing

Contributions from students are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a Pull Request, and **comment on an issue to request assignment** before starting work so two contributors don't duplicate effort.

## License

This project is licensed under the [MIT License](LICENSE).
