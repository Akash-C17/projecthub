"use client";

import Link from "next/link";
import { useState } from "react";
import { fetchGitHubClient } from "@/lib/github-client";
import { useStudentHubState } from "@/lib/student-store";
import type { DifficultyLevel, GitHubHubResponse } from "@/types/hub";

interface SubmitFormProps {
  hubRepo?: string;
  nextId?: number;
}

export function SubmitForm({ hubRepo = "", nextId = 100 }: SubmitFormProps) {
  const { addCustomProject } = useStudentHubState();
  const [repoInput, setRepoInput] = useState("");
  const [projectName, setProjectName] = useState("");
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("Beginner");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<GitHubHubResponse | null>(null);
  const [addedSuccess, setAddedSuccess] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const [issueTitle, setIssueTitle] = useState("");
  const [issueBody, setIssueBody] = useState("");

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim()) return;
    setVerifying(true);
    setAddedSuccess(null);
    try {
      const json = await fetchGitHubClient(repoInput.trim());
      setVerifyResult(json);
      if (json.mode === "live" && json.stats && !projectName.trim()) {
        setProjectName(json.stats.repo.split("/")[1] ?? json.stats.repo);
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleAddToHub = () => {
    if (!verifyResult || verifyResult.mode !== "live" || !verifyResult.stats) return;
    const repo = verifyResult.stats.repo;
    const name = projectName.trim() || repo.split("/")[1] || repo;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    addCustomProject({
      slug,
      difficulty,
      name,
      repo,
      url: `https://github.com/${repo}`,
    });
    setAddedSuccess(`Added "${name}" (${repo}) to your local Hub catalog.`);
  };

  const verifiedRepo =
    verifyResult?.mode === "live" && verifyResult.stats ? verifyResult.stats.repo : null;

  const displayName =
    projectName.trim() || (verifiedRepo ? verifiedRepo.split("/")[1] : "") || "new-project";
  const slug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const projectJsonSnippet = verifiedRepo
    ? JSON.stringify(
        {
          id: nextId,
          slug,
          difficulty,
          name: displayName,
          repo: verifiedRepo,
          url: `https://github.com/${verifiedRepo}`,
        },
        null,
        2
      )
    : "";

  const copyJson = async () => {
    if (!projectJsonSnippet) return;
    try {
      await navigator.clipboard.writeText(projectJsonSnippet);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const hubTargetRepo = hubRepo || verifiedRepo;
  const proposeProjectUrl =
    hubTargetRepo && verifiedRepo
      ? `https://github.com/${hubTargetRepo}/issues/new?title=${encodeURIComponent(
          `[New Project] Add ${displayName} (${verifiedRepo})`
        )}&body=${encodeURIComponent(
          `Please add this verified project to \`src/data/projects.json\`:\n\n\`\`\`json\n${projectJsonSnippet}\n\`\`\``
        )}`
      : null;

  const newIssueUrl = verifiedRepo
    ? `https://github.com/${verifiedRepo}/issues/new?title=${encodeURIComponent(
        issueTitle.trim() || "New student contribution idea"
      )}&body=${encodeURIComponent(issueBody.trim() || "Proposed via MergeForge.")}`
    : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div>
        <span className="inline-flex rounded-full bg-lime-200 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-zinc-950">
          Live GitHub Verification
        </span>
        <h1 className="mt-2.5 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
          Submit a Repository or Open a GitHub Issue
        </h1>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          Verify any public GitHub <code className="font-mono text-xs">owner/repo</code> against
          the live GitHub API, generate a <code className="font-mono text-xs">projects.json</code>{" "}
          PR entry for the shared hub, or save it locally.
        </p>
      </div>

      {/* Step 1: Verify Repo */}
      <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">1. Verify GitHub Repository</h2>
        <form onSubmit={handleVerify} className="mt-3 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={repoInput}
            onChange={(e) => setRepoInput(e.target.value)}
            placeholder="owner/repo (e.g. vercel/next.js)"
            aria-label="GitHub repository owner/repo"
            className="flex-1 rounded-full border border-zinc-300 bg-white px-4 py-2.5 font-mono text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none focus:ring-2 focus:ring-lime-300"
          />
          <button
            type="submit"
            disabled={verifying}
            className="rounded-full bg-zinc-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors"
          >
            {verifying ? "Verifying..." : "Verify on GitHub"}
          </button>
        </form>

        {verifyResult && verifyResult.mode !== "live" && (
          <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-100 px-4 py-3 text-xs font-medium text-zinc-800">
            {verifyResult.notice ?? "Could not verify repository."}
          </div>
        )}

        {verifiedRepo && verifyResult?.stats && (
          <div className="mt-5 rounded-2xl border border-zinc-200 bg-zinc-50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-extrabold text-zinc-950">
                  {verifiedRepo}
                </p>
                {verifyResult.stats.description && (
                  <p className="mt-1 text-xs text-zinc-600">
                    {verifyResult.stats.description}
                  </p>
                )}
              </div>
              <span className="rounded-full bg-lime-300 px-3 py-1 text-xs font-bold text-zinc-950">
                Verified Live
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-zinc-200 bg-white p-2.5">
                <div className="text-base font-extrabold text-zinc-950">
                  {verifyResult.stats.stars.toLocaleString()}
                </div>
                <div className="text-[11px] font-semibold text-zinc-500">Stars</div>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-2.5">
                <div className="text-base font-extrabold text-zinc-950">
                  {verifyResult.stats.openIssues}
                </div>
                <div className="text-[11px] font-semibold text-zinc-500">Open Issues</div>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-2.5">
                <div className="text-base font-extrabold text-zinc-950">
                  {verifyResult.stats.language ?? "—"}
                </div>
                <div className="text-[11px] font-semibold text-zinc-500">Language</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Step 2 & 3 */}
      {verifiedRepo && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 className="text-lg font-extrabold text-zinc-950">2. Add to Hub Catalog</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="custom-project-name"
                  className="mb-1 block text-xs font-bold text-zinc-600"
                >
                  Display Name
                </label>
                <input
                  id="custom-project-name"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-project-difficulty"
                  className="mb-1 block text-xs font-bold text-zinc-600"
                >
                  Difficulty Track
                </label>
                <select
                  id="custom-project-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-900 focus:border-zinc-950 focus:outline-none"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleAddToHub}
                className="w-full rounded-full bg-lime-300 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
              >
                Save to My Browser Catalog
              </button>

              {addedSuccess && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs font-semibold text-zinc-900">
                  {addedSuccess}{" "}
                  <Link href="/projects" className="underline decoration-lime-400 decoration-2">
                    View Catalog →
                  </Link>
                </div>
              )}

              <div className="border-t border-zinc-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-700">
                    PR Entry (src/data/projects.json)
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyJson()}
                    className="text-xs font-bold text-zinc-950 underline decoration-lime-400 decoration-2"
                  >
                    {copiedJson ? "Copied!" : "Copy JSON"}
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-xl bg-zinc-950 p-3 font-mono text-[11px] text-zinc-100">
                  {projectJsonSnippet}
                </pre>
                {proposeProjectUrl && (
                  <a
                    href={proposeProjectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 block w-full rounded-full border border-zinc-300 bg-white px-4 py-2 text-center text-xs font-bold text-zinc-950 hover:border-zinc-950 transition-colors"
                  >
                    Propose via GitHub Issue ↗
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 className="text-lg font-extrabold text-zinc-950">3. Open a New Issue on GitHub</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="new-issue-title"
                  className="mb-1 block text-xs font-bold text-zinc-600"
                >
                  Issue Title
                </label>
                <input
                  id="new-issue-title"
                  type="text"
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                  placeholder="e.g. Add dark mode support to dashboard"
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-issue-body"
                  className="mb-1 block text-xs font-bold text-zinc-600"
                >
                  Description
                </label>
                <textarea
                  id="new-issue-body"
                  rows={5}
                  value={issueBody}
                  onChange={(e) => setIssueBody(e.target.value)}
                  placeholder="Describe the bug or enhancement..."
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
              </div>

              {newIssueUrl && (
                <a
                  href={newIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full rounded-full bg-zinc-950 px-4 py-2.5 text-center text-xs font-bold text-white hover:bg-zinc-800 transition-colors"
                >
                  Launch Pre-Filled GitHub Issue ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Submit Special / Unique Project for Showcase */}
      <section
        id="special"
        className="mt-10 rounded-2xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900/60"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex rounded-full bg-zinc-950 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-lime-300 dark:bg-zinc-800">
              Owner-Approved Showcase
            </span>
            <h2 className="mt-2 text-lg font-extrabold text-zinc-950 dark:text-white">
              Submit a Special or Unique Project
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Add your original build under{" "}
              <code className="font-mono">special-projects/&lt;slug&gt;/</code> with an optional{" "}
              <code className="font-mono">mergeforge.json</code> and open a Pull Request. It goes
              live on <code className="font-mono">/showcase</code> &amp;{" "}
              <code className="font-mono">/live/special/&lt;slug&gt;/</code> only after the
              repository owner (<code className="font-mono">@Akash-C17</code>) reviews and merges
              your PR.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <a
              href="https://github.com/Akash-C17/projecthub/issues/new?template=special_project.md"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-lime-300 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
            >
              Open Special Project Request ↗
            </a>
            <a
              href="https://github.com/Akash-C17/projecthub/tree/main/special-projects"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-bold text-zinc-900 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white transition-colors"
            >
              special-projects/ Guide ↗
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
