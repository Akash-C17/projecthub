/**
 * Sync live GitHub metadata, open issues, open PRs, assignees, and contributors
 * for every project listed in `src/data/projects.json`.
 *
 * Writes output files to the directory passed as `--out` (default: `./data-out`):
 *   - `projects.json`       All projects with live summary stats
 *   - `summary.json`        Aggregate totals and sync timestamp
 *   - `projects/<id>.json`  Full issues, PRs, assigned coders, and contributors per project
 *   - `README.md`           Human-readable status overview for the `data` branch
 *
 * Uses `GITHUB_TOKEN` when available (5,000 req/hr on GitHub Actions).
 */

import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const CATALOG_PATH = path.join(ROOT, "src", "data", "projects.json");
const outArgIndex = process.argv.indexOf("--out");
const OUT_DIR =
  outArgIndex !== -1 && process.argv[outArgIndex + 1]
    ? path.resolve(process.argv[outArgIndex + 1])
    : path.join(ROOT, "data-out");

const TOKEN = process.env.GITHUB_TOKEN || "";
const MAX_ITEMS = 30;
const CONCURRENCY = 5;

function headers() {
  const h = {
    Accept: "application/vnd.github+json",
    "User-Agent": "projecthub-sync",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

/** Extract `owner/repo` even if catalog contains `/tree/<branch>` or a full URL. */
function normalizeRepo(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  return `${parts[0]}/${parts[1]}`;
}

async function ghGet(endpoint) {
  const res = await fetch(`https://api.github.com${endpoint}`, {
    headers: headers(),
  });
  const remaining = res.headers.get("x-ratelimit-remaining");
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      if (body && body.message) message = body.message;
    } catch {
      // ignore non-JSON error body
    }
    return { ok: false, status: res.status, message, remaining };
  }
  if (res.status === 204) {
    return { ok: true, status: 204, data: [], remaining };
  }
  const text = await res.text();
  if (!text.trim()) {
    return { ok: true, status: res.status, data: [], remaining };
  }
  return { ok: true, status: res.status, data: JSON.parse(text), remaining };
}

