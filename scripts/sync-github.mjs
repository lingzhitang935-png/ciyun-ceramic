/**
 * Zero-dependency Node.js GitHub Sync Script for 《瓷韵 · 一窑天青》
 * Atomically syncs:
 *   1. Full source code -> `source` branch (src/, public/models/, blender/, configs, workflow)
 *   2. Built production `dist/` -> `main` branch (keeps GitHub Pages live immediately with zero downtime!)
 *
 * Usage:
 *   node scripts/sync-github.mjs <path-to-token-file> [commit message]
 */

import fs from 'node:fs';
import path from 'node:path';

const OWNER = 'lingzhitang935-png';
const REPO = 'ciyun-ceramic';
const ROOT = process.cwd();

const tokenFile = process.argv[2];
const commitMessage = process.argv[3] || `chore: sync source & live site (${new Date().toISOString().slice(0, 16)})`;

if (!tokenFile || !fs.existsSync(tokenFile)) {
  console.error('Missing GitHub token file path.');
  process.exit(1);
}

const token = fs.readFileSync(tokenFile, 'utf8').trim();
if (!token) {
  console.error('GitHub token file is empty.');
  process.exit(1);
}

async function ghApi(endpoint, method = 'GET', body = undefined) {
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub API ${method} ${endpoint} failed (${res.status}): ${errText.slice(0, 300)}`);
  }
  return res.json();
}

const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git']);
const IGNORE_FILES = new Set(['ciyun-ceramic-dist.zip', '.env', '.env.local']);

function collectFiles(baseDir, currentDir = baseDir, results = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      collectFiles(baseDir, full, results);
    } else if (entry.isFile()) {
      if (IGNORE_FILES.has(entry.name)) continue;
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      results.push({ full, rel });
    }
  }
  return results;
}

async function pushFolderToBranch(branchName, files, message) {
  console.log(`\nSyncing ${files.length} files to branch '${branchName}'...`);

  let parentSha = null;
  try {
    const refData = await ghApi(`/git/ref/heads/${branchName}`);
    parentSha = refData.object.sha;
  } catch {
    // Branch does not exist yet — create orphan/root commit or branch off main
    try {
      const mainRef = await ghApi('/git/ref/heads/main');
      parentSha = mainRef.object.sha;
    } catch {
      parentSha = null;
    }
  }

  const treeItems = [];
  for (const f of files) {
    const buf = fs.readFileSync(f.full);
    const blob = await ghApi('/git/blobs', 'POST', {
      content: buf.toString('base64'),
      encoding: 'base64',
    });
    treeItems.push({
      path: f.rel,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
    process.stdout.write('.');
  }
  console.log(' blobs uploaded.');

  const tree = await ghApi('/git/trees', 'POST', { tree: treeItems });
  const commit = await ghApi('/git/commits', 'POST', {
    message,
    tree: tree.sha,
    parents: parentSha ? [parentSha] : [],
  });

  // Update existing branch ref or create it if new
  let refExists = false;
  try {
    await ghApi(`/git/ref/heads/${branchName}`);
    refExists = true;
  } catch {
    refExists = false;
  }

  if (refExists) {
    await ghApi(`/git/refs/heads/${branchName}`, 'PATCH', {
      sha: commit.sha,
      force: true,
    });
  } else {
    await ghApi('/git/refs', 'POST', {
      ref: `refs/heads/${branchName}`,
      sha: commit.sha,
    });
  }

  console.log(`[OK] Branch '${branchName}' updated -> ${commit.sha.slice(0, 7)}`);
}

async function main() {
  // 1. Push full source code to `source` branch
  const sourceFiles = collectFiles(ROOT);
  await pushFolderToBranch('source', sourceFiles, `${commitMessage} [source]`);

  // 2. Push built static dist/ to `main` branch (auto-deploys GitHub Pages!)
  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ folder not found. Run `npm.cmd run build` first.');
  }
  const distFiles = collectFiles(distDir);
  // Keep README.md on main so the repo homepage stays clean
  await pushFolderToBranch('main', distFiles, `${commitMessage} [pages-dist]`);

  console.log('\nAll synced! Live site: https://lingzhitang935-png.github.io/ciyun-ceramic/');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
