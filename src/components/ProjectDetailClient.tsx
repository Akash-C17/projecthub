"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchGitHubClient } from "@/lib/github-client";
import { useStudentHubState } from "@/lib/student-store";
import type { GitHubHubResponse, ProjectItem, StudentProgressStatus } from "@/types/hub";

interface ProjectDetailClientProps {
  project: ProjectItem;
  ownerRepo: string | null;
}

const STATUS_OPTIONS: Array<{ value: StudentProgressStatus; label: string }> = [
  { value: "none", label: "Not Started" },
  { value: "saved", label: "Saved" },
  { value: "in_progress", label: "In Progress" },
  { value: "pr_submitted", label: "PR Submitted" },
];

export function ProjectDetailClient({
  project,
  ownerRepo,
}: ProjectDetailClientProps) {
  const { progressMap, setProjectStatus } = useStudentHubState();
  const currentStatus = progressMap[project.id] ?? "none";
  const [showFullReadme, setShowFullReadme] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [githubData, setGithubData] = useState<GitHubHubResponse>({
    mode: "unconfigured",
    stats: null,
    issues: [],
  });
  const [loading, setLoading] = useState(Boolean(ownerRepo));

  useEffect(() => {
    if (!ownerRepo) return;
    let cancelled = false;
    fetchGitHubClient(ownerRepo, { includeReadme: true })
      .then((data) => {
        if (!cancelled) setGithubData(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ownerRepo]);

  const stats = githubData.stats;
  const newIssueUrl = ownerRepo
    ? `https://github.com/${ownerRepo}/issues/new?title=${encodeURIComponent(
        `[MergeForge] Enhancement for ${project.name}`
      )}&body=${encodeURIComponent(
        `### Summary\nDescribe the improvement or bug fix you want to contribute.\n\n### Checklist\n- [ ] Tested locally\n- [ ] Ready for PR`
      )}`
    : project.url;

  const shareContribution = async () => {
    const text = `Contributing to #${String(project.id).padStart(2, "0")} ${project.name} (${project.difficulty}) via MergeForge — ${project.url}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/projects"
          className="text-xs font-bold text-zinc-950 underline decoration-lime-400 decoration-2 underline-offset-4 dark:text-white"
        >
          ← Back to All Projects
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void shareContribution()}
            className="rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-bold text-zinc-900 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white transition-colors"
          >
            {copiedShare ? "Copied Share Note!" : "Share Contribution"}
          </button>
          <label htmlFor="detail-progress-select" className="text-xs font-bold text-zinc-500">
            My Progress:
          </label>
          <select
            id="detail-progress-select"
            value={currentStatus}
            onChange={(e) =>
              setProjectStatus(project.id, e.target.value as StudentProgressStatus)
            }
            className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-900 focus:border-zinc-950 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Header Card */}
      <div className="mt-5 rounded-3xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-zinc-400">
                #{String(project.id).padStart(2, "0")}
              </span>
              <span className="rounded-full bg-zinc-950 px-3 py-0.5 text-xs font-bold text-white dark:bg-zinc-800">
                {project.difficulty}
              </span>
              {stats?.language && (
                <span className="rounded-full bg-lime-200 px-3 py-0.5 text-xs font-bold text-zinc-950">
                  {stats.language}
                </span>
              )}
              {stats?.license && (
                <span className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-0.5 text-xs font-semibold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {stats.license}
                </span>
              )}
            </div>

            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
              {project.name}
            </h1>
            <p className="mt-1 font-mono text-xs text-zinc-500 dark:text-zinc-400">{project.repo}</p>

            {stats?.description && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                {stats.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <a
              href={project.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-zinc-950 px-4 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors"
            >
              Open on GitHub ↗
            </a>
            <a
              href={newIssueUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-zinc-300 bg-white px-4 py-2.5 text-xs font-bold text-zinc-900 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white transition-colors"
            >
              Suggest Issue ↗
            </a>
            {ownerRepo && (
              <Link
                href={`/how-it-works?repo=${encodeURIComponent(ownerRepo)}`}
                className="rounded-full bg-lime-300 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
              >
                PR Guide →
              </Link>
            )}
          </div>
        </div>

        {/* Live Stats */}
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-5 dark:border-zinc-800 sm:grid-cols-4">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <div className="text-xl font-extrabold text-zinc-950 dark:text-white">
              {loading ? "..." : stats ? stats.stars.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">GitHub Stars</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <div className="text-xl font-extrabold text-zinc-950 dark:text-white">
              {loading ? "..." : stats ? stats.forks.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Forks</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <div className="text-xl font-extrabold text-zinc-950 dark:text-white">
              {loading ? "..." : stats ? stats.openIssues : "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Open Issues</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <div className="text-xl font-extrabold text-zinc-950 dark:text-white">
              {loading ? "..." : stats ? stats.contributors : "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Contributors</div>
          </div>
        </div>

        {githubData.notice && (
          <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-100 px-4 py-3 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            {githubData.notice}
          </div>
        )}
      </div>

      {/* Two-Column Content: Open Issues + Live README */}
      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                Open Issues ({githubData.issues.length})
              </h2>
              {ownerRepo && (
                <Link
                  href={`/issues?repo=${encodeURIComponent(ownerRepo)}`}
                  className="text-xs font-bold text-zinc-950 underline decoration-lime-400 decoration-2 underline-offset-4 dark:text-white"
                >
                  Full Issues Board →
                </Link>
              )}
            </div>

            {loading ? (
              <p className="mt-4 text-xs text-zinc-500">Loading open issues from GitHub...</p>
            ) : githubData.issues.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-5 text-center text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950">
                {githubData.mode === "live"
                  ? "No open issues found on this repository."
                  : "Live issues unavailable for this repository."}
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {githubData.issues.slice(0, 8).map((issue) => (
                  <div
                    key={issue.id}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-950 dark:text-lime-300">
                        #{issue.number}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        @{issue.author.login}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-zinc-950 dark:text-white">{issue.title}</p>
                    <div className="mt-2.5 flex gap-3">
                      <a
                        href={issue.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-zinc-950 hover:underline dark:text-zinc-200"
                      >
                        GitHub ↗
                      </a>
                      {ownerRepo && (
                        <Link
                          href={`/how-it-works?repo=${encodeURIComponent(ownerRepo)}&issue=${issue.number}`}
                          className="rounded-full bg-lime-200 px-2.5 py-0.5 text-xs font-bold text-zinc-950 hover:bg-lime-300"
                        >
                          PR Guide →
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-7">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">Live README Preview</h2>
              {githubData.readme && githubData.readme.length > 1500 && (
                <button
                  type="button"
                  onClick={() => setShowFullReadme((prev) => !prev)}
                  className="text-xs font-bold text-zinc-950 underline decoration-lime-400 decoration-2 underline-offset-4 dark:text-white"
                >
                  {showFullReadme ? "Collapse" : "Expand README"}
                </button>
              )}
            </div>

            {loading ? (
              <p className="mt-4 text-xs text-zinc-500">Fetching README.md from GitHub...</p>
            ) : githubData.readme ? (
              <pre
                className={`mt-4 overflow-x-auto whitespace-pre-wrap rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100 dark:border-zinc-800 ${
                  showFullReadme ? "" : "max-h-[420px] overflow-y-auto"
                }`}
              >
                {showFullReadme ? githubData.readme : githubData.readme.slice(0, 2200)}
              </pre>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-6 text-center text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950">
                README preview unavailable for this repository.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
