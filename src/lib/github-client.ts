"use client";

import type { GitHubHubResponse, GitHubIssueItem } from "@/types/hub";

const CACHE_PREFIX = "mf_gh_cache_v1_";
const CACHE_TTL_MS = 10 * 60 * 1000;

export function extractOwnerRepoClient(raw: string): string | null {
  const cleaned = raw.trim().replace(/^https?:\/\/github\.com\//i, "").split("#")[0];
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const [owner, repo] = parts;
  if (owner.toLowerCase() === "topics") return null;
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
  return `${owner}/${repo}`;
}

export async function fetchGitHubClient(
  rawRepo: string,
  options?: { includeReadme?: boolean }
): Promise<GitHubHubResponse> {
  const repo = extractOwnerRepoClient(rawRepo);
  if (!repo) {
    return {
      mode: "error",
      notice: `"${rawRepo}" is not a direct GitHub owner/repo path.`,
      stats: null,
      issues: [],
    };
  }

  const cacheKey = `${CACHE_PREFIX}${repo}_${options?.includeReadme ? "rm" : "base"}`;
  try {
    const cachedRaw = window.sessionStorage.getItem(cacheKey);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw) as { ts: number; data: GitHubHubResponse };
      if (Date.now() - cached.ts < CACHE_TTL_MS) {
        return cached.data;
      }
    }
  } catch {
    // Ignore storage errors
  }

  const headers: HeadersInit = { Accept: "application/vnd.github+json" };

  try {
    const reqs: Promise<Response>[] = [
      fetch(`https://api.github.com/repos/${repo}`, { headers }),
      fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=30`, { headers }),
      fetch(`https://api.github.com/repos/${repo}/contributors?per_page=100`, { headers }),
    ];

    if (options?.includeReadme) {
      reqs.push(
        fetch(`https://api.github.com/repos/${repo}/readme`, {
          headers: { Accept: "application/vnd.github.raw" },
        })
      );
    }

    const [repoRes, issuesRes, contribRes, readmeRes] = await Promise.all(reqs);

    if (!repoRes.ok || !issuesRes.ok) {
      return {
        mode: "error",
        notice: `GitHub API returned ${repoRes.status}/${issuesRes.status} for "${repo}".`,
        stats: null,
        issues: [],
      };
    }

    const repoJson = await repoRes.json();
    const rawIssues = (await issuesRes.json()) as Array<{
      id: number;
      number: number;
      title: string;
      body?: string | null;
      state: "open" | "closed";
      html_url: string;
      created_at: string;
      comments: number;
      pull_request?: unknown;
      user?: { login?: string; avatar_url?: string };
      labels?: Array<{ name?: string; color?: string }>;
    }>;

    const contribJson = contribRes.ok ? await contribRes.json() : [];
    const contributorsCount = Array.isArray(contribJson) ? contribJson.length : 0;

    let readme: string | null = null;
    if (readmeRes && readmeRes.ok) {
      readme = (await readmeRes.text()).slice(0, 6000);
    }

    const issues: GitHubIssueItem[] = rawIssues
      .filter((item) => !item.pull_request)
      .map((item) => ({
        id: item.id,
        number: item.number,
        title: item.title,
        body: (item.body ?? "").slice(0, 260),
        state: item.state,
        htmlUrl: item.html_url,
        createdAt: item.created_at,
        comments: item.comments,
        author: {
          login: item.user?.login ?? "unknown",
          avatarUrl: item.user?.avatar_url,
        },
        labels: (item.labels ?? []).map((l) => ({
          name: l.name ?? "issue",
          color: l.color ?? "2563eb",
        })),
      }));

    const result: GitHubHubResponse = {
      mode: "live",
      stats: {
        repo,
        stars: repoJson.stargazers_count ?? 0,
        forks: repoJson.forks_count ?? 0,
        openIssues: issues.length,
        contributors: contributorsCount,
        description: repoJson.description ?? undefined,
        language: repoJson.language ?? undefined,
        license: repoJson.license?.spdx_id ?? undefined,
        pushedAt: repoJson.pushed_at ?? undefined,
        defaultBranch: repoJson.default_branch ?? undefined,
      },
      issues,
      readme,
    };

    try {
      window.sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: result }));
    } catch {
      // Ignore quota errors
    }

    return result;
  } catch {
    return {
      mode: "error",
      notice: `Could not reach the GitHub API for "${repo}".`,
      stats: null,
      issues: [],
    };
  }
}
