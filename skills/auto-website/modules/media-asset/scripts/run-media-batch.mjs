#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync } from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteJson, loadWebSkillsEnv, resolveMediaApiConfig } from '../../../scripts/_lib/runtime.mjs';
import { validateMediaPlanObject } from './validate-media-plan.mjs';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function defaultJsonHttpClient(url, { method = 'GET', headers = {}, body = null, timeoutMs = 60000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`HTTP ${res.status} 返回非 JSON 响应: ${text.slice(0, 240)}`);
    }
    if (!res.ok && json?.code === undefined) {
      throw new Error(`HTTP ${res.status} 请求失败: ${text.slice(0, 240)}`);
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function defaultBinaryDownloader(url, destPath, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    mkdirSync(path.dirname(destPath), { recursive: true });
    const partPath = `${destPath}.part`;

    const fetchStream = (targetUrl, redirectsLeft) => {
      const client = targetUrl.startsWith('https:') ? https : http;
      const req = client.get(
        targetUrl,
        {
          headers: { 'User-Agent': BROWSER_UA },
          timeout: timeoutMs,
        },
        (res) => {
          if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            if (redirectsLeft <= 0) {
              reject(new Error('媒体下载重定向次数过多'));
              return;
            }
            const nextUrl = new URL(res.headers.location, targetUrl).toString();
            fetchStream(nextUrl, redirectsLeft - 1);
            return;
          }
          if (res.statusCode !== 200) {
            res.resume();
            reject(new Error(`媒体文件下载失败 (HTTP ${res.statusCode})`));
            return;
          }
          const out = createWriteStream(partPath);
          res.pipe(out);
          out.on('finish', () => {
            out.close(() => {
              try {
                const size = statSync(partPath).size;
                if (size <= 0) {
                  unlinkSync(partPath);
                  reject(new Error('下载的媒体文件大小为 0 字节'));
                  return;
                }
                renameSync(partPath, destPath);
                resolve({ bytes: size });
              } catch (err) {
                reject(err);
              }
            });
          });
          out.on('error', (err) => {
            try { unlinkSync(partPath); } catch { /* ignore */ }
            reject(err);
          });
        }
      );
      req.on('timeout', () => {
        req.destroy(new Error('媒体文件下载超时'));
      });
      req.on('error', (err) => {
        try { if (existsSync(partPath)) unlinkSync(partPath); } catch { /* ignore */ }
        reject(err);
      });
    };

    fetchStream(url, 5);
  });
}

function isFailedUpstreamStatus(status) {
  if (status === null || status === undefined) return false;
  if (typeof status === 'number') return status < 0 || status === 2 || status === 3;
  if (typeof status === 'string') return /^(?:fail|error|cancel|-1)/i.test(status.trim());
  return false;
}

function resolvePlanPath(projectDir, explicitPlan = '') {
  if (explicitPlan) return path.resolve(explicitPlan);
  const root = path.resolve(projectDir);
  const statePath = path.join(root, '.site-workspace', 'site-state.json');
  if (existsSync(statePath)) {
    const slug = JSON.parse(readFileSync(statePath, 'utf8')).slug;
    return path.join(root, '.site-workspace', 'media', `${slug}-media-plan.json`);
  }
  throw new Error('请通过 --plan 或 --project 指定目标媒体计划');
}

