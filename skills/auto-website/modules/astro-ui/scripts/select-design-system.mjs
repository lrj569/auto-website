#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { atomicWriteJson, getStyleLedgerPath, toSlug } from '../../../scripts/_lib/runtime.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '..', 'data');

const BANNED_SAAS_STYLE_IDS = new Set([
  'editorial-grid-magazine',
  'minimalist-monochrome',
  'e-ink-paper',
  'bold-typography-mobile-poster',
  'academia-scholarly-mobile',
  'brutalism',
  'neubrutalism',
  'kinetic-brutalism-mobile',
  'neo-brutalism-mobile',
  'anti-polish-raw-aesthetic',
  'gen-z-chaos-maximalism',
  'pixel-art',
  'memphis-design',
  'retro-futurism',
  'vaporwave',
  'y2k-aesthetic',
  'vintage-analog-retro-film',
  'skeuomorphism',
  'bauhaus',
  'terminal-cli-mobile',
  'cyberpunk-mobile-hud',
  'chromatic-aberration-rgb-split',
]);

const BANNED_SAAS_FONT_RE =
  /\b(?:serif|script|pixel|comic|handwritten|editorial|magazine|brutalist|academic|archival|wedding|restaurant|art\s*deco|playfair|cormorant|bodoni|newsreader|garamond|crimson|cinzel|abril|baskerville|merriweather|lora|calistoga|caveat|amatic|great\s*vibes|press\s*start|vt323)\b/i;

export function parseCsv(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.replace(/\r$/, ''));
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((v) => v.length > 0)) rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((vals) => {
    const obj = {};
    for (let j = 0; j < headers.length; j += 1) {
      obj[headers[j]] = (vals[j] ?? '').trim();
    }
    return obj;
  });
}

