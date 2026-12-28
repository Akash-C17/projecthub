"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchDataProjectById, HUB_GITHUB_REPO } from "@/lib/data-branch";
import { fetchGitHubClient } from "@/lib/github-client";
import type { GitHubHubResponse, ProjectItem } from "@/types/hub";

interface CatalogOption {
  id: number;
  name: string;
  difficulty: ProjectItem["difficulty"];
  ownerRepo: string;
}

interface IssuesBoardProps {
  initialData: GitHubHubResponse;
  catalogOptions: CatalogOption[];
}

export function IssuesBoard({ initialData, catalogOptions }: IssuesBoardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlRepo = searchParams.get("repo") ?? "";
  const effectiveRepo = urlRepo || HUB_GITHUB_REPO;
  const [data, setData] = useState<GitHubHubResponse>(initialData);
  const [repoInput, setRepoInput] = useState(
    effectiveRepo || (initialData.mode === "live" && initialData.stats ? initialData.stats.repo : "")
  );
  const [loadingRepo, setLoadingRepo] = useState(false);
  const [labelFilter, setLabelFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [expandedIssueId, setExpandedIssueId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const activeRepo = data.mode === "live" && data.stats ? data.stats.repo : "";

  const groupedCatalog = useMemo(() => {
    return {
      Beginner: catalogOptions.filter((c) => c.difficulty === "Beginner"),
      Intermediate: catalogOptions.filter((c) => c.difficulty === "Intermediate"),
      Advanced: catalogOptions.filter((c) => c.difficulty === "Advanced"),
    };
  }, [catalogOptions]);

  const labels = useMemo(() => {
    const set = new Set<string>();
    for (const issue of data.issues) {
      for (const l of issue.labels) {
        set.add(l.name);
      }
    }
    return ["All", ...Array.from(set)];
  }, [data.issues]);

  const filteredIssues = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.issues.filter((issue) => {
      if (
        labelFilter !== "All" &&
        !issue.labels.some((l) => l.name.toLowerCase() === labelFilter.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        issue.title.toLowerCase().includes(q) ||
        issue.body.toLowerCase().includes(q) ||
        String(issue.number) === q.replace(/^#/, "")
      );
    });
  }, [data.issues, labelFilter, query]);

  const loadRepo = useCallback(
    async (targetRepo: string, updateUrl = true) => {
      const target = targetRepo.trim();
      setLoadingRepo(true);
      setRepoInput(target);
      setLabelFilter("All");
      setQuery("");
      setExpandedIssueId(null);

      if (updateUrl) {
        router.replace(target ? `/issues?repo=${encodeURIComponent(target)}` : "/issues", {
          scroll: false,
        });
      }

      try {
        if (!target) {
          setData({
            mode: "unconfigured",
            notice:
              "No GitHub repository is connected yet. Select a project or enter an owner/repo above to load live issues.",
            stats: null,
            issues: [],
          });
        } else {
          const matchedCatalog = catalogOptions.find(
            (c) => c.ownerRepo.toLowerCase() === target.toLowerCase()
          );
          const snap = matchedCatalog ? await fetchDataProjectById(matchedCatalog.id) : null;
          if (snap && snap.status === "ok" && snap.stats) {
            setData({
              mode: "live",
              stats: {
                repo: snap.githubRepo ?? target,
                stars: snap.stats.stars,
                forks: snap.stats.forks,
                openIssues: snap.issues.length,
                contributors: snap.stats.contributorsCount,
              },
              issues: snap.issues.map((i, idx) => ({
                id: i.number * 1000 + idx,
                number: i.number,
                title: i.title,
                body:
                  i.assignees.length > 0
                    ? `Assigned to: ${i.assignees.map((a) => `@${a.login}`).join(", ")}`
                    : "Unassigned — comment on GitHub to ask for assignment before coding.",
                state: "open",
                htmlUrl: i.url,
                createdAt: i.createdAt,
                comments: i.comments,
                author: { login: i.author ?? "contributor" },
                labels: i.labels.map((name) => ({ name, color: "2563eb" })),
              })),
            });
          } else {
            const json = await fetchGitHubClient(target);
            setData(json);
          }
        }
      } finally {
        setLoadingRepo(false);
      }
    },
    [catalogOptions, router]
  );

  useEffect(() => {
    let cancelled = false;
    const target = effectiveRepo.trim();
    if (!target) return;
    const matchedCatalog = catalogOptions.find(
      (c) => c.ownerRepo.toLowerCase() === target.toLowerCase()
    );
    const run = async () => {
      const snap = matchedCatalog ? await fetchDataProjectById(matchedCatalog.id) : null;
      if (cancelled) return;
      if (snap && snap.status === "ok" && snap.stats) {
        setData({
          mode: "live",
          stats: {
            repo: snap.githubRepo ?? target,
            stars: snap.stats.stars,
            forks: snap.stats.forks,
            openIssues: snap.issues.length,
            contributors: snap.stats.contributorsCount,
          },
          issues: snap.issues.map((i, idx) => ({
            id: i.number * 1000 + idx,
            number: i.number,
            title: i.title,
            body:
              i.assignees.length > 0
                ? `Assigned to: ${i.assignees.map((a) => `@${a.login}`).join(", ")}`
                : "Unassigned — comment on GitHub to ask for assignment before coding.",
            state: "open",
            htmlUrl: i.url,
            createdAt: i.createdAt,
            comments: i.comments,
            author: { login: i.author ?? "contributor" },
            labels: i.labels.map((name) => ({ name, color: "2563eb" })),
          })),
        });
        return;
      }
      const json = await fetchGitHubClient(target);
      if (!cancelled) setData(json);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [effectiveRepo, catalogOptions]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadRepo(repoInput);
  };

  const copyCommands = async (issueId: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(issueId);
      setTimeout(() => setCopiedId((prev) => (prev === issueId ? null : prev)), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const prGuideHref = activeRepo
    ? `/how-it-works?repo=${encodeURIComponent(activeRepo)}`
    : "/how-it-works";

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
              data.mode === "live"
                ? "bg-lime-200 text-zinc-950"
                : "border border-zinc-200 bg-zinc-100 text-zinc-700"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                data.mode === "live" ? "bg-zinc-950" : "bg-zinc-400"
              }`}
            />
            {data.mode === "live" && data.stats
              ? `Live GitHub Repo: ${data.stats.repo}`
              : "No Repository Connected"}
          </span>
          <h1 className="mt-2.5 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
            Open Issues Ready for Pull Requests
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Pick any of the {catalogOptions.length} catalog projects or enter a public GitHub{" "}
            <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs dark:bg-zinc-800">owner/repo</code>{" "}
            to inspect live open issues and start a PR.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start">
          <Link
            href="/projects"
            className="rounded-full border border-zinc-200 bg-white px-4 py-2 text-xs font-bold text-zinc-700 hover:border-zinc-950 hover:text-zinc-950 transition-colors"
          >
            ← All Projects
          </Link>
          <a
            href={`https://github.com/${HUB_GITHUB_REPO}/issues/new/choose`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-zinc-950 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors"
          >
            + Raise Issue ↗
          </a>
          <Link
            href={prGuideHref}
            className="rounded-full bg-lime-300 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
          >
            Read PR Guide →
          </Link>
        </div>
      </div>

      {/* Project Picker + Repo Switcher + Live Stats */}
      <div className="mt-6 space-y-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="catalog-project-select"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-zinc-600"
            >
              1. Pick from {catalogOptions.length} Catalog Projects
            </label>
            <select
              id="catalog-project-select"
              value={
                catalogOptions.some((c) => c.ownerRepo === repoInput) ? repoInput : ""
              }
              onChange={(e) => {
                if (e.target.value) void loadRepo(e.target.value);
              }}
              className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-900 focus:border-zinc-950 focus:outline-none focus:ring-2 focus:ring-lime-300"
            >
              <option value="">-- Select a project ({catalogOptions.length}) --</option>
              {(["Beginner", "Intermediate", "Advanced"] as const).map((tier) => (
                <optgroup key={tier} label={`${tier} (${groupedCatalog[tier].length})`}>
                  {groupedCatalog[tier].map((item) => (
                    <option key={item.id} value={item.ownerRepo}>
                      #{String(item.id).padStart(2, "0")} {item.name} ({item.ownerRepo})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <form onSubmit={handleSubmit} className="lg:col-span-7">
            <label
              htmlFor="github-repo-input"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-zinc-600"
            >
              2. Or Enter Any GitHub owner/repo
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="github-repo-input"
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo (e.g. gothinkster/realworld)"
                className="flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 font-mono text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none focus:ring-2 focus:ring-lime-300"
              />
              <button
                type="submit"
                disabled={loadingRepo}
                className="rounded-full bg-zinc-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors"
              >
                {loadingRepo ? "Fetching..." : "Load GitHub Issues"}
              </button>
            </div>
          </form>
        </div>

        <div className="grid grid-cols-3 gap-3 border-t border-zinc-200/80 pt-4 text-center sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-2.5">
            <div className="text-lg font-extrabold text-zinc-950">
              {data.stats ? data.stats.openIssues : "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Open Issues</div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-2.5">
            <div className="text-lg font-extrabold text-zinc-950">
              {data.stats ? data.stats.stars.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Stars</div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-2.5">
            <div className="text-lg font-extrabold text-zinc-950">
              {data.stats ? data.stats.forks.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Forks</div>
          </div>
          <div className="col-span-3 rounded-xl border border-zinc-200 bg-white p-2.5 sm:col-span-1">
            <div className="text-lg font-extrabold text-zinc-950">
              {data.stats ? data.stats.contributors : "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Contributors</div>
          </div>
        </div>
      </div>

      {data.notice && (
        <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-100 px-4 py-3 text-xs font-medium text-zinc-800">
          {data.notice}
        </div>
      )}

      {/* Filters (shown when live issues are loaded) */}
      {data.issues.length > 0 && (
        <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <select
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
            aria-label="Filter by issue label"
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 focus:border-zinc-950 focus:outline-none"
          >
            {labels.map((label) => (
              <option key={label} value={label}>
                Label: {label}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title or #issue..."
            aria-label="Search open issues"
            className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none sm:w-72"
          />
        </div>
      )}

      {/* Issues List */}
      <div className="mt-6 space-y-4">
        {data.mode !== "live" ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-10 text-center">
            <p className="text-base font-bold text-zinc-900">
              Select a project or enter a GitHub repository above
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              All {catalogOptions.length} catalog projects are available in the dropdown above, or you can enter any public{" "}
              <code className="font-mono text-xs">owner/repo</code>.
            </p>
          </div>
        ) : filteredIssues.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-10 text-center">
            <p className="text-base font-bold text-zinc-900">
              {data.issues.length === 0
                ? `No open issues found on ${data.stats?.repo}`
                : "No open issues match your filters"}
            </p>
            {data.issues.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setLabelFilter("All");
                  setQuery("");
                }}
                className="mt-3 rounded-full bg-lime-300 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-lime-400"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          filteredIssues.map((issue) => {
            const expanded = expandedIssueId === issue.id;
            const branchName = `fix/issue-${issue.number}`;
            const repoSlug = activeRepo.split("/")[1] ?? "repo";
            const cmdBlock = `git clone https://github.com/${activeRepo}.git
cd ${repoSlug}
git checkout -b ${branchName}
# Make your changes & test locally
git add .
git commit -m "fix: resolve #${issue.number}"
git push origin ${branchName}`;

            return (
              <article
                key={issue.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5 transition-all hover:border-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-lime-300"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-950">
                        #{issue.number}
                      </span>
                      {issue.labels.map((label) => (
                        <span
                          key={label.name}
                          className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700"
                        >
                          {label.name}
                        </span>
                      ))}
                    </div>

                    <h2 className="text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white">
                      {issue.title}
                    </h2>
                    {issue.body && (
                      <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{issue.body}</p>
                    )}
                    <p className="text-xs text-zinc-400">
                      Opened by{" "}
                      <span className="font-semibold text-zinc-700">@{issue.author.login}</span> •{" "}
                      {issue.comments} comments
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
                    <a
                      href={issue.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-zinc-950 px-4 py-2 text-center text-xs font-bold text-white hover:bg-zinc-800 transition-colors"
                    >
                      Open on GitHub ↗
                    </a>
                    <button
                      type="button"
                      onClick={() => setExpandedIssueId(expanded ? null : issue.id)}
                      className="rounded-full bg-lime-300 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
                    >
                      {expanded ? "Hide PR Steps" : "PR Quick Steps"}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-700">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-zinc-950">
                        Quick PR Workflow for {activeRepo} #{issue.number}:
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void copyCommands(issue.id, cmdBlock)}
                          className="rounded-full border border-zinc-300 bg-white px-3 py-1 text-[11px] font-bold text-zinc-800 hover:border-zinc-950"
                        >
                          {copiedId === issue.id ? "Copied!" : "Copy Commands"}
                        </button>
                        <Link
                          href={`/how-it-works?repo=${encodeURIComponent(activeRepo)}&issue=${issue.number}`}
                          className="rounded-full bg-lime-300 px-3 py-1 text-[11px] font-bold text-zinc-950 hover:bg-lime-400"
                        >
                          Full Guide →
                        </Link>
                      </div>
                    </div>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-zinc-950 p-3 font-mono text-[11px] text-zinc-100">
                      {cmdBlock}
                    </pre>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
