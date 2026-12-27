"use client";

import { useEffect, useState } from "react";
import type { ProjectItem, StudentProgressStatus } from "@/types/hub";

const PROGRESS_KEY = "tu_hub_progress_v1";
const CUSTOM_PROJECTS_KEY = "tu_hub_custom_projects_v1";
const SYNC_EVENT = "tu-hub-storage-sync";

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function useStudentHubState() {
  const [progressMap, setProgressMap] = useState<Record<number, StudentProgressStatus>>({});
  const [customProjects, setCustomProjects] = useState<ProjectItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const load = () => {
      setProgressMap(readJson<Record<number, StudentProgressStatus>>(PROGRESS_KEY, {}));
      setCustomProjects(readJson<ProjectItem[]>(CUSTOM_PROJECTS_KEY, []));
      setHydrated(true);
    };
    load();
    window.addEventListener(SYNC_EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(SYNC_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, []);

  const setProjectStatus = (projectId: number, status: StudentProgressStatus) => {
    const next = { ...readJson<Record<number, StudentProgressStatus>>(PROGRESS_KEY, {}) };
    if (status === "none") {
      delete next[projectId];
    } else {
      next[projectId] = status;
    }
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
    setProgressMap(next);
    window.dispatchEvent(new Event(SYNC_EVENT));
  };

  const addCustomProject = (project: Omit<ProjectItem, "id">) => {
    const existing = readJson<ProjectItem[]>(CUSTOM_PROJECTS_KEY, []);
    const nextId = 100 + existing.length + 1;
    const item: ProjectItem = { ...project, id: nextId };
    const next = [item, ...existing];
    window.localStorage.setItem(CUSTOM_PROJECTS_KEY, JSON.stringify(next));
    setCustomProjects(next);
    window.dispatchEvent(new Event(SYNC_EVENT));
    return item;
  };

  const trackedCount = Object.keys(progressMap).length;

  return {
    hydrated,
    progressMap,
    customProjects,
    trackedCount,
    setProjectStatus,
    addCustomProject,
  };
}
