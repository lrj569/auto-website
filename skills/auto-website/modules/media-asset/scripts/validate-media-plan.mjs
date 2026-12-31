#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const IMAGE_ASPECT_RATIOS = new Set([
  '1:1', '3:2', '2:3', '3:4', '4:3', '4:5', '5:4',
  '9:16', '16:9', '21:9', '2:1', '1:2', '3:1', '1:3', '9:21',
]);

export const IMAGE_RESOLUTIONS = new Set(['1k', '2k', '4k']);
export const IMAGE_QUALITIES = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
export const IMAGE_FORMATS = new Set(['png', 'jpeg', 'webp']);

export const VIDEO_ASPECT_RATIOS = new Set(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', '9:21']);
export const VIDEO_RESOLUTIONS = new Set(['480p', '768p']);

const BANNED_META_STUDIO_AND_CLICHE_SLOP = [
  {
    pattern: /\b(?:huddled|gathered|leaning)\s+(?:around|over)\s+(?:a\s+)?(?:laptop|desk|table|monitor|screen|phone)\b/i,
    reason: '禁止生成“几个人围着电脑/桌子俯身开会”的 AI 伪工作室套路图，请直接展示创作成果或高辨识度人物画面',
  },
  {
    pattern: /\b(?:cluttered|messy)\s+(?:wooden\s+)?(?:studio\s+)?(?:desk|table|workbench)\b/i,
    reason: '禁止使用“堆满杂物的木桌/工作室桌面”同质化 AI 场景套路',
  },
  {
    pattern: /\bmood\s*board\s+wall\b|\bwall\s+covered\s+in\s+(?:notes|prints|swatches|sketches)\b/i,
    reason: '禁止使用“白墙贴满贴纸/色卡/照片墙”的伪创意工作室背景套路',
  },
  {
    pattern: /\b(?:clothes|garment|wardrobe)\s+rack\s+in\s+the\s+background\b/i,
    reason: '禁止使用同质化 AI 摄影棚背景衣架套路',
  },
  {
    pattern: /\b(?:hyper[- ]?hdr|ultra[- ]?hdr|orange[- ]and[- ]teal\s+lut|airbrushed\s+plastic\s+skin|flawless\s+porcelain\s+skin)\b/i,
    reason: '禁止使用导致焦黄暗调油腻感或塑料假脸的 HDR / 磨皮提示词',
  },
  {
    pattern: /\b(?:fake\s+software\s+ui|browser\s+window\s+mockup|saas\s+dashboard\s+screenshot|desktop\s+screenshot)\b/i,
    reason: '禁止画带乱码文字的假软件截图框（How to Use 步骤图应采用高审美视觉步骤引导构图而非假截图）',
  },
  {
    pattern:
      /\b(?:wristwatch(?:es)?|timepieces?|dive\s+watch(?:es)?|luxury\s+watch(?:es)?|pocket\s+watch(?:es)?|watch\s+(?:dial|hands|case|bezel|strap|crown|crystal|commercial)|(?:a|an|the|same|steel|gold|silver|mechanical|analog|vintage)\s+(?:[a-z]+\s+){0,2}watch)\b/i,
    reason: '严禁生成“手表/潜水表/表盘微距”等陈旧无聊的 AI 样片套路题材',
  },
  {
    pattern:
      /\b(?:water\s+droplets?|dewdrops?|raindrops?\s+(?:sliding|rolling|on\s+glass|on\s+the\s+window)|droplets?\s+(?:fall(?:ing)?|cling(?:ing)?|bead(?:ing)?|roll(?:ing)?|slip(?:ping)?)|liquid\s+splash\s+macro|floating\s+crystal\s+orb|hourglass\s+sand)\b/i,
    reason: '严禁生成“水滴/露珠滑落/微距水花”等烂大街 AI 测试套路题材',
  },
  {
    pattern:
      /\b(?:(?:second|another|mysterious|ghostly|stranger['’]s)\s+face\s+(?:appears?|emerges?)\s+in\s+(?:the\s+)?(?:reflection|window|glass|mirror)|suddenly\s+(?:cuts?\s+to\s+black|vanishes\s+into\s+thin\s+air|explodes\s+without\s+warning))\b/i,
    reason: '严禁在 10 秒视频中安排突兀惊悚闪现或无厘头断头结尾，画面动作必须自然完整收束',
  },
  {
    pattern:
      /\b(?:360[- ]?(?:°|deg(?:ree)?s?)?\s*(?:turn|rotation|spin|orbit|view)|turntable|rotat(?:es|ing)\s+(?:slowly\s+)?(?:on|atop)\s+(?:a\s+)?(?:pedestal|plinth|platform|turntable|display)|spins?\s+(?:slowly\s+)?in\s+place|orbit(?:s|ing)?\s+around\s+(?:the\s+)?(?:[a-z-]+\s+){0,3}(?:product|object|bottle|sneaker|shoe|item|perfume|device|can|jar|box|package|figurine|sculpture|gadget|headphones?))\b/i,
    reason: '禁止「物体 360° 转台 / 原地旋转 / 绕产品环绕」这类没有叙事的展示，素材必须证明一项具体能力或呈现真实使用场景',
  },
  {
    pattern:
      /\b(?:seamless(?:ly)?\s+loop(?:ing|s|ed)?|perfect(?:ly)?\s+loop(?:ing|ed)?|looping\s+(?:animation|motion|clip)|loops?\s+(?:endlessly|continuously|forever|back\s+to\s+the\s+start)|repeats?\s+the\s+same\s+(?:motion|action|movement)|cyclic(?:al)?\s+(?:motion|animation))\b/i,
    reason: '禁止「单一动作循环播放」：每条视频应是一次完整事件（起势 → 高潮 → 自然收尾），不是首尾相接的 loop',
  },
  {
    pattern:
      /\b(?:origami|paper[- ]?craft|paper[- ]?cut(?:out|s)?|folded\s+paper|paper\s+folding|papercraft|(?:playing|index|flash|greeting|paper|tarot)\s+cards?|card\s+(?:stack|fan|flip(?:ping|s)?|tower)|cards?\s+(?:flip(?:ping)?|fan(?:ning)?\s+out|shuffl(?:e|ing)))\b/i,
    reason: '禁止折纸 / 纸艺 / 卡片类「安全触感」题材：与目标用户的真实创作或商业场景无关',
  },
  {
    pattern:
      /\b(?:abstract\s+(?:geometric|3d)\s+(?:shapes?|forms?|objects?)|floating\s+(?:geometric|3d|abstract)\s+(?:shapes?|objects?|forms?|spheres?|cubes?)|low[- ]poly\s+(?:shapes?|objects?)|geometric\s+primitives?)\b/i,
    reason: '禁止抽象几何体 / 漂浮 3D 物件这类无主体题材：看不出能力，也对应不到用户场景',
  },
];

const PROOF_REQUIRED_MODULE_RE = /^(?:hero|workspace|tool|showcase|key-features?|guide-(?:example|prompt))\b/i;
const HOW_TO_MODULE_RE = /^how-to-use(?:-step-\d+)?$/i;

const BANNED_SILENT_VIDEO_RE =
  /\b(?:silent\s+film|completely\s+silent|no\s+(?:music|audio|sound|dialogue|voice)|without\s+(?:audio|sound|music)|muted\s+(?:video|clip|audio|soundtrack)|audio[- ]?free)\b/i;

const REQUIRED_VIDEO_AUDIO_CUE_RE =
  /\b(?:sound|sounds|audio|voice|voices|dialogue|speaks?|speaking|whispers?|says?|asks?|replies|laughs?|footsteps?|ambient|ambience|room\s+tone|foley|rustl(?:e|ing)|hum(?:ming)?|roar(?:ing)?|wind|waves?|acoustic|score|music|musical|chime|crackle|murmur|echo|clink|sizzle|breeze|breath|breathing|cheer|applause|strumming|percussion|engine|splash|chirp)\b/i;

const HUMAN_CUE_RE =
  /\b(?:man|woman|men|women|person|portrait|actor|actress|filmmaker|creator|model|girl|boy|lady|gentleman|character|presenter|speaker|dancer|surfer|passenger)\b/i;

const CUTOUT_MARGIN_CUE_RE =
  /\b(?:margin|isolated|solid\s+(?:#[0-9a-f]{3,6}|white|black|studio|color)\s+background|uncropped|full\s+view|complete\s+subject|empty\s+space)\b/i;

function normalizeCompare(str) {
  return String(str ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function validateMediaPlanObject(
  plan,
  { copyPayload = null, capabilityStartCounts = null, designSystem = null } = {}
) {
  const errors = [];
  const warnings = [];

  if (!plan || typeof plan !== 'object') {
    return { ok: false, errors: ['媒体计划必须是合法 JSON 对象'], warnings };
  }
  if (!Array.isArray(plan.media) || plan.media.length === 0) {
    return { ok: false, errors: ['媒体计划 media 数组不能为空'], warnings };
  }

  const seenIds = new Set();
  const seenOutputPaths = new Map();
  const byId = new Map();
  const humanEntries = [];

  for (const entry of plan.media) {
    const id = String(entry?.id ?? '').trim();
    if (!id || !/^[a-z0-9][a-z0-9_-]*$/i.test(id)) {
      errors.push(`存在非法或缺失的槽位 id: "${entry?.id ?? ''}"`);
      continue;
    }
    if (seenIds.has(id)) {
      errors.push(`存在重复的槽位 id: "${id}"`);
    }
    seenIds.add(id);
    byId.set(id, entry);

    const type = entry.type;
    const req = entry.request || {};
    const prompt = String(req.prompt ?? '').trim();

    if (prompt.length < 24) {
      errors.push(`[${id}] prompt 过短（需写出明确主体、构图、光线、质感与收尾状态）`);
    }

    for (const rule of BANNED_META_STUDIO_AND_CLICHE_SLOP) {
      const hit = prompt.match(rule.pattern);
      if (hit) {
        errors.push(`[${id}] 触发反套路题材/反伪工作室门禁 ("${hit[0]}"): ${rule.reason}`);
      }
    }

    if (!entry.copyAlignmentSummary || String(entry.copyAlignmentSummary).trim().length < 8) {
      errors.push(`[${id}] 必须填写 copyAlignmentSummary 说明该素材如何与所在模块文案含义一致`);
    }

    const moduleId = String(entry.moduleId || '');
    const isNonProofRole =
      entry.role === 'starting-material' ||
      entry.role === 'decorative-cutout' ||
      entry.role === 'brand-logo' ||
      entry.role === 'social-share';
    const isProofSlot = PROOF_REQUIRED_MODULE_RE.test(moduleId) && !isNonProofRole;
    if (isProofSlot) {
      if (!entry.proofTarget || String(entry.proofTarget).trim().length < 10) {
        errors.push(`[${id}] 缺少 proofTarget：写清这条素材证明哪项能力、访客应看到什么变化（如 "同一角色在 3 个镜头中服装不变"）。写不出就说明题材不合格。`);
      } else if (/^(?:showcase|show|demonstrate|展示)\s*(?:the\s+)?(?:capabilit|feature|power|能力|效果)/i.test(String(entry.proofTarget).trim())) {
        errors.push(`[${id}] proofTarget 是空话 ("${entry.proofTarget}")，必须写成可观察的具体变化。`);
      }
      if (!entry.scenario || String(entry.scenario).trim().length < 4) {
        errors.push(`[${id}] 缺少 scenario：题材必须来自规划的 Use Cases 或主流商业场景（广告 / 社媒 / 短片 / 电商 / 音乐等）。`);
      }
    }

    if (HOW_TO_MODULE_RE.test(moduleId) && type === 'image') {
      const stepIndex = Number(entry.stepIndex);
      if (![1, 2, 3].includes(stepIndex)) {
        errors.push(`[${id}] How to Use 步骤图必须声明 stepIndex (1 / 2 / 3)。`);
      }
      if (!entry.stepAction || String(entry.stepAction).trim().length < 8) {
        errors.push(`[${id}] How to Use 步骤图必须声明 stepAction：该步骤具体在做什么（与 Step H3 一致），以及画面里出现的具体对象。`);
      }
      if (!entry.continuitySubject || String(entry.continuitySubject).trim().length < 4) {
        errors.push(`[${id}] How to Use 步骤图必须声明 continuitySubject：三张图共用的同一主体。`);
      }
      const physicalUiMetaphorHit = prompt.match(
        /\b(?:printed\s+photograph|being\s+placed\s+(?:neatly\s+)?into|upload\s+frame|upload\s+dropzone|corner\s+bracket|arrow\s+icon|trajectory\s+arrow|waveform\s+bar|mastering\s+monitor|desktop\s+monitor|computer\s+monitor|tv\s+screen|hands?\s+placing\s+a\s+photo)\b/i
      );
      if (physicalUiMetaphorHit) {
        errors.push(
          `[${id}] How to Use 步骤图严禁让生图模型画“把纸质照片塞进框/AI 画箭头与波形条/电脑显示器”等脱离文案的实物隐喻 ("${physicalUiMetaphorHit[0]}")：请只生成干净连贯的真实场景演进画面，由前端组件外层包裹清晰的真实 HTML/SVG 工作流 UI 标签与控件。`
        );
      }
    }

    if (type === 'image') {
      if (!IMAGE_ASPECT_RATIOS.has(String(req.aspect_ratio || ''))) {
        errors.push(`[${id}] 图片 aspect_ratio "${req.aspect_ratio}" 不在接口支持的 15 种比例白名单内`);
      }
      if (req.resolution && !IMAGE_RESOLUTIONS.has(String(req.resolution))) {
        errors.push(`[${id}] 图片 resolution "${req.resolution}" 非法（可选 1k, 2k, 4k）`);
      }
      if (req.quality && !IMAGE_QUALITIES.has(String(req.quality))) {
        errors.push(`[${id}] 图片 quality "${req.quality}" 非法（可选 low, medium, high, xhigh, max）`);
      }
      if (req.output_format && !IMAGE_FORMATS.has(String(req.output_format))) {
        errors.push(`[${id}] 图片 output_format "${req.output_format}" 非法（可选 png, jpeg, webp）`);
      }
    } else if (type === 'video') {
      if (!VIDEO_ASPECT_RATIOS.has(String(req.aspect_ratio || ''))) {
        errors.push(`[${id}] 视频 aspect_ratio "${req.aspect_ratio}" 不在接口支持的 7 种比例白名单内`);
      }
      if (req.resolution && !VIDEO_RESOLUTIONS.has(String(req.resolution))) {
        errors.push(`[${id}] 视频 resolution "${req.resolution}" 非法（可选 480p, 768p）`);
      }
      if (req.duration !== undefined && Number(req.duration) !== 10) {
        errors.push(`[${id}] 视频 duration 必须固定为 10 秒`);
      }
      if (!entry.output?.poster) {
        errors.push(`[${id}] 视频槽位必须在 output.poster 指定首帧 WebP 封面输出路径`);
      }
      const silentHit = prompt.match(BANNED_SILENT_VIDEO_RE);
      if (silentHit) {
        errors.push(
          `[${id}] 严禁生成无声视频！Prompt 中检测到静音指令 "${silentHit[0]}"，请改为契合画面的真实环境声、动作拟音、对白或配乐`
        );
      }
      if (!REQUIRED_VIDEO_AUDIO_CUE_RE.test(prompt)) {
        errors.push(
          `[${id}] 视频 Prompt 缺少声音设计描述（不得产出无声视频，请明确写出与画面匹配的动作拟音 Foley、环境音、对白或音乐氛围）`
        );
      }
    } else {
      errors.push(`[${id}] 不支持的媒体类型 "${type}"（仅限 image 或 video）`);
    }

    if (!entry.output?.raw || !entry.output?.final) {
      errors.push(`[${id}] 必须在 output 中完整声明 raw 与 final 文件路径`);
    } else {
      for (const field of ['raw', 'final', 'poster', 'cutout']) {
        const val = entry.output[field];
        if (!val) continue;
        const normPath = String(val).replaceAll('\\', '/').trim().toLowerCase();
        if (seenOutputPaths.has(normPath)) {
          errors.push(
            `[${id}] 媒资输出路径 "${val}" 与槽位 [${seenOutputPaths.get(normPath)}] 重复！全站媒体素材严禁共用，每个槽位必须独立生成专属文件`
          );
        } else {
          seenOutputPaths.set(normPath, id);
        }
      }
    }

    if (entry.role === 'decorative-cutout') {
      if (type !== 'image') {
        errors.push(`[${id}] decorative-cutout 装饰抠图槽位必须是 image 类型`);
      }
      if (!CUTOUT_MARGIN_CUE_RE.test(prompt)) {
        errors.push(
          `[${id}] decorative-cutout 提示词必须显式要求完整主体居中 + 纯色底板四周安全留白（防止切图残缺）`
        );
      }
      if (!entry.output?.cutout) {
        errors.push(`[${id}] decorative-cutout 必须在 output.cutout 声明抠图中间产物路径`);
      }
    }

    const depictsHuman =
      entry.hasHumanSubject === true ||
      (entry.hasHumanSubject !== false && HUMAN_CUE_RE.test(prompt));
    if (depictsHuman) {
      humanEntries.push(entry);
    }
  }

  // Enforce authentic, non-spoofed site-wide human portrait casting distinctiveness when >= 2 slots feature humans
  if (humanEntries.length >= 2) {
    const seenArchetypes = new Set();
    const seenFaceNotes = new Set();
    for (const entry of humanEntries) {
      const profile = entry.castingProfile;
      if (
        !profile ||
        !String(profile.archetypeId || '').trim() ||
        !String(profile.facialDistinctiveness || '').trim() ||
        !String(profile.hairAndStyling || '').trim() ||
        !String(profile.lightingOptics || '').trim()
      ) {
        errors.push(
          `[${entry.id}] 同站存在多个含人物的画面（共 ${humanEntries.length} 处），必须为每个人物槽位填写完整的 castingProfile (archetypeId, facialDistinctiveness, hairAndStyling, lightingOptics)`
        );
        continue;
      }
      const faceNorm = normalizeCompare(profile.facialDistinctiveness);
      const hairNorm = normalizeCompare(profile.hairAndStyling);
      const lightNorm = normalizeCompare(profile.lightingOptics);
      const summaryNorm = normalizeCompare(entry.copyAlignmentSummary);
      const promptNorm = normalizeCompare(entry.request?.prompt);

      if (faceNorm === hairNorm || faceNorm === lightNorm || hairNorm === lightNorm) {
        errors.push(
          `[${entry.id}] castingProfile 存在复制粘贴敷衍填写（facialDistinctiveness / hairAndStyling / lightingOptics 内容雷同），必须分别具体描述五官骨相、穿搭发型与光学布光`
        );
      }
      if (faceNorm.length > 30 && (faceNorm === summaryNorm || faceNorm === promptNorm)) {
        errors.push(
          `[${entry.id}] castingProfile.facialDistinctiveness 直接照抄了 copyAlignmentSummary 或 Prompt 原文，请单独撰写该角色区别于其他槽位的五官辨识度特征`
        );
      }

      const archKey = normalizeCompare(profile.archetypeId);
      if (seenArchetypes.has(archKey)) {
        errors.push(`[${entry.id}] castingProfile.archetypeId "${profile.archetypeId}" 与同站其他槽位重复`);
      }
      if (seenFaceNotes.has(faceNorm)) {
        errors.push(`[${entry.id}] castingProfile.facialDistinctiveness 与同站其他槽位完全雷同`);
      }
      seenArchetypes.add(archKey);
      seenFaceNotes.add(faceNorm);
    }
  }

  // Verify paired Start -> Result causal continuity dependencies (pairedWith: string | string[])
  const startsByResult = new Map();
  for (const entry of plan.media) {
    if (!entry.pairedWith) continue;
    const targets = (Array.isArray(entry.pairedWith) ? entry.pairedWith : [entry.pairedWith]).map((t) => String(t).trim());
    startsByResult.set(entry.id, targets.length);
    for (const targetId of targets) {
      if (targetId === entry.id || !byId.has(targetId)) {
        errors.push(`[${entry.id}] pairedWith 指向的起始素材槽位 "${targetId}" 不存在或指向自身`);
        continue;
      }
      const partner = byId.get(targetId);
      const partnerTargets = Array.isArray(partner.pairedWith) ? partner.pairedWith : [partner.pairedWith];
      if (partnerTargets.includes(entry.id)) {
        errors.push(`[${entry.id}] 与 [${targetId}] 存在循环 pairedWith 依赖`);
      }
    }
    if (!Array.isArray(entry.continuityAnchors) || entry.continuityAnchors.length === 0) {
      errors.push(
        `[${entry.id}] 作为对比/转化结果素材（pairedWith: "${targets.join(', ')}"），必须声明非空的 continuityAnchors 锚定起始素材主体一致性`
      );
    }
  }

  // Starting-asset count must match the capability's real input count (Plan §2.3 → copy-context)
  if (capabilityStartCounts && typeof capabilityStartCounts === 'object') {
    for (const entry of plan.media) {
      const capId = String(entry.capabilityId || '').toUpperCase();
      const required = capabilityStartCounts[capId];
      if (!capId || typeof required !== 'number' || entry.role === 'starting-material') continue;
      const actual = startsByResult.get(entry.id) || 0;
      if (actual < required) {
        errors.push(
          `[${entry.id}] 能力 ${capId} 需要 ${required} 个起始素材（规划 §2.3），当前只配对了 ${actual} 个：多参考类能力要展示全部输入，访客才能看懂每个输入对应结果的哪部分。`
        );
      }
    }
  }

  // How to Use: three steps, one shared subject
  const stepSlots = plan.media.filter((m) => HOW_TO_MODULE_RE.test(String(m.moduleId || '')) && m.type === 'image');
  if (stepSlots.length >= 2) {
    const subjects = new Set(stepSlots.map((m) => normalizeCompare(m.continuitySubject)).filter(Boolean));
    if (subjects.size > 1) {
      errors.push(`How to Use 三张步骤图的 continuitySubject 不一致（${[...subjects].join(' / ')}），必须用同一主体串起三步。`);
    }
    const indexes = stepSlots.map((m) => Number(m.stepIndex));
    if (new Set(indexes).size !== indexes.length) {
      errors.push('How to Use 步骤图 stepIndex 重复。');
    }
  }

  // Cross-check full exclusive coverage against Stage 4 extracted copy payload when present
  if (copyPayload?.pages) {
    const isVideoProduct = String(copyPayload.productType || 'video').toLowerCase() === 'video';
    const nonStartEntries = plan.media.filter(
      (m) => m.role !== 'starting-material' && m.role !== 'decorative-cutout'
    );

    const heroMedia = nonStartEntries.filter((m) => /^hero\b/i.test(String(m.moduleId || '')));
    if (heroMedia.length < 1) {
      errors.push('媒体计划缺少首屏 Hero 主视觉专属演示素材（moduleId: "hero"），严禁与工作台、Showcase 或 /guide 共用素材');
    }

    const effectivePlacement =
      designSystem?.layoutArchitecture?.heroToolPlacement ||
      (/^(?:model|mixed)$/i.test(String(copyPayload.keywordKind || '')) ? 'second-module' : null);
    if (effectivePlacement === 'second-module') {
      const workspaceMedia = nonStartEntries.filter((m) =>
        /^(?:workspace|tool|studio)\b/i.test(String(m.moduleId || ''))
      );
      if (workspaceMedia.length < 1) {
        errors.push(
          '当前站点采用“首屏纯视觉 Hero + 第二模块独立 #tool 工作台 (second-module)”架构：媒体计划除 moduleId="hero" 外，还必须为第二模块生成工作台单独配置 1 套专属默认预览素材（moduleId: "workspace"），严禁与首屏 Hero 共用同一视频/图片！'
        );
      }
    }

    const homeModules = copyPayload.pages.home?.modules || [];
    const showcaseMod = homeModules.find((m) => m.moduleId === 'showcase');
    if (showcaseMod && showcaseMod.showcaseCases?.length > 0) {
      const showcaseMedia = nonStartEntries.filter((m) => /^showcase\b/i.test(String(m.moduleId || '')));
      if (showcaseMedia.length < showcaseMod.showcaseCases.length) {
        errors.push(
          `首页 Showcase 共有 ${showcaseMod.showcaseCases.length} 个案例，但媒体计划仅配置了 ${showcaseMedia.length} 个独立结果素材（严禁少生或跨区共用）`
        );
      }
      if (isVideoProduct && showcaseMedia.some((m) => m.type !== 'video')) {
        errors.push('视频类站点的首页 Showcase 结果素材必须全部为有声视频 (type: "video")，禁止降级为纯静态图片');
      }
    }

    const keyFeaturesMod = homeModules.find((m) => m.moduleId === 'key-features');
    if (keyFeaturesMod && keyFeaturesMod.items?.length > 0) {
      const kfMedia = nonStartEntries.filter((m) => /^key-features?(?:-\d+)?$/i.test(String(m.moduleId || '')));
      if (kfMedia.length < keyFeaturesMod.items.length) {
        errors.push(
          `首页 Key Features 共有 ${keyFeaturesMod.items.length} 个核心功能点 (H3)，必须为每一项配置 1 套独立对应的专属媒体素材（当前仅配置 ${kfMedia.length} 项）`
        );
      }
      if (isVideoProduct && kfMedia.some((m) => m.type !== 'video')) {
        errors.push('视频类站点的 Key Features 每一项功能演示主素材必须为有声视频 (type: "video")');
      }
    }

    const howToMod = homeModules.find((m) => m.moduleId === 'how-to-use');
    if (howToMod) {
      const stepMedia = plan.media.filter(
        (m) => /^how-to-use(?:-step-\d+)?$/i.test(String(m.moduleId || '')) && m.type === 'image'
      );
      if (stepMedia.length < 3) {
        errors.push(
          `首页 How to Use 必须配置 3 张独立生成的步骤引导图（Step 1 / Step 2 / Step 3 各 1 张高审美步骤示意图，当前仅 ${stepMedia.length} 张）`
        );
      }
    }

    const guideExamples = copyPayload.pages.guide?.promptExamples || [];
    if (guideExamples.length > 0) {
      const guideResults = nonStartEntries.filter((m) =>
        /^guide-(?:example|prompt)/i.test(String(m.moduleId || ''))
      );
      if (guideResults.length < guideExamples.length) {
        errors.push(
          `指南页 /guide 共有 ${guideExamples.length} 个实操案例，必须配置 ${guideExamples.length} 个独立生成的最终结果素材（当前仅 ${guideResults.length} 个，严禁与首页共用）`
        );
      }
      if (isVideoProduct && guideResults.some((m) => m.type !== 'video')) {
        errors.push('视频类站点的 /guide 5 大案例结果素材必须全部为独立生成的有声视频 (type: "video")');
      }
      const requiredStarts = guideExamples.filter((ex) => ex.requiresStartingAsset).length;
      const guideStarts = plan.media.filter(
        (m) =>
          m.role === 'starting-material' && /^guide-(?:example|prompt)/i.test(String(m.moduleId || ''))
      );
      if (guideStarts.length < requiredStarts) {
        errors.push(
          `指南页 /guide 有 ${requiredStarts} 个案例声明了 Starting Material，必须为每个案例独立生成对应的起始参考素材 (role: "starting-material")，当前仅 ${guideStarts.length} 个`
        );
      }
    }

    const cutouts = plan.media.filter((m) => m.role === 'decorative-cutout');
    if (cutouts.length < 1) {
      errors.push(
        '整站媒体计划至少需包含 >= 1 处独立生成的精修透明装饰图层 (role: "decorative-cutout") 以打破纯文字+方框排版'
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary: {
      totalSlots: plan.media.length,
      imageSlots: plan.media.filter((m) => m.type === 'image').length,
      videoSlots: plan.media.filter((m) => m.type === 'video').length,
      cutoutSlots: plan.media.filter((m) => m.role === 'decorative-cutout').length,
      humanSlots: humanEntries.length,
    },
  };
}

export function validateMediaPlanFile(planPath, { projectDir = '' } = {}) {
  const resolved = path.resolve(planPath);
  if (!existsSync(resolved)) {
    throw new Error(`未找到媒体计划文件: ${resolved}`);
  }
  const plan = JSON.parse(readFileSync(resolved, 'utf8').replace(/^\uFEFF/, ''));
  let copyPayload = null;
  let designSystem = null;
  const inferredRoot = projectDir
    ? path.resolve(projectDir)
    : path.resolve(path.dirname(resolved), '..', '..');
  const slug = plan.slug || '';
  if (slug) {
    const payloadCandidate = path.join(
      inferredRoot,
      '.site-workspace',
      'design',
      `${slug}-copy-payload.json`
    );
    if (existsSync(payloadCandidate)) {
      copyPayload = JSON.parse(readFileSync(payloadCandidate, 'utf8').replace(/^\uFEFF/, ''));
    }
    const dsCandidate = path.join(
      inferredRoot,
      '.site-workspace',
      'design',
      `${slug}-design-system.json`
    );
    if (existsSync(dsCandidate)) {
      designSystem = JSON.parse(readFileSync(dsCandidate, 'utf8').replace(/^\uFEFF/, ''));
    }
  }
  let capabilityStartCounts = null;
  const copyContextPath = path.join(inferredRoot, '.site-workspace', 'copy', 'copy-context.json');
  if (existsSync(copyContextPath)) {
    try {
      const ctx = JSON.parse(readFileSync(copyContextPath, 'utf8').replace(/^\uFEFF/, ''));
      const items =
        ctx.capabilityInventory?.items || ctx.planExpectations?.capabilityInventory?.items || [];
      capabilityStartCounts = {};
      for (const item of items) {
        if (typeof item.startingAssetCount === 'number') capabilityStartCounts[item.id] = item.startingAssetCount;
      }
    } catch {
      capabilityStartCounts = null;
    }
  }
  return validateMediaPlanObject(plan, { copyPayload, capabilityStartCounts, designSystem });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      plan: { type: 'string' },
      project: { type: 'string' },
      json: { type: 'boolean', default: false },
    },
  });

  let targetPlan = values.plan;
  if (!targetPlan && values.project) {
    const proj = path.resolve(values.project);
    const statePath = path.join(proj, '.site-workspace', 'site-state.json');
    if (existsSync(statePath)) {
      const slug = JSON.parse(readFileSync(statePath, 'utf8').replace(/^\uFEFF/, '')).slug;
      targetPlan = path.join(proj, '.site-workspace', 'media', `${slug}-media-plan.json`);
    }
  }
  if (!targetPlan) {
    console.error('用法: node validate-media-plan.mjs --plan <media-plan.json> 或 --project <target-project>');
    process.exit(1);
  }

  const report = validateMediaPlanFile(targetPlan, { projectDir: values.project || '' });
  if (values.json) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.ok) {
    console.log(
      `=== 媒体独占性、有声视频与人物选角计划校验通过（共 ${report.summary.totalSlots} 项：图片 ${report.summary.imageSlots}，有声视频 ${report.summary.videoSlots}，透明装饰抠图 ${report.summary.cutoutSlots}，人物槽位 ${report.summary.humanSlots}） ===`
    );
  } else {
    console.error('=== 媒体计划未通过门禁 ===');
    for (const err of report.errors) console.error(`  [ERROR] ${err}`);
    process.exit(1);
  }
}
