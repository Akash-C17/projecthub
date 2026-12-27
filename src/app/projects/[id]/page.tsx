import { notFound } from "next/navigation";
import { Suspense } from "react";
import projectsData from "@/data/projects.json";
import { ProjectDetailClient } from "@/components/ProjectDetailClient";
import { extractOwnerRepo } from "@/lib/github";
import type { ProjectItem } from "@/types/hub";

export function generateStaticParams() {
  return (projectsData as ProjectItem[]).map((p) => ({
    id: String(p.id),
  }));
}

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const projectId = Number(id);
  const project = (projectsData as ProjectItem[]).find((p) => p.id === projectId);

  if (!project) {
    notFound();
  }

  const ownerRepo = extractOwnerRepo(project.repo);

  return <ProjectDetailClient project={project} ownerRepo={ownerRepo} />;
}

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-sm font-semibold text-zinc-500 sm:px-6 lg:px-8">
          Loading project details...
        </div>
      }
    >
      <ProjectDetailContent params={params} />
    </Suspense>
  );
}
