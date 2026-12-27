import { Suspense } from "react";
import { PrGuide } from "@/components/PrGuide";
import { extractOwnerRepo } from "@/lib/github";

export const metadata = {
  title: "How to Submit a PR — MergeForge",
  description:
    "Step-by-step guide for students to fork a repository, pick an issue, and open their first Pull Request.",
};

async function HowItWorksContent({
  searchParams,
}: {
  searchParams: Promise<{ repo?: string; issue?: string }>;
}) {
  const params = await searchParams;
  const repo = params.repo ? (extractOwnerRepo(params.repo) ?? undefined) : undefined;
  return <PrGuide repo={repo} issueNumber={params.issue} />;
}

export default function HowItWorksPage({
  searchParams,
}: {
  searchParams: Promise<{ repo?: string; issue?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-14 text-sm font-semibold text-slate-500 sm:px-6 lg:px-8">
          Loading PR guide...
        </div>
      }
    >
      <HowItWorksContent searchParams={searchParams} />
    </Suspense>
  );
}
