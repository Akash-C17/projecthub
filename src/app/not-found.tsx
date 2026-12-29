import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[calc(100svh-16rem)] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
      <span className="inline-flex rounded-full bg-lime-200 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-zinc-950">
        404 • Not Found
      </span>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
        This node drifted out of orbit
      </h1>
      <p className="mt-2.5 max-w-md text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        The page or project ID you requested doesn&apos;t exist. Jump back into the 3D
        Molecular Explorer or browse all 99 starter projects.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="rounded-full bg-lime-300 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
        >
          Open 3D Explorer
        </Link>
        <Link
          href="/projects"
          className="rounded-full border border-zinc-300 bg-white px-5 py-2.5 text-sm font-bold text-zinc-900 hover:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:border-zinc-500 transition-colors"
        >
          Browse 99 Projects
        </Link>
      </div>
    </div>
  );
}
