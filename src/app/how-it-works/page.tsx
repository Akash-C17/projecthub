import { Suspense } from "react";
import { PrGuide } from "@/components/PrGuide";

export const metadata = {
  title: "How to Submit a PR — MergeForge",
  description:
    "Step-by-step guide for students to fork a repository, pick an issue, and open their first Pull Request.",
};

export default function HowItWorksPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-14 text-sm font-semibold text-zinc-500 sm:px-6 lg:px-8">
          Loading PR guide...
        </div>
      }
    >
      <PrGuide />
    </Suspense>
  );
}
