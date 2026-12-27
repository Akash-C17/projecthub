import { Suspense } from "react";
import { ProjectsExplorer } from "@/components/ProjectsExplorer";
import { getProjectsCatalog } from "@/lib/projects";

export const metadata = {
  title: "Projects Catalog — MergeForge",
  description:
    "Browse all 99 open-source student projects across Beginner, Intermediate, and Advanced tracks.",
};

async function ProjectsContent() {
  const { projects, source, repo } = await getProjectsCatalog();

  return (
    <ProjectsExplorer
      projects={projects}
      catalogSource={source}
      catalogRepo={repo}
    />
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-14 text-sm font-semibold text-zinc-500 sm:px-6 lg:px-8">
          Loading projects catalog...
        </div>
      }
    >
      <ProjectsContent />
    </Suspense>
  );
}
