import { Suspense } from "react";
import { IssuesBoard } from "@/components/IssuesBoard";
import { extractOwnerRepo, getGitHubHubData } from "@/lib/github";
import { getProjectsCatalog } from "@/lib/projects";
import type { ProjectItem } from "@/types/hub";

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

async function IssuesContent({
  searchParams,
}: {
  searchParams: Promise<{ repo?: string }>;
}) {
  const [params, catalog] = await Promise.all([searchParams, getProjectsCatalog()]);
  const initialData = await getGitHubHubData(params.repo);

  return (
    <IssuesBoard
      initialData={initialData}
      catalogOptions={toCatalogOptions(catalog.projects)}
    />
  );
}

export default function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<{ repo?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm font-semibold text-slate-500 sm:px-6 lg:px-8">
          Loading open issues...
        </div>
      }
    >
      <IssuesContent searchParams={searchParams} />
    </Suspense>
  );
}
