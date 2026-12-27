import localProjects from "@/data/projects.json";
import { extractOwnerRepo } from "@/lib/github";
import type { ProjectItem } from "@/types/hub";

export interface ProjectsCatalogResult {
  projects: ProjectItem[];
  source: "github" | "local";
  repo?: string;
}

export async function getProjectsCatalog(): Promise<ProjectsCatalogResult> {
  const rawRepo = (process.env.GITHUB_REPO ?? "").trim();
  const repo = rawRepo ? extractOwnerRepo(rawRepo) : null;

  if (!repo) {
    return {
      projects: localProjects as ProjectItem[],
      source: "local",
    };
  }

  const branch = (process.env.GITHUB_BRANCH ?? "main").trim() || "main";
  const filePath =
    (process.env.GITHUB_PROJECTS_PATH ?? "src/data/projects.json").trim() ||
    "src/data/projects.json";

  const headers: Record<string, string> = {
    Accept: "application/vnd.github.raw",
    "User-Agent": "MergeForge-Hub",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${encodeURIComponent(
        branch
      )}`,
      {
        headers,
        next: { revalidate: 60 },
      }
    );

    if (!res.ok) {
      return {
        projects: localProjects as ProjectItem[],
        source: "local",
      };
    }

    const parsed = (await res.json()) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return {
        projects: localProjects as ProjectItem[],
        source: "local",
      };
    }

    return {
      projects: parsed as ProjectItem[],
      source: "github",
      repo,
    };
  } catch {
    return {
      projects: localProjects as ProjectItem[],
      source: "local",
    };
  }
}
