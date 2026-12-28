"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { extractOwnerRepoClient } from "@/lib/github-client";

export function PrGuide() {
  const searchParams = useSearchParams();
  const rawRepo = searchParams.get("repo") ?? "";
  const repo = rawRepo ? (extractOwnerRepoClient(rawRepo) ?? undefined) : undefined;
  const issueNumber = searchParams.get("issue") ?? undefined;
  const [copiedStep, setCopiedStep] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});

  const hasRepo = Boolean(repo && /^[\w.-]+\/[\w.-]+$/.test(repo));
  const repoSlug = hasRepo && repo ? repo.split("/")[1] : "<repo-name>";
  const issueRef = issueNumber && /^\d+$/.test(issueNumber) ? issueNumber : "<issue-number>";
  const branchName =
    issueNumber && /^\d+$/.test(issueNumber) ? `fix/issue-${issueNumber}` : "feat/issue-fix";

  const steps = [
    {
      step: "01",
      title: "Pick a Project or Open Issue",
      description: hasRepo
        ? `You are working on ${repo}${issueNumber ? ` (Issue #${issueNumber})` : ""}. Review the issue description and acceptance criteria on GitHub before coding.`
        : "Browse the 99-project catalog by Beginner, Intermediate, or Advanced difficulty, or head to Open Issues to select a repository.",
      command: hasRepo
        ? `# Target repository: https://github.com/${repo}${issueNumber ? `/issues/${issueNumber}` : "/issues"}`
        : "# Select a project from /#projects or /issues first",
    },
    {
      step: "02",
      title: "Fork & Clone the Repository",
      description:
        "Click Fork on GitHub to create your own copy, then clone your fork locally.",
      command: hasRepo
        ? `git clone https://github.com/<your-username>/${repoSlug}.git
cd ${repoSlug}
git remote add upstream https://github.com/${repo}.git`
        : `git clone https://github.com/<your-username>/<repo-name>.git
cd <repo-name>`,
    },
    {
      step: "03",
      title: "Create a Feature Branch",
      description:
        "Always work on a dedicated branch named after the issue or feature you are building.",
      command: `git checkout -b ${branchName}`,
    },
    {
      step: "04",
      title: "Commit, Push & Open a Pull Request",
      description:
        "Test your changes locally, commit with a clear message, push your branch, and open a Pull Request referencing the issue number.",
      command: `git add .
git commit -m "fix: resolve #${issueRef}"
git push origin ${branchName}`,
    },
  ];

  const doneCount = steps.filter((s) => completedSteps[s.step]).length;
  const progressPct = Math.round((doneCount / steps.length) * 100);

  const handleCopy = async (stepId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStep(stepId);
      setTimeout(() => setCopiedStep((prev) => (prev === stepId ? null : prev)), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const toggleStep = (stepId: string) => {
    setCompletedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="mf-enter text-center">
        <span className="inline-flex rounded-full bg-lime-200 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-zinc-950">
          Student Contributor Guide
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
          How to Contribute &amp; Open a Pull Request
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
          {hasRepo
            ? `Customized workflow for ${repo}${issueNumber ? ` • Issue #${issueNumber}` : ""}.`
            : "Follow these four steps to go from browsing MergeForge to getting your first Pull Request merged."}
        </p>

        {/* Animated Progress Bar */}
        <div className="mx-auto mt-6 max-w-md">
          <div className="flex items-center justify-between text-xs font-bold text-zinc-700 dark:text-zinc-300">
            <span>PR Checklist Progress</span>
            <span>
              {doneCount} / {steps.length} steps ({progressPct}%)
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-lime-300 transition-all duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-10 space-y-5">
        {steps.map((item, idx) => {
          const isDone = Boolean(completedSteps[item.step]);
          return (
            <div
              key={item.step}
              style={{ "--mf-delay": `${idx * 90}ms` } as React.CSSProperties}
              className={`mf-stagger rounded-2xl border p-6 transition-all duration-200 hover:-translate-y-0.5 ${
                isDone
                  ? "border-lime-300 bg-lime-50/40 dark:border-lime-400/60 dark:bg-lime-950/20"
                  : "border-zinc-200 bg-white hover:border-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-lime-300"
              }`}
            >
              <div className="flex items-start gap-4">
                <button
                  type="button"
                  onClick={() => toggleStep(item.step)}
                  aria-label={`Mark step ${item.step} as ${isDone ? "incomplete" : "complete"}`}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-extrabold transition-all duration-200 active:scale-95 ${
                    isDone
                      ? "bg-lime-300 text-zinc-950"
                      : "bg-zinc-950 text-lime-300 hover:bg-zinc-800"
                  }`}
                >
                  {isDone ? "✓" : item.step}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-zinc-950 dark:text-white">{item.title}</h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleStep(item.step)}
                        className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                          isDone
                            ? "bg-lime-300 text-zinc-950"
                            : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-950"
                        }`}
                      >
                        {isDone ? "Completed" : "Mark Done"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(item.step, item.command)}
                        className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-semibold text-zinc-700 hover:border-zinc-950 hover:text-zinc-950 active:scale-95 transition-all"
                      >
                        {copiedStep === item.step ? "Copied!" : "Copy"}
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{item.description}</p>
                  <pre className="mt-3 overflow-x-auto rounded-xl bg-zinc-950 p-3.5 font-mono text-xs text-zinc-100">
                    {item.command}
                  </pre>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-6">
        <Link
          href="/projects"
          className="rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 active:scale-95 transition-all"
        >
          Browse 99 Projects
        </Link>
        <Link
          href={hasRepo && repo ? `/issues?repo=${encodeURIComponent(repo)}` : "/issues"}
          className="rounded-full bg-lime-300 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-400 active:scale-95 transition-all"
        >
          {hasRepo ? `Back to ${repo} Issues` : "Pick an Open Issue"}
        </Link>
      </div>
    </div>
  );
}
