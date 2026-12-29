import { Suspense } from "react";
import { ShowcaseGallery } from "@/components/ShowcaseGallery";

export const metadata = {
  title: "Live Showcase — MergeForge",
  description:
    "Explore completed student projects hosted live on GitHub Pages with builder ownership and GitHub usernames.",
};

export default function ShowcasePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-14 text-sm font-semibold text-zinc-500 sm:px-6 lg:px-8">
          Loading showcase...
        </div>
      }
    >
      <ShowcaseGallery />
    </Suspense>
  );
}
