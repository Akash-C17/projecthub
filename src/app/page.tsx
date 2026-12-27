import { Suspense } from "react";
import { ProjectAtomSpace } from "@/components/ProjectAtomSpace";
import { getProjectsCatalog } from "@/lib/projects";

async function HomeContent() {
  const { projects } = await getProjectsCatalog();

  return <ProjectAtomSpace projects={projects} heroMode />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100svh-64px)] items-center justify-center bg-zinc-950 text-sm font-semibold text-zinc-400">
          Loading MergeForge 3D Space...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