async function syncProject(project) {
  const ownerRepo = normalizeRepo(project.repo || project.url);
  const syncedAt = new Date().toISOString();

  if (!ownerRepo) {
    return {
      ...project,
      githubRepo: null,
      status: "invalid_repo",
      error: "Could not parse owner/repo",
      syncedAt,
      stats: null,
      issues: [],
      pullRequests: [],
      assignedCoders: [],
      contributors: [],
    };
  }

  const repoRes = await ghGet(`/repos/${ownerRepo}`);
  if (!repoRes.ok) {
    return {
      ...project,
      githubRepo: ownerRepo,
      status: repoRes.status === 404 ? "not_found" : "error",
      error: `GitHub API ${repoRes.status}: ${repoRes.message}`,
      syncedAt,
      stats: null,
      issues: [],
      pullRequests: [],
      assignedCoders: [],
      contributors: [],
    };
  }

  const r = repoRes.data;
  const [issuesRes, prsRes, contribRes] = await Promise.all([
    ghGet(`/repos/${ownerRepo}/issues?state=open&per_page=${MAX_ITEMS}&sort=updated`),
    ghGet(`/repos/${ownerRepo}/pulls?state=open&per_page=${MAX_ITEMS}&sort=updated`),
    ghGet(`/repos/${ownerRepo}/contributors?per_page=15`),
  ]);

  // GitHub's /issues endpoint includes PRs; keep only true issues here.
  const issues =
    issuesRes.ok && Array.isArray(issuesRes.data)
      ? issuesRes.data
          .filter((item) => !item.pull_request)
          .map((item) => ({
            number: item.number,
            title: item.title,
            url: item.html_url,
            author: item.user?.login ?? null,
            labels: (item.labels || []).map((l) => (typeof l === "string" ? l : l.name)),
            assignees: (item.assignees || []).map((a) => ({
              login: a.login,
              avatarUrl: a.avatar_url,
              profileUrl: a.html_url,
            })),
            comments: item.comments ?? 0,
            createdAt: item.created_at,
            updatedAt: item.updated_at,
          }))
      : [];

  const pullRequests =
    prsRes.ok && Array.isArray(prsRes.data)
      ? prsRes.data.map((pr) => ({
          number: pr.number,
          title: pr.title,
          url: pr.html_url,
          author: pr.user?.login ?? null,
          draft: Boolean(pr.draft),
          labels: (pr.labels || []).map((l) => (typeof l === "string" ? l : l.name)),
          assignees: (pr.assignees || []).map((a) => ({
            login: a.login,
            avatarUrl: a.avatar_url,
            profileUrl: a.html_url,
          })),
          createdAt: pr.created_at,
          updatedAt: pr.updated_at,
        }))
      : [];

  const contributors = contribRes.ok && Array.isArray(contribRes.data)
    ? contribRes.data.map((c) => ({
        login: c.login,
        avatarUrl: c.avatar_url,
        profileUrl: c.html_url,
        contributions: c.contributions ?? 0,
      }))
    : [];

  const assignedMap = new Map();
  for (const item of [...issues, ...pullRequests]) {
    for (const a of item.assignees) {
      if (!assignedMap.has(a.login)) assignedMap.set(a.login, a);
    }
  }

  const goodFirstIssueCount = issues.filter((item) =>
    item.labels.some((label) => /good[\s_-]*first[\s_-]*issue/i.test(label)),
  ).length;

  return {
    ...project,
    githubRepo: ownerRepo,
    status: "ok",
    error: null,
    syncedAt,
    stats: {
      description: r.description ?? null,
      language: r.language ?? null,
      stars: r.stargazers_count ?? 0,
      forks: r.forks_count ?? 0,
      openIssuesAndPrs: r.open_issues_count ?? 0,
      openIssuesSampled: issues.length,
      openPrsSampled: pullRequests.length,
      goodFirstIssueCount,
      assignedCodersCount: assignedMap.size,
      contributorsCount: contributors.length,
      license: r.license?.spdx_id ?? null,
      defaultBranch: r.default_branch ?? null,
      archived: Boolean(r.archived),
      pushedAt: r.pushed_at ?? null,
      updatedAt: r.updated_at ?? null,
    },
    issues,
    pullRequests,
    assignedCoders: [...assignedMap.values()],
    contributors,
  };
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function buildReadme(summary, projects) {
  const rows = projects
    .slice(0, 120)
    .map((p) => {
      const repoLink = p.githubRepo
        ? `[\`${p.githubRepo}\`](https://github.com/${p.githubRepo})`
        : "N/A";
      if (p.status !== "ok") {
        return `| ${p.id} | ${p.name} | ${repoLink} | ${p.status} | - | - | - | - |`;
      }
      const s = p.stats;
      return `| ${p.id} | ${p.name} | ${repoLink} | ${s.language ?? "-"} | ${s.stars} | ${s.openIssuesSampled} | ${s.openPrsSampled} | ${s.assignedCodersCount} |`;
    })
    .join("\n");

  return `# ProjectHub Live Data Registry

This branch is **automatically updated by GitHub Actions** every 6 hours from [\`main:src/data/projects.json\`](https://github.com/Akash-C17/projecthub/blob/main/src/data/projects.json).

- **Last synced:** \`${summary.syncedAt}\`
- **Total projects:** ${summary.totalProjects} (${summary.syncedOk} synced, ${summary.failed} unavailable/errored)
- **Open issues tracked:** ${summary.totalOpenIssues}
- **Open PRs tracked:** ${summary.totalOpenPrs}
- **Unique assigned coders:** ${summary.uniqueAssignedCoders}
- **Unique contributors sampled:** ${summary.uniqueContributors}

## JSON Endpoints (Raw URLs)

- \`summary.json\` — Aggregate totals and sync timestamp
- \`projects.json\` — Summary array for all ${summary.totalProjects} projects
- \`projects/<id>.json\` — Full open issues, PRs, assignees, and top contributors for each project

## Project Status

| ID | Project | Repository | Lang | Stars | Issues | PRs | Assigned |
|---:|---|---|---|---:|---:|---:|---:|
${rows}
`;
}

async function main() {
  const raw = await fs.readFile(CATALOG_PATH, "utf8");
  const catalog = JSON.parse(raw);

  await fs.mkdir(path.join(OUT_DIR, "projects"), { recursive: true });
  const results = await mapWithConcurrency(catalog, CONCURRENCY, syncProject);

  const uniqueAssignees = new Set();
  const uniqueContributors = new Set();
  let syncedOk = 0;
  let failed = 0;
  let totalOpenIssues = 0;
  let totalOpenPrs = 0;
  let totalGoodFirstIssues = 0;

  const indexList = [];

  for (const item of results) {
    if (item.status === "ok") {
      syncedOk++;
      totalOpenIssues += item.issues.length;
      totalOpenPrs += item.pullRequests.length;
      totalGoodFirstIssues += item.stats?.goodFirstIssueCount ?? 0;
      for (const a of item.assignedCoders) uniqueAssignees.add(a.login);
      for (const c of item.contributors) uniqueContributors.add(c.login);
    } else {
      failed++;
    }

    await fs.writeFile(
      path.join(OUT_DIR, "projects", `${item.id}.json`),
      JSON.stringify(item, null, 2) + "\n",
      "utf8",
    );

    indexList.push({
      id: item.id,
      slug: item.slug,
      name: item.name,
      difficulty: item.difficulty,
      repo: item.repo,
      githubRepo: item.githubRepo,
      url: item.url,
      status: item.status,
      error: item.error,
      syncedAt: item.syncedAt,
      stats: item.stats,
      goodFirstIssueCount: item.stats?.goodFirstIssueCount ?? 0,
      assignedCoders: item.assignedCoders.map((a) => a.login),
      topContributors: item.contributors.slice(0, 5).map((c) => c.login),
    });
  }

  const summary = {
    syncedAt: new Date().toISOString(),
    totalProjects: results.length,
    syncedOk,
    failed,
    totalOpenIssues,
    totalOpenPrs,
    totalGoodFirstIssues,
    uniqueAssignedCoders: uniqueAssignees.size,
    uniqueContributors: uniqueContributors.size,
  };

  await fs.writeFile(
    path.join(OUT_DIR, "summary.json"),
    JSON.stringify(summary, null, 2) + "\n",
    "utf8",
  );
  await fs.writeFile(
    path.join(OUT_DIR, "projects.json"),
    JSON.stringify(indexList, null, 2) + "\n",
    "utf8",
  );
  await fs.writeFile(
    path.join(OUT_DIR, "README.md"),
    buildReadme(summary, results),
    "utf8",
  );

  console.log(
    `Synced ${results.length} projects (${syncedOk} ok, ${failed} unavailable) -> ${OUT_DIR}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
