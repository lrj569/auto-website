#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { atomicWriteText } from '../src/lib/runtime.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

export function syncSharedRuntime(rootDir = repoRoot) {
  const sourceFile = path.join(rootDir, 'src', 'lib', 'runtime.mjs');
  if (!existsSync(sourceFile)) {
    throw new Error(`未找到核心运行时文件: ${sourceFile}`);
  }
  const sourceContent = readFileSync(sourceFile, 'utf8').replaceAll('\r\n', '\n');
  const skillDir = path.join(rootDir, 'skills', 'auto-website');
  if (!existsSync(path.join(skillDir, 'SKILL.md'))) throw new Error('缺少 auto-website 入口');
  const targetFile = path.join(skillDir, 'scripts', '_lib', 'runtime.mjs');
  mkdirSync(path.dirname(targetFile), { recursive: true });
  if (!existsSync(targetFile) || readFileSync(targetFile, 'utf8') !== sourceContent) {
    atomicWriteText(targetFile, sourceContent);
  }
  return [{ skill: 'auto-website', targetFile }];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const synced = syncSharedRuntime();
  console.log(`已同步独立运行时模块到 ${synced.length} 个技能目录:`);
  for (const item of synced) {
    console.log(`  - ${item.skill} -> ${path.relative(repoRoot, item.targetFile)}`);
  }
}