function tokenize(input) {
  return String(input ?? '')
    .toLowerCase()
    .split(/[^a-z0-9+#.-]+/)
    .filter((t) => t.length >= 2);
}

function scoreRow(row, tokens, fields) {
  if (!tokens.length) return 1;
  const haystacks = fields.map((f) => String(row[f] ?? '').toLowerCase());
  let score = 0;
  for (const token of tokens) {
    for (let idx = 0; idx < haystacks.length; idx += 1) {
      const weight = idx === 0 ? 4 : idx === 1 ? 3 : 1.5;
      if (haystacks[idx].includes(token)) {
        score += weight;
      }
    }
  }
  return score;
}

function clampDial(val, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(10, Math.round(num)));
}

function parseHexLuminance(hex) {
  const clean = String(hex ?? '').trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isDarkHexColor(hex) {
  const lum = parseHexLuminance(hex);
  return lum !== null && lum < 0.35;
}

function normalizeHexOverride(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(withHash)) {
    throw new Error(`无效的十六进制颜色值: "${raw}"（示例: #0B0C0F）`);
  }
  return withHash.toUpperCase();
}

function buildSelfHostedFontStack(pairingRow) {
  const heading = pairingRow?.['Heading Font'] || 'Space Grotesk';
  const body = pairingRow?.['Body Font'] || 'Plus Jakarta Sans';
  return {
    pairingName: pairingRow?.['Font Pairing Name'] || `${heading} + ${body}`,
    category: pairingRow?.Category || 'Modern Sans',
    headingFont: heading,
    bodyFont: body,
    moodKeywords: pairingRow?.['Mood/Style Keywords'] || '',
    cssVariables: {
      '--font-display': `"${heading}", "Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
      '--font-body': `"${body}", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
    },
    templateRule:
      'NEVER add render-blocking fonts.googleapis.com or fonts.gstatic.com <link> tags to BaseLayout.astro; apply local @fontsource imports or curated CSS variable stacks in src/styles/globals.css.',
  };
}

export function loadStyleLedger(homeDir = os.homedir()) {
  const ledgerPath = getStyleLedgerPath(homeDir);
  if (!existsSync(ledgerPath)) {
    return { path: ledgerPath, entries: [] };
  }
  try {
    const parsed = JSON.parse(readFileSync(ledgerPath, 'utf8'));
    return {
      path: ledgerPath,
      entries: Array.isArray(parsed?.entries) ? parsed.entries : [],
    };
  } catch {
    return { path: ledgerPath, entries: [] };
  }
}

export function selectDesignSystem({
  projectDir,
  query = '',
  slug = '',
  brandName = '',
  keywordKind = '',
  toolPlacement = 'auto',
  mode = 'auto',
  tokenOverrides = {},
  variance = 8,
  motion = 7,
  density = 5,
  spatialSignature = '',
  homeDir = os.homedir(),
  persistLedger = true,
} = {}) {
  const resolvedProject = projectDir ? path.resolve(projectDir) : null;
  let state = null;
  let copyPayload = null;
  if (resolvedProject) {
    const statePath = path.join(resolvedProject, '.site-workspace', 'site-state.json');
    if (existsSync(statePath)) {
      state = JSON.parse(readFileSync(statePath, 'utf8'));
    }
    const candidateSlug = slug || state?.slug || '';
    if (candidateSlug) {
      const payloadPath = path.join(resolvedProject, '.site-workspace', 'design', `${candidateSlug}-copy-payload.json`);
      if (existsSync(payloadPath)) {
        try {
          copyPayload = JSON.parse(readFileSync(payloadPath, 'utf8'));
        } catch {
          copyPayload = null;
        }
      }
    }
  }

  const effectiveSlug = slug || state?.slug || copyPayload?.slug || toSlug(brandName || query || 'saas-site');
  const effectiveBrand = brandName || state?.brandName || copyPayload?.brandName || effectiveSlug;
  const rawKeywordKind = String(
    keywordKind || state?.keywordKind || copyPayload?.keywordKind || 'model'
  )
    .trim()
    .toLowerCase();
  const effectiveKeywordKind = ['model', 'mixed', 'demand'].includes(rawKeywordKind)
    ? rawKeywordKind
    : 'model';
  const effectiveQuery =
    query ||
    [
      state?.keyword || state?.primaryKeyword || copyPayload?.primaryKeyword,
      effectiveKeywordKind !== 'demand' ? 'creative ai studio video media' : 'modern saas interactive workspace',
    ]
      .filter(Boolean)
      .join(' ');

  const dials = {
    variance: clampDial(variance, 8),
    motion: clampDial(motion, 7),
    density: clampDial(density, 5),
  };

  const styles = parseCsv(readFileSync(path.join(dataDir, 'styles.csv'), 'utf8')).filter((row) => {
    if (String(row.Status || '').toLowerCase() === 'deprecated') return false;
    if (String(row.Type || '').toLowerCase() === 'mobile') return false;
    const sid = row['Style ID'] || toSlug(row['Style Category'] || '');
    if (BANNED_SAAS_STYLE_IDS.has(sid)) return false;
    if (/\b(?:magazine|newspaper|broadsheet|brutalist|zine|hand-drawn)\b/i.test(`${row['Style Category']} ${row.Keywords}`)) {
      return false;
    }
    return true;
  });
  const colors = parseCsv(readFileSync(path.join(dataDir, 'colors.csv'), 'utf8'));
  const rawTypography = parseCsv(readFileSync(path.join(dataDir, 'typography.csv'), 'utf8'));
  const saasTypography = rawTypography.filter((row) => {
    const combined = `${row['Font Pairing Name']} ${row.Category} ${row['Heading Font']} ${row['Body Font']} ${row['Mood/Style Keywords']}`;
    if (BANNED_SAAS_FONT_RE.test(combined)) return false;
    if (/\b(?:Noto\s+(?:Sans|Serif|Naskh)\s+(?:JP|KR|TC|SC|Arabic|Thai|Hebrew)|Be\s+Vietnam)\b/i.test(combined)) {
      return false;
    }
    return true;
  });
  const typography = saasTypography.length > 0 ? saasTypography : rawTypography;
  const motionPresets = parseCsv(readFileSync(path.join(dataDir, 'motion.csv'), 'utf8'));
  const reasoning = parseCsv(readFileSync(path.join(dataDir, 'ui-reasoning.csv'), 'utf8'));
  const astroGuidelines = parseCsv(readFileSync(path.join(dataDir, 'astro.csv'), 'utf8'));

  const ledger = loadStyleLedger(homeDir);
  const recentOtherEntries = ledger.entries
    .filter((entry) => entry.slug !== effectiveSlug)
    .slice(-6);

  const recentStyleIds = new Set(recentOtherEntries.map((e) => e.styleId).filter(Boolean));
  const recentPaletteIds = new Set(recentOtherEntries.map((e) => e.paletteId).filter(Boolean));
  const recentFontPairings = new Set(recentOtherEntries.map((e) => e.fontPairing).filter(Boolean));

  const normalizedPlacementArg = String(toolPlacement || 'auto').trim().toLowerCase();
  if (!['auto', 'second-module', 'inline-hero'].includes(normalizedPlacementArg)) {
    throw new Error(
      `无效的 --tool-placement "${toolPlacement}"（仅支持 auto、second-module 或 inline-hero）。`
    );
  }
  if (effectiveKeywordKind !== 'demand' && normalizedPlacementArg === 'inline-hero') {
    throw new Error(
      `模型/综合创作类站点 (keywordKind="${effectiveKeywordKind}") 禁止将生成表单塞入首屏 (inline-hero)，必须采用首屏纯视觉 Hero + 第二模块独立工作台 (second-module)。`
    );
  }
  let heroToolPlacement = 'second-module';
  if (effectiveKeywordKind === 'demand') {
    if (normalizedPlacementArg !== 'auto') {
      heroToolPlacement = normalizedPlacementArg;
    } else {
      const lastAnyPlacement = recentOtherEntries.at(-1)?.heroToolPlacement || '';
      const lastDemandPlacement =
        [...recentOtherEntries].reverse().find((e) => e.keywordKind === 'demand')?.heroToolPlacement || '';
      heroToolPlacement =
        lastAnyPlacement === 'inline-hero' || lastDemandPlacement === 'inline-hero'
          ? 'second-module'
          : 'inline-hero';
    }
  }

  const tokens = tokenize(effectiveQuery);
  const slugHash = [...effectiveSlug].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 9973, 7);

  const rankedStyles = styles
    .map((row, index) => {
      const styleId = row['Style ID'] || toSlug(row['Style Category'] || `style-${index}`);
      let score = scoreRow(row, tokens, ['Style Category', 'Keywords', 'Best For', 'AI Prompt Keywords']);
      if (dials.variance >= 7 && /\b(?:bento|spatial|glass|aurora|dimensional|motion|ai-native|modern|saas)\b/i.test(`${row['Style Category']} ${row.Keywords} ${row['Best For']}`)) {
        score += 2.5;
      }
      if (recentStyleIds.has(styleId)) {
        score -= 100;
      }
      // Deterministic tie-breaker seeded by slugHash so different slugs diversify naturally
      const jitter = ((slugHash + index * 37) % 19) * 0.05;
      return { row, styleId, score: score + jitter };
    })
    .sort((a, b) => b.score - a.score);

  const chosenStyle = rankedStyles[0]?.row || styles[0];
  const chosenStyleId = rankedStyles[0]?.styleId || 'modern-studio';
  const alternateStyles = rankedStyles.slice(1, 4).map((item) => ({
    styleId: item.styleId,
    name: item.row['Style Category'],
    keywords: item.row.Keywords,
  }));

  const normalizedModeArg = String(mode || 'auto').trim().toLowerCase();
  if (!['auto', 'dark', 'light'].includes(normalizedModeArg)) {
    throw new Error(`无效的 --mode "${mode}"（仅支持 auto、dark 或 light）。`);
  }
  const hasDarkIntent = /\b(?:dark|oled|noir|midnight|cinematic|night)\b/i.test(effectiveQuery);
  const hasLightIntent = /\b(?:light|daylight|bright)\b/i.test(effectiveQuery);
  const desiredColorMode =
    normalizedModeArg !== 'auto'
      ? normalizedModeArg
      : hasDarkIntent && !hasLightIntent
        ? 'dark'
        : hasLightIntent && !hasDarkIntent
          ? 'light'
          : 'auto';

  const rankedColors = colors
    .map((row, index) => {
      const paletteId = `palette-${row.No || index + 1}`;
      let score = scoreRow(row, tokens, ['Product Type', 'Notes']);
      const rowIsDark = isDarkHexColor(row.Background);
      if (desiredColorMode === 'dark') {
        score += rowIsDark ? 25 : -25;
      } else if (desiredColorMode === 'light') {
        score += !rowIsDark ? 25 : -25;
      }
      if (recentPaletteIds.has(paletteId)) {
        score -= 80;
      }
      const jitter = ((slugHash + index * 53) % 23) * 0.05;
      return { row, paletteId, score: score + jitter };
    })
    .sort((a, b) => b.score - a.score);

  const chosenColor = rankedColors[0]?.row || colors[0];
  const chosenPaletteId = rankedColors[0]?.paletteId || 'palette-1';
  const cleanedOverrides = {};
  for (const [k, v] of Object.entries(tokenOverrides || {})) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      cleanedOverrides[k] = normalizeHexOverride(v);
    }
  }
  const finalPaletteTokens = {
    primary: cleanedOverrides.primary || chosenColor.Primary,
    onPrimary: cleanedOverrides.onPrimary || chosenColor['On Primary'],
    secondary: cleanedOverrides.secondary || chosenColor.Secondary,
    onSecondary: cleanedOverrides.onSecondary || chosenColor['On Secondary'],
    accent: cleanedOverrides.accent || chosenColor.Accent,
    onAccent: cleanedOverrides.onAccent || chosenColor['On Accent'],
    background: cleanedOverrides.background || chosenColor.Background,
    foreground: cleanedOverrides.foreground || chosenColor.Foreground,
    card: cleanedOverrides.card || chosenColor.Card,
    cardForeground: cleanedOverrides.cardForeground || chosenColor['Card Foreground'],
    muted: cleanedOverrides.muted || chosenColor.Muted,
    mutedForeground: cleanedOverrides.mutedForeground || chosenColor['Muted Foreground'],
    border: cleanedOverrides.border || chosenColor.Border,
    ring: cleanedOverrides.ring || chosenColor.Ring,
  };

  const rankedFonts = typography
    .map((row, index) => {
      const pairingName = row['Font Pairing Name'] || `font-${index + 1}`;
      let score = scoreRow(row, tokens, ['Font Pairing Name', 'Category', 'Mood/Style Keywords', 'Best For']);
      if (recentFontPairings.has(pairingName)) {
        score -= 60;
      }
      const jitter = ((slugHash + index * 29) % 17) * 0.05;
      return { row, pairingName, score: score + jitter };
    })
    .sort((a, b) => b.score - a.score);

  const chosenFont = buildSelfHostedFontStack(rankedFonts[0]?.row || typography[0]);

  const matchedReasoning = reasoning
    .map((row) => ({ row, score: scoreRow(row, tokens, ['UI_Category', 'Color_Mood', 'Key_Effects', 'Reasoning']) }))
    .sort((a, b) => b.score - a.score)[0]?.row;

  const selectedMotion = motionPresets
    .filter((row) => {
      const tier = String(row['Intensity Tier'] || '').toLowerCase();
      if (dials.motion >= 7) return !tier.includes('minimal');
      if (dials.motion <= 3) return tier.includes('subtle') || tier.includes('minimal') || tier.includes('low');
      return true;
    })
    .slice(0, 4)
    .map((row) => ({
      category: row.Category,
      intensity: row['Intensity Tier'],
      trigger: row.Trigger,
      duration: row.Duration,
      easing: row.Easing,
      do: row.Do,
      dont: row["Don't"],
    }));

  const designSystem = {
    schemaVersion: '1.0.0',
    slug: effectiveSlug,
    brandName: effectiveBrand,
    keywordKind: effectiveKeywordKind,
    query: effectiveQuery,
    generatedAt: new Date().toISOString(),
    layoutArchitecture: {
      keywordKind: effectiveKeywordKind,
      heroToolPlacement,
      requiresDedicatedWorkspaceMedia: heroToolPlacement === 'second-module',
      mandate:
        heroToolPlacement === 'second-module'
          ? 'Module 1 (Hero <section>) MUST be a pure high-impact visual flagship stage (dedicated hero video/visual + H1 + Subtitle + visible Primary CTA -> /#tool) with ZERO form controls or <Generator /> inside Hero. Render the interactive <Generator /> workspace (<section id="tool">, with its own dedicated moduleId="workspace" preview media asset) as Module 2 immediately below Hero.'
          : 'Focused demand-tool above-the-fold workspace: combine concise H1 + Subtitle + interactive <Generator /> (id="tool") directly in the opening section for instant single-task utility execution.',
    },
    dials: {
      ...dials,
      interpretation: {
        variance:
          dials.variance >= 7
            ? 'High creative unpredictability: break 1280px symmetry, mix full-bleed 100vw & 1480-1720px canvases, invent site-specific spatial compositions and organic decorative cutout PNG accents.'
            : 'Balanced spatial variation with clean asymmetric rhythm.',
        motion:
          dials.motion >= 6
            ? 'Expressive desktop pre-viewport entrance choreography (IntersectionObserver lookahead, varied per module); strict zero scroll-entrance animation on mobile (<768px).'
            : 'Restrained desktop entrance fades; strict zero scroll-entrance animation on mobile (<768px).',
        density:
          dials.density <= 5
            ? 'Editorial breathing room: strip redundant prose walls from visual showcases, favor crisp micro-labels and progressive disclosure while preserving the SEO spine.'
            : 'Structured studio density with clear visual hierarchy.',
      },
    },
    style: {
      styleId: chosenStyleId,
      name: chosenStyle['Style Category'],
      type: chosenStyle.Type,
      preferredMode: chosenStyle['Preferred Mode'] || (chosenStyle['Dark Mode ✓'] ? 'dark-or-contrast' : 'light'),
      keywords: chosenStyle.Keywords,
      primaryColorsHint: chosenStyle['Primary Colors'],
      secondaryColorsHint: chosenStyle['Secondary Colors'],
      effectsAndAnimation: chosenStyle['Effects & Animation'],
      cssTechnicalKeywords: chosenStyle['CSS/Technical Keywords'],
      aiArtDirectionKeywords: chosenStyle['AI Prompt Keywords'],
      avoidFor: chosenStyle['Do Not Use For'],
      alternatesForSectionContrast: alternateStyles,
    },
    palette: {
      paletteId: chosenPaletteId,
      archetype: chosenColor['Product Type'],
      colorMode: isDarkHexColor(finalPaletteTokens.background) ? 'dark' : 'light',
      tokens: finalPaletteTokens,
      notes: chosenColor.Notes,
    },
    typography: chosenFont,
    reasoningGuidance: matchedReasoning
      ? {
          category: matchedReasoning.UI_Category,
          colorMood: matchedReasoning.Color_Mood,
          keyEffects: matchedReasoning.Key_Effects,
          antiPatterns: matchedReasoning.Anti_Patterns,
        }
      : null,
    desktopEntranceMotionGuidance: selectedMotion,
    astroGuardrails: astroGuidelines.slice(0, 6).map((g) => ({
      guideline: g.Guideline,
      do: g.Do,
      dont: g["Don't"],
    })),
    antiHomogenization: {
      avoidRecentStyles: [...recentStyleIds],
      avoidRecentPalettes: [...recentPaletteIds],
      avoidRecentSpatialSignatures: recentOtherEntries
        .map((e) => ({ slug: e.slug, spatialSignature: e.spatialSignature }))
        .filter((e) => e.spatialSignature),
      openEndedMandate:
        'Do NOT pick from a fixed widget menu. Invent spatial layouts, interactive states, Start->Result causal displays (only where input->output logic truly applies), and decorative alpha-PNG accents uniquely for this product.',
    },
  };

  if (persistLedger) {
    const existingIdx = ledger.entries.findIndex((e) => e.slug === effectiveSlug);
    const record = {
      slug: effectiveSlug,
      brandName: effectiveBrand,
      keywordKind: effectiveKeywordKind,
      heroToolPlacement,
      styleId: chosenStyleId,
      styleName: chosenStyle['Style Category'],
      paletteId: chosenPaletteId,
      fontPairing: chosenFont.pairingName,
      spatialSignature:
        spatialSignature ||
        (existingIdx >= 0 ? ledger.entries[existingIdx].spatialSignature || '' : ''),
      updatedAt: designSystem.generatedAt,
    };
    const nextEntries =
      existingIdx >= 0
        ? ledger.entries.map((item, idx) => (idx === existingIdx ? record : item))
        : [...ledger.entries, record].slice(-24);
    atomicWriteJson(ledger.path, { schemaVersion: 1, entries: nextEntries });
  }

  let outputPath = null;
  if (resolvedProject) {
    outputPath = path.join(resolvedProject, '.site-workspace', 'design', `${effectiveSlug}-design-system.json`);
    atomicWriteJson(outputPath, designSystem);
  }

  return { designSystem, outputPath, ledgerPath: ledger.path };
}

