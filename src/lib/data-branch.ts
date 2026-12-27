"use client";

export const HUB_GITHUB_REPO = "Akash-C17/projecthub";
const RAW_BASE = `https://raw.githubusercontent.com/${HUB_GITHUB_REPO}/data`;
const CACHE_PREFIX = "mf_data_branch_v1_";
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface DataBranchCoder {
  login: string;
  avatarUrl?: string;
  profileUrl?: string;
  contributions?: number;
}

export interface DataBranchIssue {
  number: number;
  title: string;
  url: string;
  author: string | null;
  labels: string[];
  assignees: DataBranchCoder[];
  comments: number;
  createdAt: string;
  updatedAt: string;
}

export interface DataBranchPR {
  number: number;
  title: string;
  url: string;
  author: string | null;
  draft: boolean;
  labels: string[];
  assignees: DataBranchCoder[];
  createdAt: string;
  updatedAt: string;
}

export interface DataBranchProjectStats {
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  openIssuesAndPrs: number;
  openIssuesSampled: number;
  openPrsSampled: number;
  assignedCodersCount: number;
  contributorsCount: number;
  license: string | null;
  defaultBranch: string | null;
  archived: boolean;
  pushedAt: string | null;
  updatedAt: string | null;
}

export interface DataBranchProjectDetail {
  id: number;
  slug: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  name: string;
  repo: string;
  url: string;
  githubRepo: string | null;
  status: "ok" | "not_found" | "error" | "invalid_repo";
  error: string | null;
  syncedAt: string;
  stats: DataBranchProjectStats | null;
  issues: DataBranchIssue[];
  pullRequests: DataBranchPR[];
  assignedCoders: DataBranchCoder[];
  contributors: DataBranchCoder[];
}

export interface DataBranchSummary {
  syncedAt: string;
  totalProjects: number;
  syncedOk: number;
  failed: number;
  totalOpenIssues: number;
  totalOpenPrs: number;
  uniqueAssignedCoders: number;
  uniqueContributors: number;
}

async function fetchCachedJson<T>(path: string): Promise<T | null> {
  const cacheKey = `${CACHE_PREFIX}${path}`;
  try {
    const raw = window.sessionStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as { ts: number; data: T };
      if (Date.now() - parsed.ts < CACHE_TTL_MS) {
        return parsed.data;
      }
    }
  } catch {
    // Ignore storage errors
  }

  try {
    const res = await fetch(`${RAW_BASE}/${path}`);
    if (!res.ok) return null;
    const data = (await res.json()) as T;
    try {
      window.sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data }));
    } catch {
      // Ignore quota errors
    }
    return data;
  } catch {
    return null;
  }
}

export function fetchDataSummary(): Promise<DataBranchSummary | null> {
  return fetchCachedJson<DataBranchSummary>("summary.json");
}

export function fetchDataProjects(): Promise<DataBranchProjectDetail[] | null> {
  return fetchCachedJson<DataBranchProjectDetail[]>("projects.json");
}

export function fetchDataProjectById(id: number): Promise<DataBranchProjectDetail | null> {
  return fetchCachedJson<DataBranchProjectDetail>(`projects/${id}.json`);
}
