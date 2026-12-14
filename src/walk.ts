import { lstat, open, readdir, stat } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';
import { isSupportedPolicyFile } from './parser.js';

export interface FilePair { relativePath: string; beforePath?: string; afterPath?: string; }

async function listFiles(root: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  const rootStat = await lstat(root);
  if (rootStat.isSymbolicLink()) {
    throw new Error(`Input root must not be a symbolic link: ${root}`);
  }
  if (rootStat.isFile()) {
    if (!isSupportedPolicyFile(root)) {
      throw new Error(`Unsupported policy file: ${root}; expected .json, .yaml, or .yml`);
    }
    files.set(basename(root), root);
    return files;
  }
  async function walk(dir: string): Promise<void> {
    // Pin each directory before reading it; Dirent metadata alone can go stale
    // before descent if an attacker swaps a directory for a symlink.
    const handle = await open(dir, 'r');
    try {
      const currentStat = await handle.stat();
      if (!currentStat.isDirectory() || (dir !== root && currentStat.dev !== rootStat.dev)) return;
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
        const full = join(dir, entry.name);
        // Do not follow symlinks: they can escape the input root or create cycles.
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) await walk(full);
        else if (entry.isFile() && isSupportedPolicyFile(full)) files.set(relative(root, full), full);
      }
    } finally {
      await handle.close();
    }
  }
  await walk(root);
  return files;
}

export async function pairInputs(before: string, after: string): Promise<FilePair[]> {
  const [beforeStat, afterStat] = await Promise.all([stat(before), stat(after)]);
  if (beforeStat.isFile() && afterStat.isFile()) {
    for (const path of [before, after]) {
      if (!isSupportedPolicyFile(path)) {
        throw new Error(`Unsupported policy file: ${path}; expected .json, .yaml, or .yml`);
      }
    }
    return [{ relativePath: basename(after), beforePath: before, afterPath: after }];
  }
  const [left, right] = await Promise.all([listFiles(before), listFiles(after)]);
  const keys = [...new Set([...left.keys(), ...right.keys()])].sort();
  if (keys.length === 0) {
    throw new Error('No supported policy files found; expected JSON or YAML inputs (.json, .yaml, or .yml)');
  }
  return keys.map((relativePath) => ({ relativePath, beforePath: left.get(relativePath), afterPath: right.get(relativePath) }));
}