async function executeSingleSlot({
  entry,
  projectRoot,
  tasksDir,
  endpointConfig,
  httpClient,
  downloader,
  pollMs,
  timeoutMs,
}) {
  if (!endpointConfig.ready) {
    throw new Error(
      `[${entry.id}] 缺少 ${entry.type === 'image' ? 'IMAGE_API_*' : 'VIDEO_API_*'} 配置（请在 .env 中配置 BASE_URL、KEY 与 MODEL）`
    );
  }

  const recordPath = path.join(tasksDir, `${entry.id}.json`);
  const rawDest = path.resolve(projectRoot, entry.output.raw);
  const authHeaders = { Authorization: `Bearer ${endpointConfig.apiKey}` };

  let record = existsSync(recordPath) ? JSON.parse(readFileSync(recordPath, 'utf8')) : null;
  if (record?.status === 'downloaded' && existsSync(rawDest) && statSync(rawDest).size > 0) {
    return { id: entry.id, status: 'downloaded', skipped: true, rawPath: rawDest };
  }

  if (record?.status === 'submission-uncertain' && !record.taskId) {
    throw new Error(
      `[${entry.id}] 上次提交中断且未拿到 taskId (submission-uncertain)；为避免重复扣费，请核实或使用 reset-slot 重置`
    );
  }

  // Step 1: Submit
  if (!record || !record.taskId) {
    const body =
      entry.type === 'image'
        ? {
            prompt: String(entry.request.prompt),
            aspect_ratio: String(entry.request.aspect_ratio),
            resolution: String(entry.request.resolution || '2k'),
            quality: String(entry.request.quality || 'high'),
            output_format: String(entry.request.output_format || 'png'),
          }
        : {
            prompt: String(entry.request.prompt),
            aspect_ratio: String(entry.request.aspect_ratio),
            resolution: String(entry.request.resolution || '768p'),
            duration: Number(entry.request.duration || 10),
          };

    record = {
      id: entry.id,
      type: entry.type,
      status: 'submission-uncertain',
      request: body,
      submittedAt: new Date().toISOString(),
      attempt: (record?.attempt || 0) + 1,
    };
    atomicWriteJson(recordPath, record);

    const submitRes = await httpClient(endpointConfig.submitUrl, {
      method: 'POST',
      headers: authHeaders,
      body,
    });
    if (submitRes?.code !== 200 || !submitRes?.data?.task_id) {
      record.status = 'unexpected-submit-response';
      record.responseCode = submitRes?.code ?? null;
      record.upstreamMessage = submitRes?.message || '';
      atomicWriteJson(recordPath, record);
      throw new Error(`[${entry.id}] 提交未返回有效 task_id (code=${submitRes?.code})`);
    }
    record.status = 'submitted';
    record.taskId = String(submitRes.data.task_id);
    atomicWriteJson(recordPath, record);
  }

  // Step 2: Poll until generated
  const mediaField = entry.type === 'image' ? 'image_url' : 'video_url';
  const startedAt = Date.now();
  while (!record.upstreamMediaUrl) {
    const checkUrl = `${endpointConfig.checkUrlBase}?task_id=${encodeURIComponent(record.taskId)}`;
    const checkRes = await httpClient(checkUrl, { method: 'GET', headers: authHeaders });
    const upstreamStatus = checkRes?.data?.status;
    record.checkedAt = new Date().toISOString();
    record.upstreamStatus = upstreamStatus;

    if (checkRes?.code === 200 && isFailedUpstreamStatus(upstreamStatus)) {
      record.status = 'failed';
      record.upstreamMessage = checkRes?.message || '';
      atomicWriteJson(recordPath, record);
      throw new Error(`[${entry.id}] 上游生成任务失败 (status=${upstreamStatus}): ${record.upstreamMessage}`);
    }

    const foundUrl = checkRes?.data?.[mediaField];
    if (checkRes?.code === 200 && Number(upstreamStatus) === 1 && foundUrl) {
      record.status = 'generated';
      record.upstreamMediaUrl = String(foundUrl);
      atomicWriteJson(recordPath, record);
      break;
    }

    atomicWriteJson(recordPath, record);
    if (Date.now() - startedAt >= timeoutMs) {
      throw new Error(`[${entry.id}] 轮询超时 (${Math.round(timeoutMs / 1000)}s)，任务仍在处理中，稍后重新执行 run 可无缝续传`);
    }
    await sleep(pollMs);
  }

  // Step 3: Transfer to R2
  if (!record.r2Url) {
    const r2Res = await httpClient(endpointConfig.r2UploadUrl, {
      method: 'POST',
      headers: authHeaders,
      body: { url: record.upstreamMediaUrl },
    });
    if (r2Res?.code !== 200 || !r2Res?.data?.url) {
      throw new Error(`[${entry.id}] R2 转存未返回有效地址 (code=${r2Res?.code})`);
    }
    record.status = 'transferred';
    record.r2Url = String(r2Res.data.url);
    atomicWriteJson(recordPath, record);
  }

  // Step 4: Atomic Download
  const dl = await downloader(record.r2Url, rawDest);
  record.status = 'downloaded';
  record.downloadedBytes = dl.bytes;
  record.downloadedAt = new Date().toISOString();
  atomicWriteJson(recordPath, record);

  return { id: entry.id, status: 'downloaded', skipped: false, rawPath: rawDest, bytes: dl.bytes };
}

