"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchDataProjectById,
  fetchDataSummary,
  type DataBranchSummary,
} from "@/lib/data-branch";
import { fetchGitHubClient } from "@/lib/github-client";
import type { DifficultyLevel, GitHubHubResponse, ProjectItem } from "@/types/hub";

interface ProjectAtomSpaceProps {
  projects: ProjectItem[];
  heroMode?: boolean;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface ProjectedNode {
  project: ProjectItem;
  sx: number;
  sy: number;
  scale: number;
  z: number;
  radius: number;
  active: boolean;
}

const NODE_COLORS: Record<DifficultyLevel, { core: string; glow: string }> = {
  Beginner: { core: "#38bdf8", glow: "rgba(56, 189, 248, 0.55)" },
  Intermediate: { core: "#34d399", glow: "rgba(52, 211, 153, 0.55)" },
  Advanced: { core: "#bef264", glow: "rgba(190, 242, 100, 0.65)" },
};

function getOwnerRepo(repo: string): string | null {
  const cleaned = repo.trim().split("#")[0];
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2 || parts[0].toLowerCase() === "topics") return null;
  return `${parts[0]}/${parts[1]}`;
}

export function ProjectAtomSpace({ projects, heroMode = false }: ProjectAtomSpaceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [difficulty, setDifficulty] = useState<"All" | DifficultyLevel>("All");
  const [autoRotate, setAutoRotate] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [hoveredProject, setHoveredProject] = useState<ProjectItem | null>(null);
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(
    projects[4] ?? projects[0] ?? null
  );
  const [cornerBoxOpen, setCornerBoxOpen] = useState(false);
  const [liveInfo, setLiveInfo] = useState<GitHubHubResponse | null>(null);
  const [loadingLiveInfo, setLoadingLiveInfo] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [dataSummary, setDataSummary] = useState<DataBranchSummary | null>(null);

  useEffect(() => {
    if (!heroMode) return;
    let cancelled = false;
    fetchDataSummary().then((summary) => {
      if (!cancelled && summary) setDataSummary(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [heroMode]);

  const rotRef = useRef({ x: 0.28, y: 0.4 });
  const velRef = useRef({ x: 0, y: 0.0032 });
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0, moved: false });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const pointerRef = useRef<{ x: number; y: number; inside: boolean }>({
    x: 0,
    y: 0,
    inside: false,
  });
  const projectedRef = useRef<ProjectedNode[]>([]);
  const difficultyRef = useRef(difficulty);
  const autoRotateRef = useRef(autoRotate);
  const zoomRef = useRef(zoom);
  const selectedIdRef = useRef(selectedProject?.id ?? -1);
  const hoveredIdRef = useRef<number | null>(null);
  const spinTimerRef = useRef<number | null>(null);
  const spinAnimRef = useRef<{
    active: boolean;
    startTime: number;
    duration: number;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
  } | null>(null);

  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const fetchLiveProjectInfo = (project: ProjectItem) => {
    const ownerRepo = getOwnerRepo(project.repo);
    setLoadingLiveInfo(true);
    setLiveInfo(null);

    fetchDataProjectById(project.id)
      .then((snapshot) => {
        if (snapshot && snapshot.status === "ok" && snapshot.stats) {
          if (selectedIdRef.current === project.id) {
            setLiveInfo({
              mode: "live",
              stats: {
                repo: snapshot.githubRepo ?? project.repo,
                stars: snapshot.stats.stars,
                forks: snapshot.stats.forks,
                openIssues: snapshot.stats.openIssuesSampled,
                contributors: snapshot.stats.contributorsCount,
                description: snapshot.stats.description ?? undefined,
                language: snapshot.stats.language ?? undefined,
                license: snapshot.stats.license ?? undefined,
              },
              issues: [],
            });
          }
          return true;
        }
        return false;
      })
      .then((handled) => {
        if (handled || !ownerRepo) return;
        return fetchGitHubClient(ownerRepo).then((json) => {
          if (selectedIdRef.current === project.id) {
            setLiveInfo(json);
          }
        });
      })
      .catch(() => {
        if (selectedIdRef.current === project.id) {
          setLiveInfo(null);
        }
      })
      .finally(() => {
        if (selectedIdRef.current === project.id) {
          setLoadingLiveInfo(false);
        }
      });
  };

  useEffect(() => {
    selectedIdRef.current = selectedProject?.id ?? -1;
  }, [selectedProject]);

  // Precompute 3D Fibonacci sphere coordinates & k-nearest molecular bonds
  const geometry = useMemo(() => {
    const n = projects.length;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const points: Vec3[] = [];

    for (let i = 0; i < n; i++) {
      const y = 1 - (i / Math.max(1, n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      points.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
      });
    }

    const edgeSet = new Set<string>();
    const edges: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const dists: Array<{ j: number; d: number }> = [];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        const dz = points[i].z - points[j].z;
        dists.push({ j, d: dx * dx + dy * dy + dz * dz });
      }
      dists.sort((a, b) => a.d - b.d);
      for (let k = 0; k < Math.min(4, dists.length); k++) {
        const a = Math.min(i, dists[k].j);
        const b = Math.max(i, dists[k].j);
        const key = `${a}-${b}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          edges.push([a, b]);
        }
      }
    }

    return { points, edges };
  }, [projects]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const render = (time: number) => {
      if (spinAnimRef.current?.active) {
        const anim = spinAnimRef.current;
        const elapsed = time - anim.startTime;
        const t = Math.min(1, Math.max(0, elapsed / anim.duration));
        const eased = 1 - Math.pow(1 - t, 3);
        rotRef.current.x = anim.startX + (anim.targetX - anim.startX) * eased;
        rotRef.current.y = anim.startY + (anim.targetY - anim.startY) * eased;
        if (t >= 1) {
          spinAnimRef.current.active = false;
        }
      } else if (!dragRef.current.active) {
        if (autoRotateRef.current && hoveredIdRef.current === null) {
          rotRef.current.y += 0.0026;
          rotRef.current.x += Math.sin(time * 0.0004) * 0.0005;
        } else {
          rotRef.current.x += velRef.current.x;
          rotRef.current.y += velRef.current.y;
          velRef.current.x *= 0.92;
          velRef.current.y *= 0.92;
        }
      }

      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const baseRadius = Math.min(width, height) * (heroMode ? 0.42 : 0.36) * zoomRef.current;
      const fov = Math.min(width, height) * 1.15;

      const pulse = 1 + Math.sin(time * 0.0025) * 0.08;
      const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, baseRadius * 0.52 * pulse);
      coreGrad.addColorStop(0, "rgba(190, 242, 100, 0.35)");
      coreGrad.addColorStop(0.35, "rgba(56, 189, 248, 0.16)");
      coreGrad.addColorStop(1, "rgba(9, 9, 11, 0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 0.52 * pulse, 0, Math.PI * 2);
      ctx.fill();

      if (!heroMode) {
        ctx.strokeStyle = "rgba(190, 242, 100, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          baseRadius * 0.22,
          baseRadius * 0.08,
          rotRef.current.y * 0.5,
          0,
          Math.PI * 2
        );
        ctx.stroke();

        ctx.fillStyle = "#bef264";
        ctx.beginPath();
        ctx.arc(cx, cy, 5 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      const cosX = Math.cos(rotRef.current.x);
      const sinX = Math.sin(rotRef.current.x);
      const cosY = Math.cos(rotRef.current.y);
      const sinY = Math.sin(rotRef.current.y);

      const transformed: Array<{ sx: number; sy: number; z: number; scale: number }> = [];
      for (let i = 0; i < geometry.points.length; i++) {
        const p = geometry.points[i];
        const x1 = p.x * cosY - p.z * sinY;
        const z1 = p.x * sinY + p.z * cosY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = p.y * sinX + z1 * cosX;

        const worldX = x1 * baseRadius;
        const worldY = y2 * baseRadius;
        const worldZ = z2 * baseRadius;

        const scale = fov / (fov + worldZ + baseRadius * 0.4);
        transformed.push({
          sx: cx + worldX * scale,
          sy: cy + worldY * scale,
          z: z2,
          scale,
        });
      }

      const activeDiff = difficultyRef.current;
      for (let e = 0; e < geometry.edges.length; e++) {
        const [i, j] = geometry.edges[e];
        const a = transformed[i];
        const b = transformed[j];
        const avgZ = (a.z + b.z) * 0.5;
        const depthAlpha = Math.max(0.06, Math.min(0.42, (avgZ + 1) * 0.2));

        const matchA = activeDiff === "All" || projects[i].difficulty === activeDiff;
        const matchB = activeDiff === "All" || projects[j].difficulty === activeDiff;
        const isLit = matchA && matchB;

        ctx.strokeStyle = isLit
          ? `rgba(56, 189, 248, ${depthAlpha})`
          : `rgba(113, 113, 122, ${depthAlpha * 0.3})`;
        ctx.lineWidth = isLit ? 1 : 0.6;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }

      const nodes: ProjectedNode[] = transformed.map((t, idx) => {
        const project = projects[idx];
        const active = activeDiff === "All" || project.difficulty === activeDiff;
        const isSelected = project.id === selectedIdRef.current;
        const isHovered = project.id === hoveredIdRef.current;
        const baseR = isSelected || isHovered ? 6.5 : 4.2;
        return {
          project,
          sx: t.sx,
          sy: t.sy,
          scale: t.scale,
          z: t.z,
          radius: baseR * t.scale,
          active,
        };
      });

      nodes.sort((a, b) => b.z - a.z);
      projectedRef.current = nodes;

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const palette = NODE_COLORS[node.project.difficulty];
        const isSelected = node.project.id === selectedIdRef.current;
        const isHovered = node.project.id === hoveredIdRef.current;
        const alpha = node.active ? Math.max(0.28, Math.min(1, (1 - node.z) * 0.52)) : 0.14;

        if (node.active) {
          ctx.fillStyle = palette.glow;
          ctx.globalAlpha = isSelected || isHovered ? 0.95 : alpha * 0.45;
          ctx.beginPath();
          ctx.arc(node.sx, node.sy, node.radius * (isSelected || isHovered ? 2.8 : 2.1), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = alpha;
        ctx.fillStyle = isSelected ? "#bef264" : palette.core;
        ctx.beginPath();
        ctx.arc(node.sx, node.sy, node.radius, 0, Math.PI * 2);
        ctx.fill();

        if (isSelected || isHovered) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(node.sx, node.sy, node.radius + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      if (pointerRef.current.inside && !dragRef.current.active) {
        const px = pointerRef.current.x;
        const py = pointerRef.current.y;
        let hit: ProjectItem | null = null;
        for (let i = nodes.length - 1; i >= 0; i--) {
          const n = nodes[i];
          if (!n.active) continue;
          const dx = n.sx - px;
          const dy = n.sy - py;
          if (dx * dx + dy * dy <= Math.pow(n.radius + 8, 2)) {
            hit = n.project;
            break;
          }
        }
        const hitId = hit?.id ?? null;
        if (hitId !== hoveredIdRef.current) {
          hoveredIdRef.current = hitId;
          setHoveredProject(hit);
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const delta = -e.deltaY * 0.01;
      setZoom((prev) => Math.max(0.55, Math.min(1.85, Number((prev + delta).toFixed(3)))));
    };

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("wheel", handleWheel);
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
      }
    };
  }, [geometry, projects, heroMode]);

  const handleSpinRandom = () => {
    const pool =
      difficulty === "All"
        ? projects
        : projects.filter((p) => p.difficulty === difficulty);
    if (pool.length === 0) return;

    const candidates =
      pool.length > 1 && selectedProject
        ? pool.filter((p) => p.id !== selectedProject.id)
        : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    const idx = projects.findIndex((p) => p.id === chosen.id);
    const pt = geometry.points[idx];

    const targetYBase = Math.atan2(pt.x, -pt.z);
    const targetXBase = Math.asin(Math.max(-1, Math.min(1, pt.y)));
    const fullSpinY =
      rotRef.current.y + Math.PI * 2 + ((targetYBase - rotRef.current.y) % (Math.PI * 2));

    setSpinning(true);
    setAutoRotate(false);
    setCornerBoxOpen(false);
    spinAnimRef.current = {
      active: true,
      startTime: performance.now(),
      duration: 850,
      startX: rotRef.current.x,
      startY: rotRef.current.y,
      targetX: targetXBase,
      targetY: fullSpinY,
    };

    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
    }
    spinTimerRef.current = window.setTimeout(() => {
      setSelectedProject(chosen);
      setCornerBoxOpen(true);
      fetchLiveProjectInfo(chosen);
      setSpinning(false);
    }, 860);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      dragRef.current.active = false;
      dragRef.current.moved = true;
      return;
    }

    dragRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      inside: true,
    };

    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchDistRef.current && pinchDistRef.current > 0) {
        const ratio = dist / pinchDistRef.current;
        setZoom((prev) => Math.max(0.55, Math.min(1.85, Number((prev * ratio).toFixed(3)))));
      }
      pinchDistRef.current = dist;
      return;
    }

    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      dragRef.current.moved = true;
    }
    rotRef.current.y += dx * 0.007;
    rotRef.current.x += dy * 0.007;
    velRef.current = { x: dy * 0.002, y: dx * 0.002 };
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }

    if (pointersRef.current.size === 0 && !dragRef.current.moved) {
      const rect = e.currentTarget.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const nodes = projectedRef.current;
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (!n.active) continue;
        const dx = n.sx - px;
        const dy = n.sy - py;
        if (dx * dx + dy * dy <= Math.pow(n.radius + 10, 2)) {
          setSelectedProject(n.project);
          setCornerBoxOpen(true);
          fetchLiveProjectInfo(n.project);
          break;
        }
      }
    }
    dragRef.current.active = false;
  };

  const selectedOwnerRepo = selectedProject ? getOwnerRepo(selectedProject.repo) : null;
  const beginnerCount = projects.filter((p) => p.difficulty === "Beginner").length;
  const intermediateCount = projects.filter((p) => p.difficulty === "Intermediate").length;
  const advancedCount = projects.filter((p) => p.difficulty === "Advanced").length;

  return (
    <div
      className={`overflow-hidden bg-zinc-950 text-white ${
        heroMode
          ? "border-b border-zinc-800"
          : "rounded-3xl border border-zinc-800 shadow-2xl"
      }`}
    >
      {/* Top HUD Bar */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-lime-300" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-lime-300">
            3D Molecular Matrix • {projects.length} Nodes
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["All", "Beginner", "Intermediate", "Advanced"] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setDifficulty(tier)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                difficulty === tier
                  ? "bg-lime-300 text-zinc-950"
                  : "border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
              }`}
            >
              {tier}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-[11px] font-semibold text-zinc-200 hover:border-zinc-500"
          >
            {autoRotate ? "Pause Orbit" : "Auto Orbit"}
          </button>
          <span className="px-1 font-mono text-[11px] font-semibold text-zinc-400">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.85, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in 3D space"
            className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-zinc-200 hover:border-zinc-500"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out 3D space"
            className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-zinc-200 hover:border-zinc-500"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              rotRef.current = { x: 0.28, y: 0.4 };
            }}
            className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-[11px] font-semibold text-zinc-300 hover:border-zinc-500"
          >
            Reset
          </button>
          <button
            type="button"
            disabled={spinning}
            onClick={handleSpinRandom}
            className="rounded-full bg-lime-300 px-3.5 py-1 text-[11px] font-extrabold text-zinc-950 hover:bg-lime-400 disabled:opacity-70 transition-colors"
          >
            {spinning ? "Spinning..." : "Random Project ↻"}
          </button>
        </div>
      </div>

      {/* Main 3D Viewport */}
      <div className={heroMode ? "mx-auto grid max-w-7xl items-center lg:grid-cols-12" : "grid lg:grid-cols-12"}>
        {/* Hero Left Column: Title, Description & CTAs (unobstructed 3D sphere on right) */}
        {heroMode && (
          <div className="mf-enter px-4 py-10 sm:px-6 lg:col-span-5 lg:py-14 lg:pl-8 lg:pr-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-[11px] font-bold text-zinc-200">
              <span className="h-1.5 w-1.5 rounded-full bg-lime-300" />
              {projects.length} Open-Source Projects • Community Hub
            </span>

            <h1 className="mt-5 text-4xl font-extrabold tracking-[-0.04em] text-white sm:text-5xl lg:text-6xl lg:leading-[0.98]">
              Build beyond{" "}
              <span className="underline decoration-lime-300 decoration-4 underline-offset-4">
                tutorials.
              </span>
            </h1>

            <p className="mt-5 max-w-md text-sm leading-relaxed text-zinc-300 sm:text-base">
              Pick any of the 99 starter folders inside{" "}
              <code className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-lime-300">
                projects/
              </code>{" "}
              ({beginnerCount} Beginner, {intermediateCount} Intermediate, {advancedCount} Advanced),
              claim an open issue, and ship your first Pull Request together.
            </p>

            {dataSummary && (
              <div className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2 text-[11px] font-semibold text-zinc-300">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-300" />
                <span>{dataSummary.totalOpenIssues.toLocaleString()} Open Issues</span>
                <span>•</span>
                <span>{dataSummary.totalOpenPrs.toLocaleString()} Open PRs</span>
                <span>•</span>
                <span>{dataSummary.uniqueAssignedCoders} Assigned Coders</span>
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/projects"
                className="rounded-full bg-lime-300 px-6 py-2.5 text-sm font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
              >
                Explore {projects.length} Projects
              </Link>
              <Link
                href="/issues"
                className="rounded-full border border-zinc-700 bg-zinc-900 px-6 py-2.5 text-sm font-bold text-white hover:border-zinc-500 transition-colors"
              >
                Browse Open Issues →
              </Link>
              <a
                href="https://github.com/Akash-C17/projecthub/tree/main/projects"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs font-bold text-zinc-300 hover:border-zinc-600 hover:text-white transition-colors"
              >
                projects/ Folder ↗
              </a>
            </div>
          </div>
        )}

        <div
          className={`relative ${
            heroMode
              ? "h-[460px] sm:h-[540px] lg:col-span-7 lg:h-[620px]"
              : "h-[500px] sm:h-[600px] lg:col-span-8"
          }`}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              pointerRef.current.inside = false;
              dragRef.current.active = false;
              hoveredIdRef.current = null;
              setHoveredProject(null);
            }}
            className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
          />

          {/* Floating HUD Legend */}
          <div className="pointer-events-none absolute bottom-4 left-4 flex flex-wrap items-center gap-3 rounded-full border border-zinc-800 bg-zinc-950/85 px-3.5 py-1.5 text-[11px] text-zinc-300 backdrop-blur">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              Beginner
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Intermediate
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-lime-300" />
              Advanced
            </span>
            <span className="hidden text-zinc-500 sm:inline">
              • Drag to orbit, pinch to zoom, click node
            </span>
          </div>

          {/* Hover Tooltip */}
          {hoveredProject && (
            <div className="pointer-events-none absolute left-4 top-4 rounded-xl border border-zinc-700 bg-zinc-900/95 px-3.5 py-2 text-xs shadow-lg backdrop-blur">
              <span className="font-mono font-bold text-lime-300">
                #{String(hoveredProject.id).padStart(2, "0")}
              </span>{" "}
              <span className="font-bold text-white">{hoveredProject.name}</span>
              <span className="ml-2 text-zinc-400">({hoveredProject.difficulty})</span>
            </div>
          )}

          {/* Clean Corner Project Info Box (appears when a node is clicked or spun) */}
          {cornerBoxOpen && selectedProject && (
            <div className="absolute right-4 top-4 z-20 w-72 max-w-[calc(100%-2rem)] rounded-2xl border border-zinc-700/90 bg-zinc-950/90 p-4 text-xs shadow-2xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-lime-300">
                    #{String(selectedProject.id).padStart(2, "0")}
                  </span>
                  <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-200">
                    {selectedProject.difficulty}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCornerBoxOpen(false)}
                  aria-label="Close project info box"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
                >
                  ×
                </button>
              </div>

              <h4 className="mt-2 text-sm font-extrabold tracking-tight text-white">
                {selectedProject.name}
              </h4>
              <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-400">
                {selectedProject.repo}
              </p>

              {loadingLiveInfo ? (
                <div className="mt-2.5 space-y-1.5">
                  {selectedProject.description && (
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-zinc-300">
                      {selectedProject.description}
                    </p>
                  )}
                  <p className="text-[11px] text-zinc-400">
                    Fetching live GitHub details...
                  </p>
                </div>
              ) : liveInfo?.mode === "live" && liveInfo.stats ? (
                <div className="mt-2.5 space-y-2">
                  {(liveInfo.stats.description || selectedProject.description) && (
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-zinc-300">
                      {liveInfo.stats.description ?? selectedProject.description}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                    <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-lime-300">
                      ★ {liveInfo.stats.stars.toLocaleString()}
                    </span>
                    <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-sky-300">
                      {liveInfo.stats.openIssues} issues
                    </span>
                    {liveInfo.stats.language && (
                      <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-zinc-200">
                        {liveInfo.stats.language}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-2.5 space-y-1.5">
                  {selectedProject.description && (
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-zinc-300">
                      {selectedProject.description}
                    </p>
                  )}
                  {liveInfo?.notice && (
                    <p className="text-[11px] text-zinc-400">
                      {liveInfo.notice}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-3 flex items-center gap-2 border-t border-zinc-800 pt-3">
                {selectedProject.id <= 100 && (
                  <Link
                    href={`/projects/${selectedProject.id}`}
                    className="flex-1 rounded-full bg-lime-300 px-3 py-1.5 text-center text-[11px] font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
                  >
                    Live Details →
                  </Link>
                )}
                {selectedProject.id <= 100 && (
                  <a
                    href={`https://github.com/Akash-C17/projecthub/tree/main/projects/${String(selectedProject.id).padStart(2, "0")}-${selectedProject.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-center text-[11px] font-bold text-white hover:border-zinc-500 transition-colors"
                  >
                    Folder ↗
                  </a>
                )}
                {selectedOwnerRepo && (
                  <Link
                    href={`/issues?repo=${encodeURIComponent(selectedOwnerRepo)}`}
                    className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-center text-[11px] font-bold text-white hover:border-zinc-500 transition-colors"
                  >
                    Issues
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Core Inspector Panel (only on /explore-3d) */}
        {!heroMode && (
          <aside className="flex flex-col justify-between border-t border-zinc-800 bg-zinc-900/60 p-6 lg:col-span-4 lg:border-l lg:border-t-0">
            {selectedProject ? (
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-lime-300">
                    Selected Node #{String(selectedProject.id).padStart(2, "0")}
                  </span>
                  <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-[11px] font-bold text-zinc-200">
                    {selectedProject.difficulty}
                  </span>
                </div>

                <h3 className="mt-3 text-xl font-extrabold tracking-tight text-white">
                  {selectedProject.name}
                </h3>
                <p className="mt-1 font-mono text-xs text-zinc-400 break-all">
                  {selectedProject.repo}
                </p>

                <div className="mt-6 space-y-2.5">
                  {selectedProject.id <= 100 && (
                    <Link
                      href={`/projects/${selectedProject.id}`}
                      className="block w-full rounded-full bg-lime-300 px-4 py-2.5 text-center text-xs font-bold text-zinc-950 hover:bg-lime-400 transition-colors"
                    >
                      Open Live Details &amp; README →
                    </Link>
                  )}
                  {selectedOwnerRepo && (
                    <Link
                      href={`/issues?repo=${encodeURIComponent(selectedOwnerRepo)}`}
                      className="block w-full rounded-full border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-center text-xs font-bold text-white hover:border-zinc-500 transition-colors"
                    >
                      Inspect Open Issues
                    </Link>
                  )}
                  <a
                    href={selectedProject.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full rounded-full border border-zinc-800 px-4 py-2.5 text-center text-xs font-semibold text-zinc-300 hover:border-zinc-600 hover:text-white transition-colors"
                  >
                    View Repository on GitHub ↗
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-sm text-zinc-400">
                Click any glowing molecule node in the 3D lattice to inspect its repository.
              </p>
            )}

            <div className="mt-6 border-t border-zinc-800 pt-4 text-xs text-zinc-400">
              <p className="font-semibold text-zinc-200">Core Architecture</p>
              <p className="mt-1 leading-relaxed">
                Every node on the 3D spherical lattice maps to a real repository in your{" "}
                {projects.length}-project catalog, connected to its nearest neighbors around
                the MergeForge core.
              </p>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
