import { Suspense } from "react";
import { SubmitForm } from "@/components/SubmitForm";
import { getProjectsCatalog } from "@/lib/projects";

export const metadata = {
  title: "Submit Repo & Open Issue — MergeForge",
  description:
    "Verify a public GitHub repository, generate a projects.json PR entry, or launch a pre-filled GitHub issue.",
};

async function SubmitContent() {
  const catalog = await getProjectsCatalog();
  const nextId =
    catalog.projects.reduce((max, p) => Math.max(max, p.id), 0) + 1;

  return (
    <SubmitForm
      hubRepo={catalog.repo ?? process.env.GITHUB_REPO?.trim() ?? "Akash-C17/projecthub"}
      nextId={nextId}
    />
  );
}

export default function SubmitPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-sm font-semibold text-slate-500 sm:px-6 lg:px-8">
          Loading submit form...
        </div>
      }
    >
      <SubmitContent />
    </Suspense>
  );
}
