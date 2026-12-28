import { Suspense } from "react";
import projectsData from "@/data/projects.json";
import { IssuesBoard } from "@/components/IssuesBoard";
import { extractOwnerRepo } from "@/lib/github";
import type { GitHubHubResponse, ProjectItem } from "@/types/hub";

export const metadata = {
  title: "Open Issues — MergeForge",
  description:
    "Browse live open GitHub issues across all student projects and submit a pull request.",
};

function toCatalogOptions(projects: ProjectItem[]) {
  const options: Array<{
    id: number;
    name: string;
    difficulty: ProjectItem["difficulty"];
    ownerRepo: string;
  }> = [];

  for (const p of projects) {
    const ownerRepo = extractOwnerRepo(p.repo);
    if (ownerRepo) {
      options.push({
        id: p.id,
        name: p.name,
        difficulty: p.difficulty,
        ownerRepo,
      });
    }
  }
  return options;
}

const INITIAL_EMPTY: GitHubHubResponse = {
  mode: "unconfigured",
  notice:
    "No GitHub repository is connected yet. Select a project or enter an owner/repo above to load live issues.",
  stats: null,
  issues: [],
};

export default function IssuesPage() {
  const catalogOptions = toCatalogOptions(projectsData as ProjectItem[]);

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm font-semibold text-zinc-500 sm:px-6 lg:px-8">
          Loading open issues...
        </div>
      }
    >
      <IssuesBoard initialData={INITIAL_EMPTY} catalogOptions={catalogOptions} />
    </Suspense>
  );
}
