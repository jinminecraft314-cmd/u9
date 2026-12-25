import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { GoogleGenAI } from '@google/genai';
import {
  PACKAGE_SPECS,
  ensureAssembledPackage,
  getCachedPackageInfo,
  getOverlaySha256,
  isOverlayAvailable,
  type PackageTarget,
} from './electronAssembler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const RELEASE_DIR = path.join(__dirname, 'release');
const META_PATH = path.join(RELEASE_DIR, 'exe-meta.json');
const DIST_DIR = path.join(__dirname, 'dist');

interface ExePartMeta {
  name: string;
  sizeBytes: number;
}

interface ExeMeta {
  filename: string;
  sizeBytes: number;
  sha256: string;
  iconEmbedded: boolean;
  parts: ExePartMeta[];
  mergeBatName: string;
  builtAt?: string;
}

function readExeMeta(): ExeMeta | null {
  try {
    if (!fs.existsSync(META_PATH)) return null;
    const raw = fs.readFileSync(META_PATH, 'utf8');
    const parsed = JSON.parse(raw) as ExeMeta;
    if (!parsed?.filename || !Array.isArray(parsed.parts) || parsed.parts.length === 0) {
      return null;
    }
    for (const part of parsed.parts) {
      const partPath = path.join(RELEASE_DIR, path.basename(part.name));
      if (!fs.existsSync(partPath)) return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function streamRangeAcrossParts(
  meta: ExeMeta,
  start: number,
  end: number,
  res: express.Response
): void {
  let cursor = 0;
  let partIdx = 0;

  const pumpNext = () => {
    while (partIdx < meta.parts.length) {
      const part = meta.parts[partIdx];
      const partStart = cursor;
      const partEnd = cursor + part.sizeBytes - 1;
      cursor += part.sizeBytes;
      partIdx++;

      if (partEnd < start || partStart > end) continue;

      const localStart = Math.max(0, start - partStart);
      const localEnd = Math.min(part.sizeBytes - 1, end - partStart);
      const filePath = path.join(RELEASE_DIR, path.basename(part.name));
      const rs = fs.createReadStream(filePath, { start: localStart, end: localEnd });
      rs.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      rs.on('end', () => {
        if (partEnd < end) pumpNext();
        else res.end();
      });
      rs.pipe(res, { end: false });
      return;
    }
    res.end();
  };

  pumpNext();
}

function addDirToZip(zip: JSZip, dirPath: string, zipPrefix: string): void {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === 'release' ||
      entry.name === '.git' ||
      entry.name === 'bun.lock'
    ) {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    const rel = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDirToZip(zip, full, rel);
    } else if (entry.isFile()) {
      try {
        zip.file(rel, fs.readFileSync(full));
      } catch {
        // skip unreadable files
      }
    }
  }
}

async function createServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const streamAssembledPackage = async (
    target: PackageTarget,
    req: express.Request,
    res: express.Response
  ): Promise<void> => {
    if (!isOverlayAvailable(RELEASE_DIR)) {
      res.status(404).json({ error: 'App overlay not available' });
      return;
    }
    const spec = PACKAGE_SPECS[target];
    let info: { path: string; sizeBytes: number; sha256: string };
    try {
      info = await ensureAssembledPackage(target, RELEASE_DIR);
    } catch (err) {
      console.error(`Package assembly failed (${target}):`, err);
      res.status(502).json({ error: 'パッケージの準備に失敗しました。もう一度お試しください。' });
      return;
    }

    const total = info.sizeBytes;
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Content-Type', spec.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${spec.filename}"`);

    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!m) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(info.path, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(info.path).pipe(res);
  };

  app.get('/api/exe/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const meta = readExeMeta();
    if (meta) {
      res.json({
        available: true,
        filename: meta.filename,
        sizeBytes: meta.sizeBytes,
        sha256: meta.sha256,
        iconEmbedded: Boolean(meta.iconEmbedded),
        parts: meta.parts,
        mergeBatName: meta.mergeBatName || 'merge-frost.bat',
      });
      return;
    }
    if (isOverlayAvailable(RELEASE_DIR)) {
      const spec = PACKAGE_SPECS['win-x64'];
      const cached = getCachedPackageInfo('win-x64', RELEASE_DIR);
      res.json({
        available: true,
        filename: spec.filename,
        sizeBytes: cached?.sizeBytes || 0,
        sha256: cached?.sha256 || getOverlaySha256(RELEASE_DIR),
        iconEmbedded: false,
        parts: [],
        mergeBatName: '',
      });
      return;
    }
    res.json({
      available: false,
      filename: PACKAGE_SPECS['win-x64'].filename,
      sizeBytes: 0,
      sha256: '',
      iconEmbedded: false,
      parts: [],
      mergeBatName: '',
    });
  });

  app.get('/api/exe/download', (req, res) => {
    const meta = readExeMeta();
    if (!meta) {
      void streamAssembledPackage('win-x64', req, res);
      return;
    }
    const total = meta.sizeBytes;
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${meta.filename}"`);

    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!m) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      streamRangeAcrossParts(meta, start, end, res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    streamRangeAcrossParts(meta, 0, total - 1, res);
  });

  app.get('/api/exe/part/:name', (req, res) => {
    const meta = readExeMeta();
    if (!meta) {
      res.status(404).json({ error: 'EXE parts not available' });
      return;
    }
    const reqName = String(req.params.name || '');
    const allowed = meta.parts.find((p) => p.name === reqName);
    if (!allowed) {
      res.status(404).json({ error: 'Part not found' });
      return;
    }
    const filePath = path.join(RELEASE_DIR, path.basename(allowed.name));
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Part file missing' });
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${allowed.name}"`);
    res.setHeader('Content-Length', String(allowed.sizeBytes));
    fs.createReadStream(filePath).pipe(res);
  });

  app.get('/api/exe/merge-bat', (_req, res) => {
    const meta = readExeMeta();
    const batName = meta?.mergeBatName || 'merge-frost.bat';
    const batPath = path.join(RELEASE_DIR, path.basename(batName));
    if (!fs.existsSync(batPath)) {
      res.status(404).json({ error: 'Merge script not available' });
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${batName}"`);
    fs.createReadStream(batPath).pipe(res);
  });

  let mojangVersionsCache: { fetchedAt: number; payload: unknown } | null = null;
  app.get('/api/mojang/versions', async (_req, res) => {
    try {
      const now = Date.now();
      if (mojangVersionsCache && now - mojangVersionsCache.fetchedAt < 15 * 60 * 1000) {
        res.json(mojangVersionsCache.payload);
        return;
      }
      const upstream = await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: 'Failed to fetch Mojang version manifest' });
        return;
      }
      const data = await upstream.json();
      mojangVersionsCache = { fetchedAt: now, payload: data };
      res.json(data);
    } catch {
      res.status(502).json({ error: 'Mojang version manifest unreachable' });
    }
  });

  app.get('/api/curseforge/status', (_req, res) => {
    const key = (process.env.CURSEFORGE_API_KEY || '').trim();
    if (!key) {
      res.json({
        configured: false,
        validFormat: false,
        reason: 'CURSEFORGE_API_KEY が未設定のため Modrinth 検索のみ有効です。',
      });
      return;
    }
    const valid = key.length >= 20;
    res.json({
      configured: true,
      validFormat: valid,
      reason: valid ? undefined : 'CURSEFORGE_API_KEY の形式が不正です。',
    });
  });

  const CF_POPULAR_SLUGS = [
    'jei',
    'journeymap',
    'sodium',
    'appleskin',
    'xaeros-minimap',
    'irisshaders',
    'litematica',
    'jade',
    'sophisticated-backpacks',
    'entityculling',
    'ferritecore',
    'better-f3',
    'modmenu',
  ];

  app.get('/api/curseforge/search', async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 80);
    const projectType = String(req.query.projectType || 'mod');
    const gameVersion = String(req.query.gameVersion || '').trim();
    const loader = String(req.query.loader || '').trim().toLowerCase();
    const key = (process.env.CURSEFORGE_API_KEY || '').trim();

    const cfClassId =
      projectType === 'modpack'
        ? 4471
        : projectType === 'resourcepack'
        ? 12
        : projectType === 'shader'
        ? 6552
        : projectType === 'world'
        ? 17
        : 6;
    const cfSection =
      projectType === 'modpack'
        ? 'modpacks'
        : projectType === 'resourcepack'
        ? 'texture-packs'
        : projectType === 'shader'
        ? 'shaders'
        : projectType === 'world'
        ? 'worlds'
        : 'mc-mods';

    // 1. Official CurseForge API when CURSEFORGE_API_KEY is configured
    if (key.length >= 20) {
      try {
        const params = new URLSearchParams({
          gameId: '432',
          classId: String(cfClassId),
          pageSize: '24',
          sortField: '2',
          sortOrder: 'desc',
        });
        if (q) params.set('searchFilter', q);
        if (gameVersion) params.set('gameVersion', gameVersion);
        const modLoaderMap: Record<string, string> = {
          forge: '1',
          fabric: '4',
          quilt: '5',
          neoforge: '6',
        };
        if (loader && modLoaderMap[loader]) {
          params.set('modLoaderType', modLoaderMap[loader]);
        }
        const upstream = await fetch(
          `https://api.curseforge.com/v1/mods/search?${params.toString()}`,
          {
            headers: {
              Accept: 'application/json',
              'x-api-key': key,
            },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (upstream.ok) {
          const json = (await upstream.json()) as {
            data?: Array<{
              id: number;
              slug: string;
              name: string;
              summary?: string;
              downloadCount?: number;
              logo?: { thumbnailUrl?: string; url?: string };
              authors?: Array<{ name?: string }>;
              links?: { websiteUrl?: string };
              latestFiles?: Array<{
                displayName?: string;
                fileName?: string;
                downloadUrl?: string;
                gameVersions?: string[];
              }>;
            }>;
          };
          const hits = (json.data || []).map((m) => {
            const latest = m.latestFiles?.[0];
            return {
              project_id: `cf-${m.id}`,
              slug: m.slug,
              title: m.name,
              description: m.summary || 'CurseForge project',
              downloads: m.downloadCount || 0,
              follows: 0,
              icon_url: m.logo?.thumbnailUrl || m.logo?.url || '',
              author: m.authors?.[0]?.name || 'CurseForge',
              categories: [projectType],
              display_categories: [projectType],
              versions: latest?.gameVersions || [],
              date_modified: new Date().toISOString(),
              project_type: projectType,
              source: 'curseforge',
              websiteUrl:
                m.links?.websiteUrl ||
                `https://www.curseforge.com/minecraft/${cfSection}/${m.slug}`,
              downloadUrl: latest?.downloadUrl || undefined,
              latestFileName: latest?.fileName || undefined,
            };
          });
          res.json({ configured: true, hits });
          return;
        }
      } catch {
        // Fall through to cfwidget fallback
      }
    }

    // 2. Public cfwidget slug lookup fallback when CURSEFORGE_API_KEY is missing
    const slugCandidates = q
      ? Array.from(
          new Set([
            q.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
            ...CF_POPULAR_SLUGS.filter((s) => s.includes(q.toLowerCase())),
          ])
        )
          .filter(Boolean)
          .slice(0, 6)
      : CF_POPULAR_SLUGS.slice(0, 6);

    try {
      const results = await Promise.allSettled(
        slugCandidates.map(async (slug) => {
          const r = await fetch(
            `https://api.cfwidget.com/minecraft/${cfSection}/${encodeURIComponent(slug)}`,
            { signal: AbortSignal.timeout(5500) }
          );
          if (!r.ok) return null;
          const d = (await r.json()) as {
            id?: number;
            title?: string;
            summary?: string;
            thumbnail?: string;
            downloads?: { total?: number };
            members?: Array<{ username?: string }>;
            versions?: Record<string, unknown>;
            urls?: { curseforge?: string };
            download?: { url?: string; name?: string };
          };
          if (!d.id || !d.title) return null;
          return {
            project_id: `cf-${d.id}`,
            slug,
            title: d.title,
            description: d.summary || 'CurseForge project',
            downloads: d.downloads?.total || 0,
            follows: 0,
            icon_url: d.thumbnail || '',
            author: d.members?.[0]?.username || 'CurseForge',
            categories: [projectType],
            display_categories: [projectType],
            versions: Object.keys(d.versions || {}).slice(0, 6),
            date_modified: new Date().toISOString(),
            project_type: projectType,
            source: 'curseforge',
            websiteUrl:
              d.urls?.curseforge ||
              `https://www.curseforge.com/minecraft/${cfSection}/${slug}`,
            downloadUrl: d.download?.url || undefined,
            latestFileName: d.download?.name || undefined,
          };
        })
      );
      const hits = results
        .map((r) => (r.status === 'fulfilled' ? r.value : null))
        .filter(Boolean);
      res.json({
        configured: Boolean(key),
        hits,
        message: key
          ? undefined
          : '完全なキーワード検索にはサーバー環境変数 CURSEFORGE_API_KEY の設定が必要です。現在は公開 slug 検索・公式ページ連携・ローカル .jar / .zip 取込が利用できます。',
      });
    } catch {
      res.json({
        configured: false,
        hits: [],
        message:
          'CurseForge への接続に失敗しました。公式検索または .jar / .zip 直接取込をご利用ください。',
      });
    }
  });

  // Frostchat Fabric 1.21.11 Mod downloads
  const FROSTCHAT_JAR = 'frostchat-1.0.0+1.21.11.jar';
  const FROSTCHAT_SRC_JAR = 'frostchat-1.0.0+1.21.11-sources.jar';
  const FROSTCHAT_MOD_DIR = path.join(__dirname, 'frostchat-mod');
  const FROSTMOD_DIR = path.join(__dirname, 'frostmod');

  const addModSourceFiltered = (zip: JSZip, srcDir: string, zipPrefix: string) => {
    if (!fs.existsSync(srcDir)) return;
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      if (entry.name === 'build' || entry.name === '.gradle' || entry.name === 'node_modules') {
        continue;
      }
      const full = path.join(srcDir, entry.name);
      const dest = `${zipPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        addModSourceFiltered(zip, full, dest);
      } else {
        zip.file(dest, fs.readFileSync(full));
      }
    }
  };

  app.get('/api/frostmod/status', (_req, res) => {
    res.json({
      available: fs.existsSync(FROSTMOD_DIR),
      id: 'frostmod',
      version: '1.0.0+1.21.11',
      mcVersion: '1.21.11',
      loader: 'Fabric (>=0.18.0)',
      hotkey: 'F12',
      prebuiltJarAvailable: false,
      projectZipUrl: '/api/frostmod/project-zip',
    });
  });

  app.get('/api/frostmod/project-zip', async (_req, res) => {
    try {
      if (!fs.existsSync(FROSTMOD_DIR)) {
        res.status(404).json({ error: 'Frostmod source project not found' });
        return;
      }
      const zip = new JSZip();
      addModSourceFiltered(zip, FROSTMOD_DIR, 'frostmod-1.0.0+1.21.11');
      const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="frostmod-1.0.0+1.21.11-src.zip"');
      res.setHeader('Content-Length', String(buf.length));
      res.send(buf);
    } catch {
      res.status(500).json({ error: 'Frostmod ZIP generation failed' });
    }
  });

  app.get('/api/frostchat/status', (_req, res) => {
    const jarPath = path.join(RELEASE_DIR, FROSTCHAT_JAR);
    const srcJarPath = path.join(RELEASE_DIR, FROSTCHAT_SRC_JAR);
    if (!fs.existsSync(jarPath)) {
      res.json({ available: false });
      return;
    }
    const stat = fs.statSync(jarPath);
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(jarPath)).digest('hex');
    res.json({
      available: true,
      filename: FROSTCHAT_JAR,
      sourcesFilename: fs.existsSync(srcJarPath) ? FROSTCHAT_SRC_JAR : null,
      sizeBytes: stat.size,
      sha256,
      mcVersion: '1.21.11',
      loader: 'Fabric (>=0.18.0)',
      mavenCoord: 'dev.frostlauncher:frostchat:1.0.0+1.21.11',
    });
  });

  app.get('/api/frostchat/jar', (_req, res) => {
    const jarPath = path.join(RELEASE_DIR, FROSTCHAT_JAR);
    if (!fs.existsSync(jarPath)) {
      res.status(404).json({ error: 'Frostchat JAR not available' });
      return;
    }
    res.setHeader('Content-Type', 'application/java-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${FROSTCHAT_JAR}"`);
    res.setHeader('Content-Length', String(fs.statSync(jarPath).size));
    fs.createReadStream(jarPath).pipe(res);
  });

  app.get('/api/frostchat/sources-jar', (_req, res) => {
    const srcJarPath = path.join(RELEASE_DIR, FROSTCHAT_SRC_JAR);
    if (!fs.existsSync(srcJarPath)) {
      res.status(404).json({ error: 'Frostchat sources JAR not available' });
      return;
    }
    res.setHeader('Content-Type', 'application/java-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${FROSTCHAT_SRC_JAR}"`);
    res.setHeader('Content-Length', String(fs.statSync(srcJarPath).size));
    fs.createReadStream(srcJarPath).pipe(res);
  });

  app.get('/api/frostchat/project-zip', async (_req, res) => {
    try {
      if (!fs.existsSync(FROSTCHAT_MOD_DIR)) {
        res.status(404).json({ error: 'Frostchat source project not found' });
        return;
      }
      const zip = new JSZip();
      addModSourceFiltered(zip, FROSTCHAT_MOD_DIR, 'frostchat-1.0.0+1.21.11');
      const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="frostchat-1.0.0+1.21.11-maven-src.zip"');
      res.setHeader('Content-Length', String(buf.length));
      res.send(buf);
    } catch {
      res.status(500).json({ error: 'Frostchat ZIP generation failed' });
    }
  });

  // macOS download endpoints (reads release/mac-meta.json; supports Range resumable streaming across parts)
  const MAC_META_PATH = path.join(RELEASE_DIR, 'mac-meta.json');
  interface MacArtifactMeta {
    arch: 'arm64' | 'x64';
    label: string;
    filename: string;
    sizeBytes: number;
    sha256: string;
    parts: ExePartMeta[];
  }
  const readMacMeta = (): { artifacts: MacArtifactMeta[] } | null => {
    try {
      if (!fs.existsSync(MAC_META_PATH)) return null;
      const parsed = JSON.parse(fs.readFileSync(MAC_META_PATH, 'utf8')) as {
        artifacts?: MacArtifactMeta[];
      };
      if (!Array.isArray(parsed?.artifacts)) return null;
      const valid = parsed.artifacts.filter(
        (a) =>
          (a.arch === 'arm64' || a.arch === 'x64') &&
          Array.isArray(a.parts) &&
          a.parts.length > 0 &&
          a.parts.every((p) => fs.existsSync(path.join(RELEASE_DIR, path.basename(p.name))))
      );
      return valid.length > 0 ? { artifacts: valid } : null;
    } catch {
      return null;
    }
  };

  app.get('/api/mac/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const meta = readMacMeta();
    if (meta) {
      res.json({ available: true, artifacts: meta.artifacts });
      return;
    }
    if (isOverlayAvailable(RELEASE_DIR)) {
      const armCached = getCachedPackageInfo('mac-arm64', RELEASE_DIR);
      const x64Cached = getCachedPackageInfo('mac-x64', RELEASE_DIR);
      const overlaySha = getOverlaySha256(RELEASE_DIR);
      res.json({
        available: true,
        artifacts: [
          {
            arch: 'arm64',
            label: PACKAGE_SPECS['mac-arm64'].label,
            filename: PACKAGE_SPECS['mac-arm64'].filename,
            sizeBytes: armCached?.sizeBytes || 0,
            sha256: armCached?.sha256 || overlaySha,
            parts: [],
          },
          {
            arch: 'x64',
            label: PACKAGE_SPECS['mac-x64'].label,
            filename: PACKAGE_SPECS['mac-x64'].filename,
            sizeBytes: x64Cached?.sizeBytes || 0,
            sha256: x64Cached?.sha256 || overlaySha,
            parts: [],
          },
        ],
      });
      return;
    }
    res.json({ available: false, artifacts: [] });
  });

  app.get('/api/mac/download/:arch', (req, res) => {
    const arch = String(req.params.arch || '').toLowerCase();
    const meta = readMacMeta();
    const art = meta?.artifacts.find((a) => a.arch === arch);
    if (!art) {
      if (arch === 'arm64' || arch === 'x64') {
        const target: PackageTarget = arch === 'arm64' ? 'mac-arm64' : 'mac-x64';
        void streamAssembledPackage(target, req, res);
        return;
      }
      res.status(404).json({ error: 'macOS build not available for this arch' });
      return;
    }
    const total = art.sizeBytes;
    const range = req.headers.range;
    const pseudoMeta: ExeMeta = {
      filename: art.filename,
      sizeBytes: art.sizeBytes,
      sha256: art.sha256,
      iconEmbedded: true,
      parts: art.parts,
      mergeBatName: '',
    };
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${art.filename}"`);

    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!m) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      streamRangeAcrossParts(pseudoMeta, start, end, res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    streamRangeAcrossParts(pseudoMeta, 0, total - 1, res);
  });

  // Public Reviews Board (anyone can post Name + Title + Details without login)
  const REVIEWS_DIR = path.join(__dirname, 'data');
  const REVIEWS_PATH = path.join(REVIEWS_DIR, 'reviews.json');
  interface ReviewEntry {
    id: string;
    name: string;
    title: string;
    body: string;
    rating: number;
    createdAt: string;
  }
  const lastReviewByIp = new Map<string, number>();

  const readReviews = (): ReviewEntry[] => {
    try {
      if (!fs.existsSync(REVIEWS_PATH)) return [];
      const parsed = JSON.parse(fs.readFileSync(REVIEWS_PATH, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const writeReviews = (items: ReviewEntry[]): void => {
    fs.mkdirSync(REVIEWS_DIR, { recursive: true });
    const tmp = `${REVIEWS_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(items, null, 2), 'utf8');
    fs.renameSync(tmp, REVIEWS_PATH);
  };

  app.get('/api/reviews', (_req, res) => {
    res.json({ reviews: readReviews() });
  });

  app.post('/api/reviews', (req, res) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .split(',')[0]
      .trim();
    const now = Date.now();
    const prevTs = lastReviewByIp.get(ip) || 0;
    if (now - prevTs < 10_000) {
      res.status(429).json({ error: '連続投稿は10秒ほど空けてからお願いします。' });
      return;
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawBody = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const rawRating = Number(req.body?.rating);

    if (!rawName || rawName.length > 32) {
      res.status(400).json({ error: '名前は1〜32文字で入力してください。' });
      return;
    }
    if (!rawTitle || rawTitle.length > 64) {
      res.status(400).json({ error: 'タイトルは1〜64文字で入力してください。' });
      return;
    }
    if (!rawBody || rawBody.length > 800) {
      res.status(400).json({ error: '内容・要件は1〜800文字で入力してください。' });
      return;
    }
    const rating =
      Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
        ? Math.round(rawRating)
        : 5;

    const entry: ReviewEntry = {
      id: `rev-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      name: rawName,
      title: rawTitle,
      body: rawBody,
      rating,
      createdAt: new Date(now).toISOString(),
    };

    try {
      const next = [entry, ...readReviews()].slice(0, 300);
      writeReviews(next);
      lastReviewByIp.set(ip, now);
      res.status(201).json({ review: entry, reviews: next });
    } catch {
      res.status(500).json({ error: 'レビューの保存に失敗しました。' });
    }
  });

  // Helper to obtain a Gemini client only when GEMINI_API_KEY is configured server-side
  function getGeminiClient(): GoogleGenAI | null {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  function extractYtIdStrict(raw: string): string | null {
    const m = String(raw || '').match(
      /(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
    );
    return m && /^[A-Za-z0-9_-]{11}$/.test(m[1]) ? m[1] : null;
  }

  app.post('/api/ai/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured.',
        code: 'AI_UNCONFIGURED',
      });
    }
    try {
      const body = (req.body || {}) as {
        message?: string;
        history?: Array<{ role?: string; content?: string }>;
        language?: string;
        context?: Record<string, unknown>;
      };
      const userMsg = String(body.message || '').slice(0, 2000);
      const historyLines = Array.isArray(body.history)
        ? body.history
            .slice(-6)
            .map((h) => `${h.role === 'assistant' ? 'Assistant' : 'User'}: ${String(h.content || '').slice(0, 400)}`)
            .join('\n')
        : '';
      const prompt = [
        historyLines ? `Recent conversation:\n${historyLines}` : '',
        body.context ? `Active Minecraft context: ${JSON.stringify(body.context).slice(0, 2000)}` : '',
        `User: ${userMsg}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are Frostlauncher AI, a concise, helpful Minecraft launcher assistant. Respond in the user language (default Japanese) with practical advice on mods, versions, RAM, FPS, and errors.',
        store: false,
      });
      return res.json({
        reply: interaction.output_text?.trim() || '回答を取得できませんでした。',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI chat failed';
      const isQuota = /429|RESOURCE_EXHAUSTED|quota|rate/i.test(msg);
      return res.status(isQuota ? 429 : 502).json({
        error: msg,
        code: isQuota ? 'AI_RATE_LIMIT' : 'AI_UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/ai/diagnose', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Using local diagnostics fallback.',
        code: 'AI_UNCONFIGURED',
      });
    }
    try {
      const body = (req.body || {}) as {
        logs?: string[];
        mods?: Array<{ name?: string; slug?: string; version?: string; enabled?: boolean }>;
        mcVersion?: string;
        loader?: string;
        maxRamMb?: number;
        language?: string;
      };
      const logs = Array.isArray(body.logs) ? body.logs.slice(-60).join('\n').slice(0, 8000) : '';
      const mods = Array.isArray(body.mods)
        ? body.mods
            .slice(0, 80)
            .map((m) => `${m.name || m.slug || 'mod'} (${m.version || '?'}) [${m.enabled === false ? 'OFF' : 'ON'}]`)
            .join(', ')
        : '';
      const prompt = [
        `Minecraft ${String(body.loader || 'vanilla')} ${String(body.mcVersion || '?')} (RAM ${Number(body.maxRamMb || 4096)}MB)`,
        `Installed mods: ${mods || 'none'}`,
        `Recent logs:\n${logs || 'none'}`,
        `Respond concisely in ${body.language === 'en' ? 'English' : 'Japanese'} with JSON.`,
      ].join('\n\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a Minecraft launcher crash doctor. Identify likely causes and concrete fixes.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              severity: { type: 'string', enum: ['critical', 'warning', 'info'] },
              causes: { type: 'array', items: { type: 'string' } },
              fixes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    reason: { type: 'string' },
                    actionType: {
                      type: 'string',
                      enum: [
                        'bump_ram',
                        'disable_mod',
                        'apply_aikars',
                        'apply_zgc',
                        'install_mod',
                        'set_java_hint',
                      ],
                    },
                    targetValue: { type: 'string' },
                    ramMb: { type: 'integer' },
                  },
                  required: ['label', 'reason', 'actionType'],
                },
              },
            },
            required: ['summary', 'severity', 'causes', 'fixes'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      return res.json(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI diagnose failed';
      const isQuota = /429|RESOURCE_EXHAUSTED|quota|rate/i.test(msg);
      return res.status(isQuota ? 429 : 502).json({
        error: msg,
        code: isQuota ? 'AI_RATE_LIMIT' : 'AI_UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/ai/layout', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured.',
        code: 'AI_UNCONFIGURED',
      });
    }
    try {
      const body = (req.body || {}) as { prompt?: string; language?: string };
      const userPrompt = String(body.prompt || '').slice(0, 600);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: userPrompt,
        system_instruction:
          'Convert a user launcher appearance request into a JSON config patch. Allowed accents: #3b82f6, #10b981, #ec4899, #a855f7, #f59e0b, #ef4444. navPosition: top | left | right. cardDensity: compact | normal | spacious. gridColumns: 2 | 3 | 4. mode: dark | light.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              explanation: { type: 'string' },
              mode: { type: 'string', enum: ['dark', 'light'] },
              customAccentHex: { type: 'string' },
              navPosition: { type: 'string', enum: ['top', 'left', 'right'] },
              cardDensity: { type: 'string', enum: ['compact', 'normal', 'spacious'] },
              gridColumns: { type: 'integer' },
            },
            required: ['explanation'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      return res.json(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI layout failed';
      const isQuota = /429|RESOURCE_EXHAUSTED|quota|rate/i.test(msg);
      return res.status(isQuota ? 429 : 502).json({
        error: msg,
        code: isQuota ? 'AI_RATE_LIMIT' : 'AI_UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/ai/inspect-media', async (req, res) => {
    const body = (req.body || {}) as {
      prompt?: string;
      imageDataUrl?: string;
      youtubeUrl?: string;
      language?: string;
    };
    const promptText = String(body.prompt || 'この内容を確認してアドバイスしてください。').slice(0, 1000);
    const ytId = body.youtubeUrl ? extractYtIdStrict(body.youtubeUrl) : null;
    let ytMeta: { title?: string; author_name?: string } | null = null;
    if (ytId) {
      try {
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/watch?v=${ytId}`
        )}&format=json`;
        const oeRes = await fetch(oembedUrl, { signal: AbortSignal.timeout(5000) });
        if (oeRes.ok) {
          ytMeta = (await oeRes.json()) as { title?: string; author_name?: string };
        }
      } catch {
        ytMeta = null;
      }
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured.',
        code: 'AI_UNCONFIGURED',
        youtube: ytMeta,
      });
    }

    try {
      const blocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
      > = [];

      if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.startsWith('data:image/')) {
        const match = body.imageDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
          return res.status(400).json({ error: '画像は PNG / JPEG / WebP のみ対応しています。' });
        }
        const mimeType = match[1];
        const b64 = match[2];
        if (b64.length > 5_600_000) {
          return res.status(413).json({ error: '画像サイズは 4MB 以下にしてください。' });
        }
        blocks.push({ type: 'image', mime_type: mimeType, data: b64 });
      }

      const fullPrompt = [
        ytMeta?.title
          ? `YouTube動画情報: 「${ytMeta.title}」 by ${ytMeta.author_name || 'Unknown'} (https://www.youtube.com/watch?v=${ytId})`
          : '',
        promptText,
      ]
        .filter(Boolean)
        .join('\n\n');

      blocks.push({ type: 'text', text: fullPrompt });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: blocks,
        system_instruction:
          'You are Frostlauncher AI helper for Minecraft players. Inspect screenshots of Minecraft errors/mods or YouTube video info and give clear, concise Japanese advice.',
        store: false,
      });

      return res.json({
        reply: interaction.output_text?.trim() || '解析結果を取得できませんでした。',
        youtube: ytMeta,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI inspect failed';
      const isQuota = /429|RESOURCE_EXHAUSTED|quota|rate/i.test(msg);
      return res.status(isQuota ? 429 : 502).json({
        error: msg,
        code: isQuota ? 'AI_RATE_LIMIT' : 'AI_UPSTREAM_ERROR',
        youtube: ytMeta,
      });
    }
  });

  app.post('/api/download-full-project', async (_req, res) => {
    try {
      const zip = new JSZip();
      const rootFolder = 'Frostlauncher-v2.5.7-source';
      const files = [
        'index.html',
        'package.json',
        'tsconfig.json',
        'vite.config.ts',
        'build-exe.bat',
        'README-JP.md',
        'server.ts',
      ];
      for (const f of files) {
        const full = path.join(__dirname, f);
        if (fs.existsSync(full)) zip.file(`${rootFolder}/${f}`, fs.readFileSync(full));
      }
      addDirToZip(zip, path.join(__dirname, 'src'), `${rootFolder}/src`);
      addDirToZip(zip, path.join(__dirname, 'electron'), `${rootFolder}/electron`);
      addDirToZip(zip, path.join(__dirname, 'build'), `${rootFolder}/build`);
      addDirToZip(zip, path.join(__dirname, 'public'), `${rootFolder}/public`);

      const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="Frostlauncher-v2.5.7-source.zip"');
      res.setHeader('Content-Length', String(buf.length));
      res.send(buf);
    } catch {
      res.status(500).json({ error: 'ZIP generation failed' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(DIST_DIR);
  if (isProd) {
    app.use(express.static(DIST_DIR));
    app.use((_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Frostlauncher server listening on http://${HOST}:${PORT}`);
  });
}

void createServer();
