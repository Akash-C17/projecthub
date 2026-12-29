/**
 * Scans `projects/` folders for completed implementations (anything beyond the
 * starter `README.md`) and generates `public/showcase.json` (and optionally
 * copies static web builds into `--live-out <dir>` for GitHub Pages hosting).
 *
 * Ownership resolution order for each completed project folder:
 *   1. `projects/<folder>/mergeforge.json` -> `{ owner, liveUrl, summary, stack }`
 *   2. GitHub API latest commit author for `projects/<folder>` (when GITHUB_TOKEN is set)
 *   3. Local `git log` author name for `projects/<folder>`
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const PROJECTS_DIR = path.join(ROOT, "projects");
const CATALOG_PATH = path.join(ROOT, "src", "data", "projects.json");
const HUB_REPO = process.env.HUB_REPO || "Akash-C17/projecthub";
const TOKEN = process.env.GITHUB_TOKEN || "";
const LIVE_BASE_URL =
  process.env.LIVE_BASE_URL || "https://akash-c17.github.io/projecthub/live";

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
}

const OUT_JSON = path.resolve(
  getArg("--out") || path.join(ROOT, "public", "showcase.json")
);
const LIVE_OUT = getArg("--live-out") ? path.resolve(getArg("--live-out")) : null;

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function resolveWebRoot(folderPath) {
  const candidates = ["dist", "build", "out", "public", "."];
  for (const rel of candidates) {
    const dir = rel === "." ? folderPath : path.join(folderPath, rel);
    if (await exists(path.join(dir, "index.html"))) {
      return dir;
    }
  }
  return null;
}

async function resolveGitHubOwner(folderName) {
  if (TOKEN) {
    try {
      const res = await fetch(
        `https://api.github.com/repos/${HUB_REPO}/commits?path=${encodeURIComponent(
          `projects/${folderName}`
        )}&per_page=10`,
        {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${TOKEN}`,
            "User-Agent": "mergeforge-showcase",
          },
        }
      );
      if (res.ok) {
        const commits = await res.json();
        if (Array.isArray(commits)) {
          const nonBot = commits.find(
            (c) =>
              c.author?.login &&
              !c.author.login.endsWith("[bot]") &&
              !String(c.commit?.message || "").startsWith("Add 99 starter project folders")
          );
          if (nonBot?.author?.login) {
            return {
              username: nonBot.author.login,
              avatarUrl: nonBot.author.avatar_url || `https://github.com/${nonBot.author.login}.png`,
              profileUrl: nonBot.author.html_url || `https://github.com/${nonBot.author.login}`,
            };
          }
        }
      }
    } catch {
      // Fall back to local git log
    }
  }

  try {
    const out = execFileSync(
      "git",
      ["log", "-n", "5", "--format=%an|%s", "--", `projects/${folderName}`],
      { cwd: ROOT, encoding: "utf8" }
    );
    const lines = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      const [author, subject = ""] = line.split("|");
      if (
        author &&
        !author.includes("[bot]") &&
        !subject.startsWith("Add 99 starter project folders")
      ) {
        const clean = author.replace(/^@/, "").trim();
        if (/^[\w-]+$/.test(clean)) {
          return {
            username: clean,
            avatarUrl: `https://github.com/${clean}.png`,
            profileUrl: `https://github.com/${clean}`,
          };
        }
        return { username: author, avatarUrl: null, profileUrl: null };
      }
    }
  } catch {
    // Ignore git log failures
  }

  return null;
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function main() {
  const catalogRaw = await fs.readFile(CATALOG_PATH, "utf8");
  const catalog = JSON.parse(catalogRaw);
  const byId = new Map(catalog.map((p) => [p.id, p]));

  if (!(await exists(PROJECTS_DIR))) {
    await fs.mkdir(path.dirname(OUT_JSON), { recursive: true });
    await fs.writeFile(OUT_JSON, "[]\n", "utf8");
    return;
  }

  const entries = await fs.readdir(PROJECTS_DIR, { withFileTypes: true });
  const showcase = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const folderName = entry.name;
    const match = folderName.match(/^(\d+)-(.+)$/);
    if (!match) continue;

    const projectId = Number(match[1]);
    const project = byId.get(projectId);
    if (!project) continue;

    const folderPath = path.join(PROJECTS_DIR, folderName);
    const files = (await fs.readdir(folderPath)).filter(
      (f) => f !== "README.md" && f !== ".DS_Store"
    );
    if (files.length === 0) continue;

    let manifest = {};
    const manifestPath = path.join(folderPath, "mergeforge.json");
    if (await exists(manifestPath)) {
      try {
        manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
      } catch {
        manifest = {};
      }
    }

    const webRoot = await resolveWebRoot(folderPath);
    if (webRoot && LIVE_OUT) {
      await copyDir(webRoot, path.join(LIVE_OUT, folderName));
    }

    let owner = null;
    if (typeof manifest.owner === "string" && manifest.owner.trim()) {
      const username = manifest.owner.trim().replace(/^@/, "");
      owner = {
        username,
        avatarUrl: `https://github.com/${username}.png`,
        profileUrl: `https://github.com/${username}`,
      };
    } else {
      owner = await resolveGitHubOwner(folderName);
    }

    const hostedUrl = webRoot ? `${LIVE_BASE_URL}/${folderName}/` : null;
    const liveUrl =
      typeof manifest.liveUrl === "string" && manifest.liveUrl.trim()
        ? manifest.liveUrl.trim()
        : hostedUrl;

    showcase.push({
      id: project.id,
      slug: project.slug,
      folder: folderName,
      name: project.name,
      difficulty: project.difficulty,
      summary:
        typeof manifest.summary === "string" && manifest.summary.trim()
          ? manifest.summary.trim()
          : project.description || "",
      stack: Array.isArray(manifest.stack) ? manifest.stack.slice(0, 6) : [],
      owner,
      liveUrl,
      hostedOnPages: Boolean(webRoot && liveUrl === hostedUrl),
      sourceUrl: `https://github.com/${HUB_REPO}/tree/main/projects/${folderName}`,
      updatedAt: new Date().toISOString(),
    });
  }

  showcase.sort((a, b) => a.id - b.id);
  await fs.mkdir(path.dirname(OUT_JSON), { recursive: true });
  await fs.writeFile(OUT_JSON, JSON.stringify(showcase, null, 2) + "\n", "utf8");
  console.log(`Generated ${OUT_JSON} (${showcase.length} showcased projects)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
