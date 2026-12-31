import { createHash, randomUUID } from 'node:crypto';
import {
  existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync,
  renameSync, rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';

export const moduleNames = [
  'seo-research', 'seo-copywriter', 'astro-ui', 'media-asset', 'google-oauth', 'page-expansion', 'site-deployer',
];

const required = [
  'SKILL.md', 'agents/openai.yaml', 'references/default-pricing.json',
  'references/workflow-state-contract.md', 'scripts/_lib/runtime.mjs', 'scripts/_lib/bundle.mjs',
  'scripts/check-update.mjs', 'scripts/bootstrap-site.mjs', 'scripts/site-state.mjs',
  'templates/template-manifest.json', 'templates/nest-template-astro/package.json',
  'templates/nest-template-astro/website-config.js', 'templates/nest-template-astro/src/pages/index.astro',
  ...moduleNames.map(name => 'modules/' + name + '/instructions.md'),
  ...[
    'seo-research/fetch-serper.mjs', 'seo-research/fetch-competitor-seo.mjs',
    'seo-research/fetch-dataforseo.mjs', 'seo-research/validate-research-plan.mjs',
    'seo-copywriter/prepare-copy-context.mjs', 'seo-copywriter/validate-copy-docs.mjs',
    'astro-ui/extract-copy-payload.mjs', 'astro-ui/select-design-system.mjs', 'astro-ui/validate-ui-delivery.mjs',
    'media-asset/compress-media.py', 'media-asset/configure-brand-share.py', 'media-asset/extract-decorative-png.py',
    'media-asset/run-media-batch.mjs', 'media-asset/validate-media-plan.mjs',
    'google-oauth/create-oauth-client.mjs', 'google-oauth/save-client-id.mjs',
    'page-expansion/audit-expansion-pages.mjs',
    'site-deployer/deploy-site.mjs', 'site-deployer/cloudflare-dns.mjs',
    'site-deployer/github-vercel-ssl.mjs', 'site-deployer/google-services.mjs',
  ].map(file => 'modules/' + file.replace('/', '/scripts/')),
  ...['astro', 'colors', 'landing', 'motion', 'styles', 'typography', 'ui-reasoning', 'ux-guidelines']
    .map(name => 'modules/astro-ui/data/' + name + '.csv'),
  ...[
    'seo-research/intent-and-matrix-rules', 'seo-research/quality-rubric', 'seo-research/report-and-plan-template',
    'seo-copywriter/american-english-and-boundaries', 'seo-copywriter/homepage-copy-review-rubric',
    'seo-copywriter/three-page-copy-templates', 'astro-ui/editorial-and-technical-boundaries',
    'media-asset/art-direction-and-anti-ai-slop',
    'page-expansion/prompts-vs-review-patterns',
  ].map(file => 'modules/' + file.replace('/', '/references/') + '.md'),
];

function excluded(name) {
  return /^(?:\.env(?:\..*)?|\.git|__pycache__|node_modules|\.astro|dist|\.vercel|\.DS_Store|Thumbs\.db|.*\.pyc|.*\.tsbuildinfo)$/i.test(name)
    && name !== '.env.example';
}

export function checkPaths(files) {
  const seen = new Map();
  for (const file of files.keys()) {
    const parts = file.split('/');
    let current = '';
    for (const part of parts) {
      if (!part || /[\\:\0]|[. ]$/.test(part) || excluded(part)) throw new Error('非法包路径 ' + file);
      current = current ? current + '/' + part : part;
      const key = current.normalize('NFC').toLowerCase();
      if (seen.has(key) && seen.get(key) !== current) throw new Error('路径冲突 ' + file);
      seen.set(key, current);
    }
    if (/^(?:.*\/)?skill\.md$/i.test(file) && file !== 'SKILL.md') throw new Error('重复入口 ' + file);
  }
  for (const file of required) {
    if (!files.has(file)) throw new Error('缺少包文件 ' + file);
  }
}

export function blobId(content) {
  return createHash('sha1').update('blob ' + content.length + '\0').update(content).digest('hex');
}

export function scanFiles(root, { strict = false } = {}) {
  const files = new Map();
  function visit(dir, prefix) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = prefix + entry.name;
      if (entry.isSymbolicLink()) throw new Error('拒绝链接 ' + file);
      if (excluded(entry.name)) {
        if (strict && /^\.env/i.test(entry.name)) throw new Error('包内含个人配置 ' + file);
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full, file + '/');
      else if (entry.isFile()) files.set(file, blobId(readFileSync(full)));
      else throw new Error('不支持的文件类型 ' + file);
    }
  }
  if (lstatSync(root).isSymbolicLink()) throw new Error('拒绝链接目录 ' + root);
  visit(root, '');
  return files;
}

export function validatePackage(root, strict = true) {
  const files = scanFiles(root, { strict });
  checkPaths(files);
  const entry = readFileSync(path.join(root, 'SKILL.md'), 'utf8');
  const header = entry.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  if (!/^name:\s*["']?auto-website["']?\s*$/m.test(header) || !/^description:[ \t]+\S/m.test(header)) {
    throw new Error('auto-website 入口元数据无效');
  }
  for (const file of required) {
    if (files.get(file) === blobId(Buffer.alloc(0))) throw new Error('空文件 ' + file);
  }
  return files;
}

export function differences(local, remote) {
  return [...new Set([...local.keys(), ...remote.keys()])].filter(file => local.get(file) !== remote.get(file));
}

// Only regular files seen in the scan can be removed. Keep private files even inside retired directories.
export function syncPackage(source, target, expected = validatePackage(source)) {
  if (path.basename(target) !== 'auto-website') throw new Error('无效的目标路径 ' + target);
  mkdirSync(target, { recursive: true });
  if (realpathSync(source) === realpathSync(target)) throw new Error('不能覆盖源目录');
  const local = scanFiles(target);
  const changed = differences(local, expected);
  const parents = new Set();
  for (const file of changed) {
    if (expected.has(file)) continue;
    unlinkSync(path.join(target, file));
    for (let dir = path.dirname(file); dir !== '.'; dir = path.dirname(dir)) parents.add(dir);
  }
  for (const dir of [...parents].sort().reverse()) {
    try { rmdirSync(path.join(target, dir)); }
    catch (error) { if (error.code !== 'ENOTEMPTY') throw error; }
  }
  const last = ['scripts/_lib/runtime.mjs', 'scripts/_lib/bundle.mjs', 'scripts/check-update.mjs', 'SKILL.md'];
  for (const file of changed.sort((a, b) => last.indexOf(a) - last.indexOf(b))) {
    if (!expected.has(file)) continue;
    const bytes = readFileSync(path.join(source, file));
    if (blobId(bytes) !== expected.get(file)) throw new Error('来源文件已变化 ' + file);
    const dest = path.join(target, file);
    mkdirSync(path.dirname(dest), { recursive: true });
    const tmp = dest + '.' + randomUUID() + '.tmp';
    try {
      writeFileSync(tmp, bytes, { flag: 'wx' });
      renameSync(tmp, dest);
    } finally {
      if (existsSync(tmp)) unlinkSync(tmp);
    }
  }
  if (differences(validatePackage(target, false), expected).length) throw new Error('同步后文件不一致 ' + target);
  return changed;
}
