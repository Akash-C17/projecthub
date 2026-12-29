/**
 * Fetches live metadata, open issues, open PRs, contributors, and claimed project
 * folders from the hub repository itself (`Akash-C17/projecthub`) and writes
 * `hub.json` to `--out` (default: `./data-out`).
 */

import fs from "node:fs/promises";
import path from "node:path";

const HUB_REPO = process.env.HUB_REPO || "Akash-C17/projecthub";
const TOKEN = process.env.GITHUB_TOKEN || "";
const outArgIndex = process.argv.indexOf("--out");
const OUT_DIR =
  outArgIndex !== -1 && process.argv[outArgIndex + 1]
    ? path.resolve(process.argv[outArgIndex + 1])
    : path.join(process.cwd(), "data-out");

function buildHeaders() {
  const h = {
    Accept: "application/vnd.github+json",
    "User-Agent": "mergeforge-hub-sync",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

async function ghGet(endpoint) {
  const res = await fetch(`https://api.github.com${endpoint}`, {
    headers: buildHeaders(),
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for ${endpoint}`);
  }
  return res.json();
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  const [repo, rawIssues, rawPulls, rawContributors] = await Promise.all([
    ghGet(`/repos/${HUB_REPO}`),
    ghGet(`/repos/${HUB_REPO}/issues?state=open&per_page=100`),
    ghGet(`/repos/${HUB_REPO}/pulls?state=open&per_page=50`),
    ghGet(`/repos/${HUB_REPO}/contributors?per_page=100`).catch(() => []),
  ]);

  const issues = (Array.isArray(rawIssues) ? rawIssues : [])
    .filter((i) => !i.pull_request)
    .map((i) => ({
      number: i.number,
      title: i.title,
      url: i.html_url,
      author: i.user?.login ?? null,
      labels: (i.labels || []).map((l) => l.name).filter(Boolean),
      assignees: (i.assignees || []).map((a) => ({
        login: a.login,
        avatarUrl: a.avatar_url,
        profileUrl: a.html_url,
      })),
      comments: i.comments ?? 0,
      createdAt: i.created_at,
      updatedAt: i.updated_at,
    }));

  const pullRequests = (Array.isArray(rawPulls) ? rawPulls : []).map((pr) => ({
    number: pr.number,
    title: pr.title,
    url: pr.html_url,
    author: pr.user?.login ?? null,
    draft: Boolean(pr.draft),
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
  }));

  const contributors = (Array.isArray(rawContributors) ? rawContributors : []).map(
    (c) => ({
      login: c.login,
      avatarUrl: c.avatar_url,
      profileUrl: c.html_url,
      contributions: c.contributions ?? 0,
    })
  );

  const hubSnapshot = {
    repo: HUB_REPO,
    syncedAt: new Date().toISOString(),
    stars: repo.stargazers_count ?? 0,
    forks: repo.forks_count ?? 0,
    openIssuesCount: issues.length,
    openPrsCount: pullRequests.length,
    contributorsCount: contributors.length,
    issues,
    pullRequests,
    contributors,
  };

  const outPath = path.join(OUT_DIR, "hub.json");
  await fs.writeFile(outPath, JSON.stringify(hubSnapshot, null, 2) + "\n", "utf8");
  console.log(
    `Synced ${HUB_REPO} -> ${outPath} (${issues.length} open issues, ${pullRequests.length} open PRs, ${contributors.length} contributors)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
