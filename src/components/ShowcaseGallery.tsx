"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { DifficultyLevel } from "@/types/hub";

export interface ShowcaseOwner {
  username: string;
  avatarUrl: string | null;
  profileUrl: string | null;
}

export interface ShowcaseEntry {
  id: number;
  slug: string;
  folder: string;
  name: string;
  difficulty: DifficultyLevel;
  summary: string;
  stack: string[];
  owner: ShowcaseOwner | null;
  owners?: ShowcaseOwner[];
  liveUrl: string | null;
  hostedOnPages: boolean;
  sourceUrl: string;
  updatedAt: string;
}

export interface SpecialShowcaseEntry {
  slug: string;
  title: string;
  category: string;
  summary: string;
  stack: string[];
  owners: ShowcaseOwner[];
  liveUrl: string | null;
  hostedOnPages: boolean;
  sourceUrl: string;
  updatedAt: string;
}

function getBasePrefix(): string {
  if (typeof window !== "undefined" && window.location.pathname.startsWith("/projecthub")) {
    return "/projecthub";
  }
  return "";
}

export function getShowcaseJsonUrl(): string {
  return `${getBasePrefix()}/showcase.json`;
}

export function getSpecialShowcaseJsonUrl(): string {
  return `${getBasePrefix()}/special-showcase.json`;
}

function OwnerRow({ owners }: { owners: ShowcaseOwner[] }) {
  if (owners.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className="font-semibold text-zinc-500 dark:text-zinc-400">
        {owners.length > 1 ? `Shared Owners (${owners.length})` : "Built by"}
      </span>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {owners.map((o) =>
          o.profileUrl ? (
            <a
              key={o.username}
              href={o.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-bold text-zinc-950 hover:underline dark:text-lime-300"
            >
              {o.avatarUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={o.avatarUrl}
                  alt={o.username}
                  className="h-5 w-5 rounded-full border border-zinc-200 dark:border-zinc-700"
                />
              )}
              @{o.username}
            </a>
          ) : (
            <span key={o.username} className="font-bold text-zinc-950 dark:text-white">
              @{o.username}
            </span>
          )
        )}
      </div>
    </div>
  );
}

