import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 bg-zinc-950 text-zinc-400 dark:border-zinc-800">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-lime-300 text-xs font-extrabold text-zinc-950">
                MF
              </span>
              <span className="text-base font-extrabold tracking-tight text-white">
                MergeForge
              </span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-400">
              99 open-source student projects across Beginner, Intermediate, and
              Advanced tracks with live GitHub issues ready for your first Pull
              Request.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-lime-300">
              Navigation
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/projects" className="hover:text-white transition-colors">
                  All 99 Projects
                </Link>
              </li>
              <li>
                <Link href="/showcase" className="hover:text-white transition-colors">
                  Live Showcase
                </Link>
              </li>
              <li>
                <Link href="/issues" className="hover:text-white transition-colors">
                  Open Issues
                </Link>
              </li>
              <li>
                <Link href="/submit" className="hover:text-white transition-colors">
                  Submit Repository
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="hover:text-white transition-colors">
                  PR Contribution Guide
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
              Community &amp; Tracks
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-zinc-400">
              <li>
                <a
                  href="https://github.com/Akash-C17/projecthub"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  GitHub Repository ↗
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/Akash-C17/projecthub/labels/good%20first%20issue"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  Good First Issues ↗
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/Akash-C17/projecthub/discussions/9"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  Contributor Discussions ↗
                </a>
              </li>
              <li className="pt-1 text-xs text-zinc-500">
                30 Beginner • 35 Intermediate • 34 Advanced
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-zinc-800 pt-6 text-xs text-zinc-500 sm:flex-row">
          <p>MergeForge • Student Engineering Hub</p>
          <p>Fork • Build • Merge</p>
        </div>
      </div>
    </footer>
  );
}
