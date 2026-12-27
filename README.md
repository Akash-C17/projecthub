# ProjectHub (MergeForge)

A student-friendly web hub to explore **99 curated web development projects**, inspect live GitHub repository data and open issues, track contribution progress, and learn how to submit your first Pull Request.

**Repository:** [Akash-C17/projecthub](https://github.com/Akash-C17/projecthub)

---

## Features

- **Interactive 3D Home Space (`/`)** — Visual entry point for exploring the project ecosystem.
- **Projects Explorer (`/projects`)** — Browse, search, and filter 99 web development projects.
- **Live Project Detail Pages (`/projects/[id]`)** — Displays live GitHub metadata (stars, forks, language, license, updated date), README preview, and real open issues with honest error/rate-limit handling.
- **Live Issues Board (`/issues`)** — View real open issues from active repositories.
- **How It Works (`/how-it-works`)** — Step-by-step PR guide for students making their first open-source contribution.
- **Submit a Project (`/submit`)** — Verify any `owner/repo` live against the GitHub API and propose adding it to the hub.
- **Student Progress Tracker** — Track projects locally (`Saved`, `In Progress`, `PR Submitted`) using browser `localStorage`.
- **Light & Dark Theme** — Built-in theme toggle.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router)
- **UI:** React 19, TypeScript, Tailwind CSS v4
- **Data:** GitHub REST API + curated JSON catalog (`src/data/projects.json`)
- **State:** Browser `localStorage` for student progress tracking

---

## Repository Structure

```text
projecthub/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md
│   │   └── suggest_project.md
│   └── PULL_REQUEST_TEMPLATE.md
├── public/                     # Static assets & icons
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── github/         # Live GitHub API proxy route
│   │   │   └── projects/       # Curated projects API route
│   │   ├── how-it-works/       # First-PR contribution guide
│   │   ├── issues/             # Live open issues board
│   │   ├── projects/
│   │   │   ├── [id]/           # Dynamic project detail page
│   │   │   └── page.tsx        # Projects catalog explorer
│   │   ├── submit/             # Verify & suggest a new project
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx            # Home (3D project space)
│   ├── components/             # Reusable UI & interactive components
│   ├── data/
│   │   └── projects.json       # Curated 99-project catalog
│   ├── lib/                    # GitHub API helpers, catalog & localStorage store
│   └── types/                  # Shared TypeScript interfaces
├── .env.example                # Optional GitHub token/repo env vars
├── CONTRIBUTING.md
├── LICENSE
├── next.config.ts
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

3. **Configure environment variables (optional)**
   ```bash
   cp .env.example .env.local
   ```
   Set a GitHub token in `.env.local` if you want higher GitHub API rate limits during local development.

4. **Run the dev server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Lint & build**
   ```bash
   npm run lint
   npm run build
   ```

---

## Live Data Branch (`data`)

A GitHub Actions workflow ([`.github/workflows/sync-data.yml`](.github/workflows/sync-data.yml)) automatically runs every 6 hours (and whenever `src/data/projects.json` changes) to poll all 99+ projects via [`scripts/sync-projects-data.mjs`](scripts/sync-projects-data.mjs) and publish live JSON snapshots to the [`data` branch](https://github.com/Akash-C17/projecthub/tree/data):

- `summary.json` — Aggregate counts (projects synced, open issues, open PRs, unique assigned coders, contributors) and last sync timestamp.
- `projects.json` — Summary array for every project in the catalog.
- `projects/<id>.json` — Full open issues (with labels & assignees), open PRs (with authors & draft status), assigned coders, and top contributors.
- `README.md` — Auto-generated live status table.

Adding a new project to `src/data/projects.json` on `main` automatically includes it in the next sync.

---

## Deploying

This is a Next.js App Router application (with API routes under `/api/*`), so **[Vercel](https://vercel.com/)** is the easiest one-click hosting option:

1. Import `Akash-C17/projecthub` in Vercel.
2. Add optional environment variables from `.env.example` in Project Settings.
3. Click **Deploy**.

---

## Contributing

Contributions from students are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a Pull Request, and **comment on an issue to request assignment** before starting work so two contributors don't duplicate effort.

## License

This project is licensed under the [MIT License](LICENSE).