export function recordSpatialSignature({ projectDir, slug = '', spatialSignature, homeDir = os.homedir() }) {
  if (!spatialSignature || !spatialSignature.trim()) {
    throw new Error('spatialSignature 不能为空。');
  }
  const resolvedProject = projectDir ? path.resolve(projectDir) : null;
  let effectiveSlug = slug;
  if (!effectiveSlug && resolvedProject) {
    const statePath = path.join(resolvedProject, '.site-workspace', 'site-state.json');
    if (existsSync(statePath)) {
      effectiveSlug = JSON.parse(readFileSync(statePath, 'utf8')).slug;
    }
  }
  if (!effectiveSlug) {
    throw new Error('无法确定站点 slug，请传入 --project 或 --slug。');
  }

  const ledger = loadStyleLedger(homeDir);
  const idx = ledger.entries.findIndex((e) => e.slug === effectiveSlug);
  if (idx >= 0) {
    ledger.entries[idx].spatialSignature = spatialSignature.trim();
    ledger.entries[idx].updatedAt = new Date().toISOString();
  } else {
    ledger.entries.push({
      slug: effectiveSlug,
      spatialSignature: spatialSignature.trim(),
      updatedAt: new Date().toISOString(),
    });
  }
  atomicWriteJson(ledger.path, { schemaVersion: 1, entries: ledger.entries.slice(-24) });
  return ledger.path;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      query: { type: 'string', default: '' },
      slug: { type: 'string', default: '' },
      brand: { type: 'string', default: '' },
      'keyword-kind': { type: 'string', default: '' },
      'tool-placement': { type: 'string', default: 'auto' },
      mode: { type: 'string', default: 'auto' },
      'bg-color': { type: 'string', default: '' },
      'fg-color': { type: 'string', default: '' },
      'card-color': { type: 'string', default: '' },
      'accent-color': { type: 'string', default: '' },
      'primary-color': { type: 'string', default: '' },
      'border-color': { type: 'string', default: '' },
      variance: { type: 'string', default: '8' },
      motion: { type: 'string', default: '7' },
      density: { type: 'string', default: '5' },
      'record-signature': { type: 'string', default: '' },
      json: { type: 'boolean', default: false },
    },
  });

  if (values['record-signature'] && !values.query) {
    const ledgerPath = recordSpatialSignature({
      projectDir: values.project,
      slug: values.slug,
      spatialSignature: values['record-signature'],
    });
    console.log(`已记录原创空间构图指纹至跨站避重账本: ${ledgerPath}`);
    process.exit(0);
  }

  const result = selectDesignSystem({
    projectDir: values.project,
    query: values.query,
    slug: values.slug,
    brandName: values.brand,
    keywordKind: values['keyword-kind'],
    toolPlacement: values['tool-placement'],
    mode: values.mode,
    tokenOverrides: {
      background: values['bg-color'],
      foreground: values['fg-color'],
      card: values['card-color'],
      accent: values['accent-color'],
      primary: values['primary-color'],
      border: values['border-color'],
    },
    variance: Number(values.variance),
    motion: Number(values.motion),
    density: Number(values.density),
    spatialSignature: values['record-signature'],
  });

  if (values.json) {
    console.log(JSON.stringify(result.designSystem, null, 2));
  } else {
    console.log(`=== 已选定非重复设计系统 (${result.designSystem.slug}) ===`);
    console.log(`  首屏架构: ${result.designSystem.layoutArchitecture.heroToolPlacement} (词性: ${result.designSystem.layoutArchitecture.keywordKind})`);
    console.log(`  风格流派: ${result.designSystem.style.name} [${result.designSystem.style.styleId}]`);
    console.log(`  色彩基调: ${result.designSystem.palette.archetype} (${result.designSystem.palette.paletteId})`);
    console.log(`  字体组合: ${result.designSystem.typography.pairingName}`);
    if (result.outputPath) console.log(`  设计产物: ${result.outputPath}`);
  }
}