export async function runMediaBatch({
  projectDir,
  planPath = '',
  filterIds = null,
  envFile = null,
  homeDir = undefined,
  httpClient = defaultJsonHttpClient,
  downloader = defaultBinaryDownloader,
  pollMs = 2500,
  timeoutMs = 900000,
} = {}) {
  const resolvedPlanPath = resolvePlanPath(projectDir, planPath);
  const projectRoot = projectDir
    ? path.resolve(projectDir)
    : path.resolve(path.dirname(resolvedPlanPath), '..', '..');
  const plan = JSON.parse(readFileSync(resolvedPlanPath, 'utf8'));

  const validation = validateMediaPlanObject(plan);
  if (!validation.ok) {
    throw new Error(`媒体计划校验未通过:\n${validation.errors.join('\n')}`);
  }

  const { env } = loadWebSkillsEnv({ cwd: projectRoot, envFile, homeDir });
  const mediaApi = resolveMediaApiConfig(env);
  const tasksDir = path.join(projectRoot, '.site-workspace', 'media', 'tasks');
  mkdirSync(tasksDir, { recursive: true });

  const idSet = filterIds?.length ? new Set(filterIds) : null;
  const selected = plan.media.filter((item) => !idSet || idSet.has(item.id));

  // Topological ordering at submission kickoff (starting-material submitted first),
  // WITHOUT blocking wave2 behind wave1 polling/download because text-to-video & text-to-image
  // submit pure prompt payloads and can render concurrently upstream (~12 min saved per video site).
  const pairedIds = (item) => (Array.isArray(item.pairedWith) ? item.pairedWith : item.pairedWith ? [item.pairedWith] : []);
  const dependsOnSelected = (item) => pairedIds(item).some((pid) => !idSet || idSet.has(pid));
  const wave1 = selected.filter((item) => pairedIds(item).length === 0 || !dependsOnSelected(item));
  const wave2 = selected.filter((item) => pairedIds(item).length > 0 && dependsOnSelected(item));
  const orderedEntries = [...wave1, ...wave2];

  const maxConcurrency = Math.max(1, Number(env.MEDIA_BATCH_CONCURRENCY || 16));
  const results = new Array(orderedEntries.length);
  let cursor = 0;

  const worker = async () => {
    while (cursor < orderedEntries.length) {
      const idx = cursor;
      cursor += 1;
      const entry = orderedEntries[idx];
      results[idx] = await executeSingleSlot({
        entry,
        projectRoot,
        tasksDir,
        endpointConfig: entry.type === 'image' ? mediaApi.image : mediaApi.video,
        httpClient,
        downloader,
        pollMs,
        timeoutMs,
      });
    }
  };

  const workerCount = Math.min(maxConcurrency, orderedEntries.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return { ok: true, results };
}

export function resetMediaSlot({ projectDir, planPath = '', slotId, maxRetries = 2, force = false }) {
  if (!slotId) throw new Error('必须指定 --id <slot-id>');
  const resolvedPlanPath = resolvePlanPath(projectDir, planPath);
  const projectRoot = projectDir
    ? path.resolve(projectDir)
    : path.resolve(path.dirname(resolvedPlanPath), '..', '..');
  const plan = JSON.parse(readFileSync(resolvedPlanPath, 'utf8'));
  const entry = (plan.media || []).find((m) => m.id === slotId);
  if (!entry) throw new Error(`媒体计划中不存在槽位 "${slotId}"`);

  const tasksDir = path.join(projectRoot, '.site-workspace', 'media', 'tasks');
  const historyDir = path.join(tasksDir, 'history');
  mkdirSync(historyDir, { recursive: true });

  let priorAttempts = 0;
  for (let i = 1; i <= 10; i += 1) {
    if (existsSync(path.join(historyDir, `${slotId}.attempt-${i}.json`))) {
      priorAttempts = i;
    }
  }
  if (!force && priorAttempts >= maxRetries) {
    throw new Error(
      `槽位 "${slotId}" 已达到单槽位自动重绘上限 (${maxRetries} 次)，请人工检查提示词或加 --force 强制重置`
    );
  }

  const recordPath = path.join(tasksDir, `${slotId}.json`);
  if (existsSync(recordPath)) {
    const archivePath = path.join(historyDir, `${slotId}.attempt-${priorAttempts + 1}.json`);
    renameSync(recordPath, archivePath);
  }

  const rawPath = path.resolve(projectRoot, entry.output.raw);
  if (existsSync(rawPath)) {
    unlinkSync(rawPath);
  }

  return { slotId, archivedAttempt: priorAttempts + 1 };
}

export function extractVideoReviewFrames({ projectDir, planPath = '', filterIds = null }) {
  const resolvedPlanPath = resolvePlanPath(projectDir, planPath);
  const projectRoot = projectDir
    ? path.resolve(projectDir)
    : path.resolve(path.dirname(resolvedPlanPath), '..', '..');
  const plan = JSON.parse(readFileSync(resolvedPlanPath, 'utf8'));
  const framesDir = path.join(projectRoot, '.site-workspace', 'media', 'review-frames');
  mkdirSync(framesDir, { recursive: true });

  const idSet = filterIds?.length ? new Set(filterIds) : null;
  const videos = (plan.media || []).filter((m) => m.type === 'video' && (!idSet || idSet.has(m.id)));
  const extracted = [];

  for (const video of videos) {
    const rawPath = path.resolve(projectRoot, video.output.raw);
    if (!existsSync(rawPath)) continue;
    const timestamps = ['0.5', '5.0', '9.5'];
    const files = [];
    for (const ts of timestamps) {
      const outFrame = path.join(framesDir, `${video.id}-${ts}s.jpg`);
      execFileSync(
        'ffmpeg',
        ['-y', '-v', 'error', '-ss', ts, '-i', rawPath, '-frames:v', '1', '-q:v', '3', outFrame],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
      );
      files.push(outFrame);
    }
    extracted.push({ id: video.id, frames: files });
  }

  return extracted;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      project: { type: 'string' },
      plan: { type: 'string', default: '' },
      ids: { type: 'string', default: '' },
      id: { type: 'string', default: '' },
      'env-file': { type: 'string' },
      force: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  });

  const action = positionals[0] || 'status';
  const filterIds = values.ids
    ? values.ids
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : null;

  if (action === 'reset-slot') {
    const res = resetMediaSlot({
      projectDir: values.project,
      planPath: values.plan,
      slotId: values.id,
      force: values.force,
    });
    console.log(`已归档旧记录并重置槽位 "${res.slotId}" (历史尝试 #${res.archivedAttempt})`);
    process.exit(0);
  }

  if (action === 'extract-frames') {
    const extracted = extractVideoReviewFrames({
      projectDir: values.project,
      planPath: values.plan,
      filterIds,
    });
    console.log(JSON.stringify({ ok: true, extracted }, null, 2));
    process.exit(0);
  }

  if (action === 'run') {
    runMediaBatch({
      projectDir: values.project,
      planPath: values.plan,
      filterIds,
      envFile: values['env-file'] || null,
    })
      .then((summary) => {
        console.log(JSON.stringify(summary, null, 2));
      })
      .catch((err) => {
        console.error(`媒体批量生成失败: ${err.message}`);
        process.exit(1);
      });
  } else {
    const resolvedPlanPath = resolvePlanPath(values.project, values.plan);
    const plan = JSON.parse(readFileSync(resolvedPlanPath, 'utf8'));
    const report = validateMediaPlanObject(plan);
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exit(1);
  }
}
