import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import projectsData from "@/data/projects.json";
import { ProjectDetailClient } from "@/components/ProjectDetailClient";
import { extractOwnerRepo } from "@/lib/github";
import type { ProjectItem } from "@/types/hub";

const ALL_PROJECTS = projectsData as ProjectItem[];

export function generateStaticParams() {
  return ALL_PROJECTS.map((p) => ({
    id: String(p.id),
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const project = ALL_PROJECTS.find((p) => p.id === Number(id));
  if (!project) {
    return { title: "Project Not Found — MergeForge" };
  }
  const num = String(project.id).padStart(2, "0");
  return {
    title: `#${num} ${project.name} — MergeForge`,
    description:
      project.description ??
      `${project.difficulty} open-source student project (${project.repo}) on MergeForge.`,
  };
}

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const projectId = Number(id);
  const idx = ALL_PROJECTS.findIndex((p) => p.id === projectId);
  const project = idx >= 0 ? ALL_PROJECTS[idx] : undefined;

  if (!project) {
    notFound();
  }

  const ownerRepo = extractOwnerRepo(project.repo);
  const prevId = idx > 0 ? ALL_PROJECTS[idx - 1].id : null;
  const nextId = idx < ALL_PROJECTS.length - 1 ? ALL_PROJECTS[idx + 1].id : null;

  return (
    <ProjectDetailClient
      project={project}
      ownerRepo={ownerRepo}
      prevId={prevId}
      nextId={nextId}
    />
  );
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