export function ShowcaseGallery() {
  const [items, setItems] = useState<ShowcaseEntry[]>([]);
  const [specialItems, setSpecialItems] = useState<SpecialShowcaseEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [difficulty, setDifficulty] = useState<"All" | DifficultyLevel>("All");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(getShowcaseJsonUrl())
        .then((res) => (res.ok ? res.json() : []))
        .catch(() => []),
      fetch(getSpecialShowcaseJsonUrl())
        .then((res) => (res.ok ? res.json() : []))
        .catch(() => []),
    ])
      .then(([catalogData, specialData]) => {
        if (cancelled) return;
        if (Array.isArray(catalogData)) setItems(catalogData as ShowcaseEntry[]);
        if (Array.isArray(specialData)) setSpecialItems(specialData as SpecialShowcaseEntry[]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    if (difficulty === "All") return items;
    return items.filter((item) => item.difficulty === difficulty);
  }, [items, difficulty]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-lime-200 px-3 py-1 text-xs font-bold uppercase tracking-wider text-zinc-950">
            Community Showcase • Live on GitHub Pages
          </span>
          <h1 className="mt-2.5 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
            Built &amp; Shipped by Contributors
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
            Completed projects merged into <code className="font-mono text-xs">projects/</code>{" "}
            are automatically published live on GitHub Pages and credited to each builder&apos;s
            GitHub username.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["All", "Beginner", "Intermediate", "Advanced"] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setDifficulty(level)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                difficulty === level
                  ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
              }`}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="mt-10 rounded-2xl border border-zinc-200 bg-zinc-50 p-10 text-center text-sm font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          Loading live contributor showcase...
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-zinc-300 bg-zinc-50 p-8 dark:border-zinc-700 dark:bg-zinc-900/60 sm:p-10">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex rounded-full bg-zinc-950 px-3 py-1 text-xs font-bold text-lime-300 dark:bg-zinc-800">
              Be the First Featured Builder
            </span>
            <h2 className="mt-3 text-xl font-extrabold text-zinc-950 dark:text-white">
              No completed projects merged yet
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Pick any of the 99 folders in <code className="font-mono text-xs">projects/</code>,
              build the core app with UI, and open a Pull Request. Once merged, CI automatically
              publishes your app live at{" "}
              <code className="font-mono text-xs">/projecthub/live/&lt;folder&gt;/</code> and
              credits your <code className="font-mono text-xs">@github-username</code> here.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/projects"
                className="rounded-full bg-lime-300 px-5 py-2.5 text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
              >
                Browse 99 Projects
              </Link>
              <a
                href="https://github.com/Akash-C17/projecthub/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-zinc-300 bg-white px-5 py-2.5 text-xs font-bold text-zinc-900 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white transition-colors"
              >
                Claim a Project Issue ↗
              </a>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const owners =
              item.owners && item.owners.length > 0
                ? item.owners
                : item.owner
                  ? [item.owner]
                  : [];
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-lime-300"
              >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-zinc-400">
                    #{String(item.id).padStart(2, "0")}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {item.hostedOnPages && (
                      <span className="rounded-full bg-lime-200 px-2.5 py-0.5 text-[10px] font-bold text-zinc-950">
                        Live on GitHub.io
                      </span>
                    )}
                    <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[10px] font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      {item.difficulty}
                    </span>
                  </div>
                </div>

                <h2 className="mt-3 text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white">
                  {item.name}
                </h2>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {item.summary}
                </p>

                {item.stack.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.stack.map((tech) => (
                      <span
                        key={tech}
                        className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-3 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                <OwnerRow owners={owners} />

                <div className="flex items-center gap-2">
                  {item.liveUrl && (
                    <a
                      href={item.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 rounded-full bg-lime-300 px-3 py-2 text-center text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
                    >
                      Open Live App ↗
                    </a>
                  )}
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 rounded-full bg-zinc-950 px-3 py-2 text-center text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors"
                  >
                    Source Code ↗
                  </a>
                  <Link
                    href={`/projects/${item.id}`}
                    className="rounded-full border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-700 hover:border-zinc-950 dark:border-zinc-700 dark:text-zinc-200"
                  >
                    Details
                  </Link>
                </div>
              </div>
            </article>
            );
          })}
        </div>
      )}

      {/* Separate Area: Special & Unique Community Projects */}
      <section
        id="special-projects"
        className="mt-16 border-t border-zinc-200 pt-12 dark:border-zinc-800"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-3 py-1 text-xs font-bold uppercase tracking-wider text-lime-300 dark:bg-zinc-800">
              Original Ideas • Special Showcase
            </span>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-3xl">
              Special &amp; Unique Community Projects
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
              Have an original app, hackathon build, game, or dev tool outside the 99 catalog
              projects? Add it to{" "}
              <code className="font-mono text-xs">special-projects/&lt;slug&gt;/</code> via PR to
              host it live and showcase it here.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="https://github.com/Akash-C17/projecthub/tree/main/special-projects"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-bold text-zinc-900 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white transition-colors"
            >
              special-projects/ ↗
            </a>
            <a
              href="https://github.com/Akash-C17/projecthub/issues/new?template=special_project.md"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-lime-300 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
            >
              + Submit Special Project ↗
            </a>
          </div>
        </div>

        {!loading && specialItems.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center dark:border-zinc-700 dark:bg-zinc-900/60">
            <p className="text-base font-extrabold text-zinc-950 dark:text-white">
              No special community projects submitted yet
            </p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Create <code className="font-mono">special-projects/&lt;your-slug&gt;/</code> with
              your code (plus <code className="font-mono">index.html</code> or{" "}
              <code className="font-mono">mergeforge.json</code>) and open a PR — once merged, it
              goes live at <code className="font-mono">/projecthub/live/special/&lt;slug&gt;/</code>{" "}
              under your <code className="font-mono">@github-username</code>.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {specialItems.map((item) => (
              <article
                key={item.slug}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-lime-400 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-lime-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-zinc-950 px-2.5 py-0.5 text-[10px] font-bold text-lime-300 dark:bg-zinc-800">
                      {item.category}
                    </span>
                    {item.hostedOnPages && (
                      <span className="rounded-full bg-lime-200 px-2.5 py-0.5 text-[10px] font-bold text-zinc-950">
                        Live on GitHub.io
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {item.summary}
                  </p>

                  {item.stack.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.stack.map((tech) => (
                        <span
                          key={tech}
                          className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-3 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                  <OwnerRow owners={item.owners} />
                  <div className="flex items-center gap-2">
                    {item.liveUrl && (
                      <a
                        href={item.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 rounded-full bg-lime-300 px-3 py-2 text-center text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
                      >
                        Open Live App ↗
                      </a>
                    )}
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 rounded-full bg-zinc-950 px-3 py-2 text-center text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 transition-colors"
                    >
                      Source Code ↗
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
