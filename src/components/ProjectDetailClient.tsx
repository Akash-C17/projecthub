"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getShowcaseJsonUrl, type ShowcaseEntry } from "@/components/ShowcaseGallery";
import {
  fetchDataProjectById,
  type DataBranchProjectDetail,
} from "@/lib/data-branch";
import { fetchGitHubClient } from "@/lib/github-client";
import { useStudentHubState } from "@/lib/student-store";
import type { GitHubHubResponse, ProjectItem, StudentProgressStatus } from "@/types/hub";

interface ProjectDetailClientProps {
  project: ProjectItem;
  ownerRepo: string | null;
  prevId?: number | null;
  nextId?: number | null;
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
  prevId = null,
  nextId = null,
}: ProjectDetailClientProps) {
  const { progressMap, setProjectStatus } = useStudentHubState();
  const currentStatus = progressMap[project.id] ?? "none";
  const [showFullReadme, setShowFullReadme] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [snapshot, setSnapshot] = useState<DataBranchProjectDetail | null>(null);
  const [showcaseEntry, setShowcaseEntry] = useState<ShowcaseEntry | null>(null);
  const [githubData, setGithubData] = useState<GitHubHubResponse>({
    mode: "unconfigured",
    stats: null,
    issues: [],
  });
  const [loading, setLoading] = useState(Boolean(ownerRepo));

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchDataProjectById(project.id),
      ownerRepo ? fetchGitHubClient(ownerRepo, { includeReadme: true }) : Promise.resolve(null),
      fetch(getShowcaseJsonUrl())
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
    ])
      .then(([snap, gh, showcaseList]) => {
        if (cancelled) return;
        if (snap) setSnapshot(snap);
        if (gh) setGithubData(gh);
        if (Array.isArray(showcaseList)) {
          const match = (showcaseList as ShowcaseEntry[]).find((s) => s.id === project.id);
          if (match) setShowcaseEntry(match);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [project.id, ownerRepo]);

  const snapStats = snapshot?.status === "ok" ? snapshot.stats : null;
  const stats = githubData.stats;

  const openIssuesCount = snapStats?.openIssuesSampled ?? stats?.openIssues;
  const contributorsCount = snapStats?.contributorsCount ?? stats?.contributors;
  const language = snapStats?.language ?? stats?.language;
  const license = snapStats?.license ?? stats?.license;
  const description = snapStats?.description ?? stats?.description ?? project.description;

  const folderSlug = `${String(project.id).padStart(2, "0")}-${project.slug}`;
  const hubFolderUrl = `https://github.com/Akash-C17/projecthub/tree/main/projects/${folderSlug}`;
  const claimProjectUrl = `https://github.com/Akash-C17/projecthub/issues/new?title=${encodeURIComponent(
    `[Claim] #${String(project.id).padStart(2, "0")} ${project.name} (projects/${folderSlug})`
  )}&body=${encodeURIComponent(
    `I would like to work on **#${String(project.id).padStart(2, "0")} ${project.name}** inside \`projects/${folderSlug}/\`.\n\nPlease assign this project to me!`
  )}`;

  const newIssueUrl = ownerRepo
    ? `https://github.com/${ownerRepo}/issues/new?title=${encodeURIComponent(
        `[MergeForge] Enhancement for ${project.name}`
      )}&body=${encodeURIComponent(
        `### Summary\nDescribe the improvement or bug fix you want to contribute.\n\n### Checklist\n- [ ] Commented to request assignment\n- [ ] Tested locally`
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

  const displayIssues = snapshot?.issues?.length
    ? snapshot.issues.slice(0, 8).map((i) => ({
        number: i.number,
        title: i.title,
        url: i.url,
        author: i.author ?? "contributor",
        assignees: i.assignees.map((a) => a.login),
      }))
    : githubData.issues.slice(0, 8).map((i) => ({
        number: i.number,
        title: i.title,
        url: i.htmlUrl,
        author: i.author.login,
        assignees: [] as string[],
      }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/projects"
            className="text-xs font-bold text-zinc-950 underline decoration-lime-400 decoration-2 underline-offset-4 dark:text-white"
          >
            ← Back to All Projects
          </Link>
          <div className="flex items-center gap-1.5">
            {prevId !== null && (
              <Link
                href={`/projects/${prevId}`}
                className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:border-zinc-950 hover:text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white transition-colors"
                title={`Previous project (#${String(prevId).padStart(2, "0")})`}
              >
                ← #{String(prevId).padStart(2, "0")}
              </Link>
            )}
            {nextId !== null && (
              <Link
                href={`/projects/${nextId}`}
                className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:border-zinc-950 hover:text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white transition-colors"
                title={`Next project (#${String(nextId).padStart(2, "0")})`}
              >
                #{String(nextId).padStart(2, "0")} →
              </Link>
            )}
          </div>
        </div>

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
              {language && (
                <span className="rounded-full bg-lime-200 px-3 py-0.5 text-xs font-bold text-zinc-950">
                  {language}
                </span>
              )}
              {license && (
                <span className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-0.5 text-xs font-semibold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {license}
                </span>
              )}
            </div>

            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
              {project.name}
            </h1>
            <p className="mt-1 font-mono text-xs text-zinc-500 dark:text-zinc-400">{project.repo}</p>

            {description && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                {description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <a
              href={hubFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-zinc-950 px-4 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors"
            >
              Hub Folder ↗
            </a>
            <a
              href={claimProjectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-lime-300 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
            >
              Claim to Build ↗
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
                className="rounded-full border border-zinc-300 bg-white px-4 py-2.5 text-xs font-bold text-zinc-900 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white transition-colors"
              >
                PR Guide →
              </Link>
            )}
          </div>
        </div>

        {/* Completed & Live Showcase Banner */}
        {showcaseEntry && (() => {
          const owners =
            showcaseEntry.owners && showcaseEntry.owners.length > 0
              ? showcaseEntry.owners
              : showcaseEntry.owner
                ? [showcaseEntry.owner]
                : [];
          return (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-lime-300 bg-lime-200/20 px-4 py-3 text-xs dark:border-lime-300/40 dark:bg-lime-300/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-lime-300 px-2.5 py-0.5 text-[10px] font-extrabold text-zinc-950">
                  Built &amp; Live
                </span>
                {owners.length > 0 && (
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {owners.length > 1 ? "Shared Owners: " : "Owned by "}
                    {owners.map((o, idx) => (
                      <span key={o.username}>
                        {idx > 0 && ", "}
                        {o.profileUrl ? (
                          <a
                            href={o.profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-extrabold text-zinc-950 underline decoration-lime-400 underline-offset-2 dark:text-lime-300"
                          >
                            @{o.username}
                          </a>
                        ) : (
                          <span className="font-extrabold">@{o.username}</span>
                        )}
                      </span>
                    ))}
                  </span>
                )}
              </div>
              {showcaseEntry.liveUrl && (
                <a
                  href={showcaseEntry.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full bg-zinc-950 px-3.5 py-1.5 font-bold text-white hover:bg-zinc-800 dark:bg-lime-300 dark:text-zinc-950 dark:hover:bg-lime-400 transition-colors"
                >
                  Open Live App ↗
                </a>
              )}
            </div>
          );
        })()}

        {/* Live Stats */}
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-5 dark:border-zinc-800">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <div className="text-xl font-extrabold text-zinc-950 dark:text-white">
              {loading && openIssuesCount === undefined ? "..." : openIssuesCount ?? "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Open Issues</div>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <div className="text-xl font-extrabold text-zinc-950 dark:text-white">
              {loading && contributorsCount === undefined ? "..." : contributorsCount ?? "—"}
            </div>
            <div className="text-[11px] font-semibold text-zinc-500">Contributors</div>
          </div>
        </div>

        {/* Assigned Coders & Contributors from Data Branch */}
        {snapshot && (snapshot.assignedCoders.length > 0 || snapshot.contributors.length > 0) && (
          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-zinc-100 pt-4 text-xs dark:border-zinc-800">
            {snapshot.assignedCoders.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-zinc-500">Assigned Coders:</span>
                {snapshot.assignedCoders.slice(0, 6).map((c) => (
                  <a
                    key={c.login}
                    href={c.profileUrl ?? `https://github.com/${c.login}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-lime-200 px-2.5 py-0.5 text-[11px] font-bold text-zinc-950 hover:bg-lime-300"
                  >
                    @{c.login}
                  </a>
                ))}
              </div>
            )}
            {snapshot.contributors.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-zinc-500">Top Contributors:</span>
                {snapshot.contributors.slice(0, 5).map((c) => (
                  <a
                    key={c.login}
                    href={c.profileUrl ?? `https://github.com/${c.login}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    @{c.login}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {githubData.notice && !snapStats && (
          <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-100 px-4 py-3 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            {githubData.notice}
          </div>
        )}
      </div>

      {/* Two-Column Content: Open Issues + PRs | Live README */}
      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <section className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">
                Open Issues ({displayIssues.length})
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
            <p className="mt-1 text-[11px] text-zinc-500">
              Comment on an issue on GitHub first to ask for assignment before coding.
            </p>

            {loading && displayIssues.length === 0 ? (
              <p className="mt-4 text-xs text-zinc-500">Loading open issues...</p>
            ) : displayIssues.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-5 text-center text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950">
                No open issues available for this repository.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {displayIssues.map((issue) => (
                  <div
                    key={issue.number}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-950 dark:text-lime-300">
                        #{issue.number}
                      </span>
                      {issue.assignees.length > 0 ? (
                        <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                          Assigned: {issue.assignees.map((a) => `@${a}`).join(", ")}
                        </span>
                      ) : (
                        <span className="rounded-full bg-lime-200 px-2 py-0.5 text-[10px] font-bold text-zinc-950">
                          Unassigned
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-bold text-zinc-950 dark:text-white">{issue.title}</p>
                    <div className="mt-2.5 flex gap-3">
                      <a
                        href={issue.url}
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
