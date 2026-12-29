"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fetchDataProjects, type DataBranchProjectDetail } from "@/lib/data-branch";
import { extractOwnerRepoClient } from "@/lib/github-client";
import { useStudentHubState } from "@/lib/student-store";
import type { DifficultyLevel, ProjectItem, StudentProgressStatus } from "@/types/hub";

interface ProjectsExplorerProps {
  projects: ProjectItem[];
  catalogSource?: "github" | "local";
  catalogRepo?: string;
}

const DIFFICULTIES: Array<"All" | DifficultyLevel | "Tracked"> = [
  "All",
  "Beginner",
  "Intermediate",
  "Advanced",
  "Tracked",
];

const DIFFICULTY_STYLES: Record<DifficultyLevel, string> = {
  Beginner: "bg-zinc-100 text-zinc-800 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700",
  Intermediate: "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100",
  Advanced: "bg-lime-200 text-zinc-950 border-lime-300",
};

const STATUS_BADGE: Record<Exclude<StudentProgressStatus, "none">, { label: string; cls: string }> = {
  saved: { label: "Saved", cls: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200" },
  in_progress: { label: "In Progress", cls: "bg-zinc-900 text-lime-300 dark:bg-zinc-800" },
  pr_submitted: { label: "PR Submitted", cls: "bg-lime-300 text-zinc-950" },
};

export function ProjectsExplorer({
  projects,
  catalogSource = "local",
  catalogRepo,
}: ProjectsExplorerProps) {
  const { progressMap, customProjects, trackedCount, setProjectStatus } =
    useStudentHubState();
  const [difficulty, setDifficulty] = useState<"All" | DifficultyLevel | "Tracked">("All");
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [visibleCount, setVisibleCount] = useState(12);
  const [syncedMap, setSyncedMap] = useState<Record<number, DataBranchProjectDetail>>({});

  useEffect(() => {
    let cancelled = false;
    fetchDataProjects().then((list) => {
      if (cancelled || !list) return;
      const map: Record<number, DataBranchProjectDetail> = {};
      for (const item of list) {
        map[item.id] = item;
      }
      setSyncedMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const allProjects = useMemo(
    () => [...customProjects, ...projects],
    [customProjects, projects]
  );

  const counts = useMemo(() => {
    return {
      All: allProjects.length,
      Beginner: allProjects.filter((p) => p.difficulty === "Beginner").length,
      Intermediate: allProjects.filter((p) => p.difficulty === "Intermediate").length,
      Advanced: allProjects.filter((p) => p.difficulty === "Advanced").length,
      Tracked: trackedCount,
    };
  }, [allProjects, trackedCount]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allProjects.filter((p) => {
      if (difficulty === "Tracked") {
        if (!progressMap[p.id]) return false;
      } else if (difficulty !== "All" && p.difficulty !== difficulty) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.repo.toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q) ||
        String(p.id) === q.replace(/^#/, "")
      );
    });
  }, [allProjects, difficulty, query, progressMap]);

  const displayed = viewMode === "table" ? filtered : filtered.slice(0, visibleCount);
  const hasMore = viewMode === "grid" && visibleCount < filtered.length;

  const resetFilters = () => {
    setDifficulty("All");
    setQuery("");
    setVisibleCount(12);
  };

  return (
    <section id="projects" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-lime-200 px-3 py-1 text-xs font-bold uppercase tracking-wider text-zinc-950">
              {allProjects.length} Curated Projects
            </span>
            {catalogSource === "github" && catalogRepo && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-800">
                Synced from GitHub: {catalogRepo}
              </span>
            )}
          </div>
          <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-3xl">
            Explore Projects &amp; Track Progress
          </h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Browse all {counts.Beginner} Beginner, {counts.Intermediate} Intermediate, and{" "}
            {counts.Advanced} Advanced repositories. Open Live Details or track your PR status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <Link
            href="/submit"
            className="rounded-full border border-zinc-300 bg-white px-3.5 py-2 text-xs font-bold text-zinc-900 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:border-zinc-500 transition-colors"
          >
            + Submit Repo
          </Link>
          <div className="flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "grid"
                  ? "bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-white"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              Card Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "table"
                  ? "bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-white"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              All-{allProjects.length} Table
            </button>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Difficulty filter">
            {DIFFICULTIES.map((level) => {
              const active = difficulty === level;
              return (
                <button
                  key={level}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setDifficulty(level);
                    setVisibleCount(12);
                  }}
                  className={`rounded-full px-3.5 py-2 text-xs font-bold transition-all ${
                    active
                      ? level === "Tracked"
                        ? "bg-lime-300 text-zinc-950"
                        : "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                      : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white"
                  }`}
                >
                  {level === "Tracked" ? `My Tracked (${counts.Tracked})` : `${level} (${counts[level]})`}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80">
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(12);
              }}
              placeholder="Search name, description, #number, or repo..."
              aria-label="Search projects"
              className="w-full rounded-full border border-zinc-300 bg-white py-2.5 pl-4 pr-10 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none focus:ring-2 focus:ring-lime-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-lime-300"
            />
            <svg
              className="pointer-events-none absolute right-3.5 top-3 h-4 w-4 text-zinc-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
            </svg>
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="mt-4 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <p>
          Showing <span className="font-bold text-zinc-950 dark:text-white">{displayed.length}</span> of{" "}
          <span className="font-bold text-zinc-950 dark:text-white">{filtered.length}</span> matching projects
        </p>
        {(difficulty !== "All" || query.trim() !== "") && (
          <button
            type="button"
            onClick={resetFilters}
            className="font-bold text-zinc-950 underline decoration-lime-400 decoration-2 underline-offset-4 dark:text-white"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/60">
          <p className="text-base font-bold text-zinc-900 dark:text-white">
            {difficulty === "Tracked" && trackedCount === 0
              ? "You haven't tracked any projects yet"
              : "No projects match your filters"}
          </p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {difficulty === "Tracked" && trackedCount === 0
              ? "Use the status dropdown on any project card to save or mark it In Progress."
              : "Try clearing your search query or switching difficulty levels."}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-full bg-lime-300 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-lime-400"
          >
            Show All Projects
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {displayed.map((project) => {
              const ownerRepo = extractOwnerRepoClient(project.repo);
              const status = progressMap[project.id] ?? "none";
              const isCustom = project.id > 100;
              const folderSlug = `${String(project.id).padStart(2, "0")}-${project.slug}`;
              const hubFolderUrl = `https://github.com/Akash-C17/projecthub/tree/main/projects/${folderSlug}`;
              const synced = syncedMap[project.id];
              const hasAssigned = (synced?.assignedCoders?.length ?? 0) > 0;

              return (
                <article
                  key={project.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-zinc-950 hover:shadow-md hover:shadow-zinc-950/5 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-lime-300"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-400">
                        #{String(project.id).padStart(2, "0")}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {status !== "none" && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[status].cls}`}
                          >
                            {STATUS_BADGE[status].label}
                          </span>
                        )}
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                            DIFFICULTY_STYLES[project.difficulty]
                          }`}
                        >
                          {project.difficulty}
                        </span>
                      </div>
                    </div>

                    <h3 className="mt-3 text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white">
                      {project.name}
                    </h3>

                    <p className="mt-1 truncate font-mono text-xs text-zinc-500 dark:text-zinc-400" title={project.repo}>
                      {project.repo}
                    </p>

                    {project.description && (
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {project.description}
                      </p>
                    )}

                    {synced?.status === "ok" && synced.stats ? (
                      <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold">
                        {synced.stats.language && (
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                            {synced.stats.language}
                          </span>
                        )}
                        <span className="rounded-full bg-lime-200/80 px-2 py-0.5 text-zinc-950">
                          ★ {synced.stats.stars.toLocaleString()}
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          {synced.stats.openIssuesSampled} issues
                        </span>
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          {hasAssigned ? `${synced.assignedCoders.length} assigned` : "Open to Claim"}
                        </span>
                      </div>
                    ) : !isCustom ? (
                      <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold">
                        <span className="rounded-full bg-lime-200/80 px-2 py-0.5 text-zinc-950">
                          Starter Folder Ready
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-4 space-y-2.5 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`status-${project.id}`}
                        className="text-[11px] font-semibold text-zinc-500"
                      >
                        Progress:
                      </label>
                      <select
                        id={`status-${project.id}`}
                        value={status}
                        onChange={(e) =>
                          setProjectStatus(
                            project.id,
                            e.target.value as StudentProgressStatus
                          )
                        }
                        className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-800 focus:border-zinc-950 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-lime-300"
                      >
                        <option value="none">Not Started</option>
                        <option value="saved">Saved</option>
                        <option value="in_progress">In Progress</option>
                        <option value="pr_submitted">PR Submitted</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isCustom && (
                        <Link
                          href={`/projects/${project.id}`}
                          className="flex-1 rounded-full bg-zinc-950 px-3 py-2 text-center text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors"
                        >
                          Live Details
                        </Link>
                      )}
                      {ownerRepo && (
                        <Link
                          href={`/issues?repo=${encodeURIComponent(ownerRepo)}`}
                          className="flex-1 rounded-full bg-lime-300 px-3 py-2 text-center text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
                        >
                          Find Issues
                        </Link>
                      )}
                      {!isCustom && (
                        <a
                          href={hubFolderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-full border border-zinc-200 bg-white px-3 py-2 text-center text-xs font-bold text-zinc-700 hover:border-zinc-950 hover:text-zinc-950 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-zinc-500 dark:hover:text-white transition-colors"
                          title="Open starter folder in Akash-C17/projecthub"
                        >
                          Folder ↗
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 12)}
                className="rounded-full bg-lime-300 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
              >
                Load 12 More ({filtered.length - visibleCount} left)
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filtered.length)}
                className="rounded-full border border-zinc-300 bg-white px-5 py-2.5 text-sm font-bold text-zinc-950 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:border-zinc-500 transition-colors"
              >
                Show All {filtered.length} Projects
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="min-w-full divide-y divide-zinc-200 text-left text-sm dark:divide-zinc-800">
            <thead className="bg-zinc-950 text-xs font-bold uppercase tracking-wider text-white">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Project Name</th>
                <th className="px-4 py-3">Difficulty</th>
                <th className="px-4 py-3">GitHub Repository</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {displayed.map((project) => {
                const ownerRepo = extractOwnerRepoClient(project.repo);
                return (
                  <tr key={project.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-zinc-500 dark:text-zinc-400">
                      {project.id}
                    </td>
                    <td className="px-4 py-3 font-semibold text-zinc-950 dark:text-white">
                      {project.name}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          DIFFICULTY_STYLES[project.difficulty]
                        }`}
                      >
                        {project.difficulty}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                      {project.repo}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {project.id <= 100 && (
                        <Link
                          href={`/projects/${project.id}`}
                          className="mr-3 text-xs font-bold text-zinc-950 hover:underline dark:text-white"
                        >
                          Details
                        </Link>
                      )}
                      {ownerRepo && (
                        <Link
                          href={`/issues?repo=${encodeURIComponent(ownerRepo)}`}
                          className="mr-3 rounded-full bg-lime-200 px-2.5 py-0.5 text-xs font-bold text-zinc-950 hover:bg-lime-300"
                        >
                          Issues
                        </Link>
                      )}
                      <a
                        href={project.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-zinc-500 hover:text-zinc-950 hover:underline dark:text-zinc-400 dark:hover:text-white"
                      >
                        Repo ↗
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
