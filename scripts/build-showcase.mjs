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
const SPECIAL_DIR = path.join(ROOT, "special-projects");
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
const SPECIAL_JSON = path.resolve(
  getArg("--special-out") || path.join(path.dirname(OUT_JSON), "special-showcase.json")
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

async function resolveGitHubOwners(repoRelativePath) {
  const ownersMap = new Map();

  const addOwner = (username, avatarUrl, profileUrl) => {
    const clean = String(username || "").trim().replace(/^@/, "");
    if (!clean || clean.endsWith("[bot]") || ownersMap.has(clean.toLowerCase())) return;
    ownersMap.set(clean.toLowerCase(), {
      username: clean,
      avatarUrl: avatarUrl || `https://github.com/${clean}.png`,
      profileUrl: profileUrl || `https://github.com/${clean}`,
    });
  };

  if (TOKEN) {
    try {
      const res = await fetch(
        `https://api.github.com/repos/${HUB_REPO}/commits?path=${encodeURIComponent(
          repoRelativePath
        )}&per_page=30`,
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
          for (const c of commits) {
            const msg = String(c.commit?.message || "");
            const isMerge =
              (Array.isArray(c.parents) && c.parents.length > 1) ||
              msg.startsWith("Merge pull request #");
            const isStarterSeed =
              c.sha === "c75357d" ||
              msg.includes("99 starter project folders") ||
              msg.startsWith("Add 99 starter project folders");
            if (
              c.author?.login &&
              !c.author.login.endsWith("[bot]") &&
              !isMerge &&
              !isStarterSeed
            ) {
              addOwner(c.author.login, c.author.avatar_url, c.author.html_url);
            }
          }
        }
      }
    } catch {
      // Fall back to local git log
    }
  }

  if (ownersMap.size === 0) {
    try {
      const out = execFileSync(
        "git",
        ["log", "--no-merges", "-n", "20", "--format=%h|%an|%s", "--", repoRelativePath],
        { cwd: ROOT, encoding: "utf8" }
      );
      const lines = out
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        const [sha = "", author = "", subject = ""] = line.split("|");
        const isStarterSeed =
          sha.startsWith("c75357d") ||
          subject.includes("99 starter project folders") ||
          subject.startsWith("Add 99 starter project folders");
        if (author && !author.includes("[bot]") && !isStarterSeed) {
          const clean = author.replace(/^@/, "").trim();
          if (/^[\w-]+$/.test(clean)) {
            addOwner(clean, `https://github.com/${clean}.png`, `https://github.com/${clean}`);
          }
        }
      }
    } catch {
      // Ignore git log failures
    }
  }

  return Array.from(ownersMap.values());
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

    const ownersMap = new Map();
    const pushOwner = (u) => {
      const username = String(u?.username ?? u ?? "").trim().replace(/^@/, "");
      if (!username || ownersMap.has(username.toLowerCase())) return;
      ownersMap.set(username.toLowerCase(), {
        username,
        avatarUrl: u?.avatarUrl || `https://github.com/${username}.png`,
        profileUrl: u?.profileUrl || `https://github.com/${username}`,
      });
    };

    if (Array.isArray(manifest.owners)) {
      for (const entry of manifest.owners) pushOwner(entry);
    }
    if (typeof manifest.owner === "string" && manifest.owner.trim()) {
      pushOwner(manifest.owner);
    }
    const gitOwners = await resolveGitHubOwners(`projects/${folderName}`);
    for (const entry of gitOwners) pushOwner(entry);

    const owners = Array.from(ownersMap.values());
    const owner = owners[0] ?? null;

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
      owners,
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

  // Build Special & Unique Community Projects from special-projects/
  const specialShowcase = [];
  if (await exists(SPECIAL_DIR)) {
    const specialEntries = await fs.readdir(SPECIAL_DIR, { withFileTypes: true });
    for (const entry of specialEntries) {
      if (!entry.isDirectory()) continue;
      const slug = entry.name;
      const folderPath = path.join(SPECIAL_DIR, slug);
      const files = (await fs.readdir(folderPath)).filter(
        (f) => f !== ".DS_Store" && f !== "README.md"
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
        await copyDir(webRoot, path.join(LIVE_OUT, "special", slug));
      }

      const ownersMap = new Map();
      const pushOwner = (u) => {
        const username = String(u?.username ?? u ?? "").trim().replace(/^@/, "");
        if (!username || ownersMap.has(username.toLowerCase())) return;
        ownersMap.set(username.toLowerCase(), {
          username,
          avatarUrl: u?.avatarUrl || `https://github.com/${username}.png`,
          profileUrl: u?.profileUrl || `https://github.com/${username}`,
        });
      };
      if (Array.isArray(manifest.owners)) {
        for (const u of manifest.owners) pushOwner(u);
      }
      if (typeof manifest.owner === "string" && manifest.owner.trim()) {
        pushOwner(manifest.owner);
      }
      const gitOwners = await resolveGitHubOwners(`special-projects/${slug}`);
      for (const u of gitOwners) pushOwner(u);

      const owners = Array.from(ownersMap.values());
      const hostedUrl = webRoot ? `${LIVE_BASE_URL}/special/${slug}/` : null;
      const liveUrl =
        typeof manifest.liveUrl === "string" && manifest.liveUrl.trim()
          ? manifest.liveUrl.trim()
          : hostedUrl;

      const title =
        typeof manifest.title === "string" && manifest.title.trim()
          ? manifest.title.trim()
          : slug
              .split("-")
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(" ");

      specialShowcase.push({
        slug,
        title,
        category:
          typeof manifest.category === "string" && manifest.category.trim()
            ? manifest.category.trim()
            : "Community Build",
        summary:
          typeof manifest.summary === "string" && manifest.summary.trim()
            ? manifest.summary.trim()
            : "Original community project submitted via MergeForge.",
        stack: Array.isArray(manifest.stack) ? manifest.stack.slice(0, 6) : [],
        owners,
        liveUrl,
        hostedOnPages: Boolean(webRoot && liveUrl === hostedUrl),
        sourceUrl: `https://github.com/${HUB_REPO}/tree/main/special-projects/${slug}`,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  specialShowcase.sort((a, b) => a.title.localeCompare(b.title));
  await fs.mkdir(path.dirname(SPECIAL_JSON), { recursive: true });
  await fs.writeFile(SPECIAL_JSON, JSON.stringify(specialShowcase, null, 2) + "\n", "utf8");
  console.log(`Generated ${SPECIAL_JSON} (${specialShowcase.length} special projects)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
