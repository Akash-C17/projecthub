import type { GitHubHubResponse, GitHubIssueItem } from "@/types/hub";

function buildHeaders(accept = "application/vnd.github+json"): HeadersInit {
  const headers: Record<string, string> = {
    Accept: accept,
    "User-Agent": "MergeForge-Hub",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

/**
 * Extracts a valid `owner/repo` string from values like
 * `DarkSoul26/bookstore-mern` or `safak/youtube/tree/quiz-app`.
 * Returns null for non-repo paths like `topics/...`.
 */
export function extractOwnerRepo(raw: string): string | null {
  const cleaned = raw.trim().replace(/^https?:\/\/github\.com\//i, "").split("#")[0];
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const [owner, repo] = parts;
  if (owner.toLowerCase() === "topics") return null;
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
  return `${owner}/${repo}`;
}

export async function getGitHubHubData(
  repoOverride?: string,
  options?: { includeReadme?: boolean }
): Promise<GitHubHubResponse> {
  const rawRepo = (repoOverride ?? process.env.GITHUB_REPO ?? "").trim();

  if (!rawRepo) {
    return {
      mode: "unconfigured",
      notice:
        "No GitHub repository is connected yet. Enter an owner/repo below (or click 'Find Issues' on any project) to load live issues from GitHub.",
      stats: null,
      issues: [],
    };
  }

  const repo = extractOwnerRepo(rawRepo);
  if (!repo) {
    return {
      mode: "error",
      notice: `"${rawRepo}" is not a direct GitHub owner/repo path. Enter a repository in owner/repo format.`,
      stats: null,
      issues: [],
    };
  }

  const headers = buildHeaders();

  try {
    const requests: Promise<Response>[] = [
      fetch(`https://api.github.com/repos/${repo}`, {
        headers,
        next: { revalidate: 1800 },
      }),
      fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=30`, {
        headers,
        next: { revalidate: 600 },
      }),
      fetch(`https://api.github.com/repos/${repo}/contributors?per_page=100`, {
        headers,
        next: { revalidate: 1800 },
      }),
    ];

    if (options?.includeReadme) {
      requests.push(
        fetch(`https://api.github.com/repos/${repo}/readme`, {
          headers: buildHeaders("application/vnd.github.raw"),
          next: { revalidate: 1800 },
        })
      );
    }

    const [repoRes, issuesRes, contribRes, readmeRes] = await Promise.all(requests);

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
      const text = await readmeRes.text();
      readme = text.slice(0, 6000);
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

    return {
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
  } catch {
    return {
      mode: "error",
      notice: `Could not reach the GitHub API for "${repo}".`,
      stats: null,
      issues: [],
    };
  }
}
