export type DifficultyLevel = "Beginner" | "Intermediate" | "Advanced";

export type StudentProgressStatus = "none" | "saved" | "in_progress" | "pr_submitted";

export interface ProjectItem {
  id: number;
  slug: string;
  difficulty: DifficultyLevel;
  name: string;
  repo: string;
  url: string;
  description?: string;
}

export interface IssueLabel {
  name: string;
  color: string;
}

export interface GitHubIssueItem {
  id: number;
  number: number;
  title: string;
  body: string;
  state: "open" | "closed";
  htmlUrl: string;
  createdAt: string;
  comments: number;
  author: {
    login: string;
    avatarUrl?: string;
  };
  labels: IssueLabel[];
}

export interface RepoStats {
  repo: string;
  stars: number;
  forks: number;
  openIssues: number;
  contributors: number;
  description?: string;
  language?: string;
  license?: string;
  pushedAt?: string;
  defaultBranch?: string;
}

export interface GitHubHubResponse {
  mode: "live" | "unconfigured" | "error";
  notice?: string;
  stats: RepoStats | null;
  issues: GitHubIssueItem[];
  readme?: string | null;
}
