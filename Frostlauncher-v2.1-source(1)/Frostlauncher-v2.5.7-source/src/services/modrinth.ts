import type {
  InstalledMod,
  Instance,
  ModrinthSearchHit,
  ModrinthVersion,
  ProjectType,
  ResolvedInstallPlan,
} from '../types/launcher';
import { COMMON_PREREQUISITES_MAP } from '../data/fpsBoostPacks';

import { isFileProtocol } from './apiBase';

const API_PROXY = '/api/modrinth';
const API_DIRECT = 'https://api.modrinth.com/v2';

async function fetchModrinthJson<T>(pathWithQuery: string): Promise<T> {
  if (!isFileProtocol()) {
    // Try Express cached proxy first on web for speed and proper User-Agent header
    try {
      const res = await fetch(`${API_PROXY}${pathWithQuery}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        return (await res.json()) as T;
      }
    } catch {
      // Fallback to direct CORS-enabled Modrinth v2 API
    }
  }

  const directRes = await fetch(`${API_DIRECT}${pathWithQuery}`, {
    headers: { Accept: 'application/json' },
  });
  if (!directRes.ok) {
    throw new Error(`Modrinth API error (${directRes.status})`);
  }
  return (await directRes.json()) as T;
}

export interface SearchModrinthParams {
  query: string;
  projectType: ProjectType;
  loader?: string;
  mcVersion?: string;
  index?: 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated';
  limit?: number;
  offset?: number;
}

export interface SearchModrinthResponse {
  hits: ModrinthSearchHit[];
  total_hits: number;
  offset: number;
  limit: number;
}

export async function searchModrinth(
  params: SearchModrinthParams
): Promise<SearchModrinthResponse> {
  const facets: string[][] = [[`project_type:${params.projectType}`]];
  if (
    params.loader &&
    params.loader !== 'all' &&
    params.loader !== 'vanilla' &&
    (params.projectType === 'mod' || params.projectType === 'modpack')
  ) {
    facets.push([`categories:${params.loader}`]);
  }
  if (params.mcVersion && params.mcVersion !== 'all') {
    facets.push([`versions:${params.mcVersion}`]);
  }

  const qs = new URLSearchParams({
    query: params.query.trim(),
    index: params.index || 'downloads',
    limit: String(params.limit ?? 20),
    offset: String(params.offset ?? 0),
    facets: JSON.stringify(facets),
  });

  return fetchModrinthJson<SearchModrinthResponse>(`/search?${qs.toString()}`);
}

interface ModrinthProjectDetail {
  id: string;
  slug: string;
  title: string;
  description: string;
  icon_url?: string;
  project_type: ProjectType;
  team?: string;
}

/**
 * Resolves a single Modrinth project by slug for a target Minecraft version and loader.
 * Used by Frostclient to automatically install verified OneClient-style PvP and FPS mods.
 */
export async function resolveClientModBySlug(
  slug: string,
  mcVersion: string,
  loader: string = 'fabric'
): Promise<{ mod: InstalledMod | null; reason?: string }> {
  try {
    const project = await fetchModrinthJson<ModrinthProjectDetail>(
      `/project/${encodeURIComponent(slug)}`
    );
    const loaderParam =
      loader && loader !== 'vanilla'
        ? `&loaders=${encodeURIComponent(JSON.stringify([loader]))}`
        : '';
    const versions = await fetchModrinthJson<ModrinthVersion[]>(
      `/project/${encodeURIComponent(project.id)}/version?game_versions=${encodeURIComponent(
        JSON.stringify([mcVersion])
      )}${loaderParam}`
    );
    if (!Array.isArray(versions) || versions.length === 0) {
      return { mod: null, reason: `${mcVersion} (${loader}) 非対応` };
    }
    const chosen = versions[0];
    const primaryFile = chosen.files.find((f) => f.primary) || chosen.files[0];
    if (!primaryFile) {
      return { mod: null, reason: '配布ファイルなし' };
    }
    const mod: InstalledMod = {
      id: project.id,
      slug: project.slug,
      name: project.title,
      version: chosen.version_number,
      author: 'Modrinth',
      description: project.description,
      iconUrl: project.icon_url,
      enabled: true,
      projectType: 'mod',
      fileSizeKb: Math.max(1, Math.round(primaryFile.size / 1024)),
      downloadUrl: primaryFile.url,
      filename: primaryFile.filename,
      source: 'modrinth',
      installedAt: new Date().toISOString(),
    };
    return { mod };
  } catch (err) {
    return {
      mod: null,
      reason: err instanceof Error ? err.message : '取得失敗',
    };
  }
}

/**
 * Resolves the best matching version for a Modrinth project on the target instance
 * AND recursively collects all required prerequisite dependencies (前提MOD自動解決).
 */
export async function resolveModWithDependencies(
  hit: ModrinthSearchHit,
  instance: Instance,
  explicitVersion?: ModrinthVersion
): Promise<ResolvedInstallPlan> {
  const existingSlugs = new Set(instance.mods.map((m) => m.slug.toLowerCase()));
  const existingIds = new Set(instance.mods.map((m) => m.id));
  const alreadyInstalledSlugs: string[] = [];
  const dependencies: InstalledMod[] = [];
  const seenDepIds = new Set<string>();
  const now = new Date().toISOString();

  let targetVersionStr = hit.latest_version || `1.0.0+mc${instance.mcVersion}`;
  let targetFileSizeKb = 420;
  let targetDownloadUrl: string | undefined;
  let targetFilename: string | undefined;
  let sourceLabel: 'Modrinth API' | 'ローカル解決キャッシュ' = 'Modrinth API';
  let warning: string | undefined;

  try {
    let best: ModrinthVersion | undefined = explicitVersion;
    if (!best) {
      const loaderParam =
        instance.loader !== 'vanilla' && hit.project_type === 'mod'
          ? `&loaders=${encodeURIComponent(JSON.stringify([instance.loader]))}`
          : '';
      const versionParam = `&game_versions=${encodeURIComponent(
        JSON.stringify([instance.mcVersion])
      )}`;

      let versions = await fetchModrinthJson<ModrinthVersion[]>(
        `/project/${encodeURIComponent(hit.project_id)}/version?${versionParam.slice(1)}${loaderParam}`
      );

      if (versions.length === 0) {
        // Retry without game version filter to find closest compatible release
        versions = await fetchModrinthJson<ModrinthVersion[]>(
          `/project/${encodeURIComponent(hit.project_id)}/version${loaderParam ? `?${loaderParam.slice(1)}` : ''}`
        );
        if (versions.length > 0) {
          warning = `${instance.mcVersion} 専用の版が見つからなかったため、互換候補 (${versions[0].version_number}) を選択しました。`;
        }
      }
      best = versions[0];
    }

    if (best) {
      targetVersionStr = best.version_number;
      const primaryFile = best.files.find((f) => f.primary) || best.files[0];
      if (primaryFile) {
        targetFileSizeKb = Math.max(1, Math.round(primaryFile.size / 1024));
        targetDownloadUrl = primaryFile.url;
        targetFilename = primaryFile.filename;
      }

      const requiredDeps = best.dependencies.filter(
        (d) => d.dependency_type === 'required' && d.project_id
      );

      // Fetch prerequisite project metadata in parallel
      const depResults = await Promise.all(
        requiredDeps.slice(0, 8).map(async (dep) => {
          const pid = dep.project_id!;
          if (seenDepIds.has(pid)) return null;
          seenDepIds.add(pid);
          try {
            const proj = await fetchModrinthJson<ModrinthProjectDetail>(
              `/project/${encodeURIComponent(pid)}`
            );
            return proj;
          } catch {
            return null;
          }
        })
      );

      for (const proj of depResults) {
        if (!proj) continue;
        if (
          existingIds.has(proj.id) ||
          existingSlugs.has(proj.slug.toLowerCase())
        ) {
          alreadyInstalledSlugs.push(proj.slug);
          continue;
        }
        dependencies.push({
          id: proj.id,
          slug: proj.slug,
          name: proj.title,
          version: `auto+mc${instance.mcVersion}`,
          author: '前提ライブラリ',
          description: proj.description,
          iconUrl: proj.icon_url,
          enabled: true,
          isDependency: true,
          requiredBy: [hit.title],
          projectType: proj.project_type || 'mod',
          fileSizeKb: 640,
          installedAt: now,
        });
      }
    }
  } catch {
    sourceLabel = 'ローカル解決キャッシュ';
    const fallbackDeps = COMMON_PREREQUISITES_MAP[hit.slug.toLowerCase()] || [];
    for (const dep of fallbackDeps) {
      if (
        existingIds.has(dep.id) ||
        existingSlugs.has(dep.slug.toLowerCase())
      ) {
        alreadyInstalledSlugs.push(dep.slug);
        continue;
      }
      dependencies.push({
        id: dep.id,
        slug: dep.slug,
        name: dep.name,
        version: `${dep.version}+mc${instance.mcVersion}`,
        author: dep.author,
        description: dep.description,
        enabled: true,
        isDependency: true,
        requiredBy: [hit.title],
        projectType: 'mod',
        fileSizeKb: dep.fileSizeKb,
        installedAt: now,
      });
    }
  }

  // Ensure Fabric API is auto-included for Fabric mods when autoInstallDeps is enabled
  if (
    instance.loader === 'fabric' &&
    hit.project_type === 'mod' &&
    hit.slug.toLowerCase() !== 'fabric-api' &&
    !existingSlugs.has('fabric-api') &&
    !dependencies.some((d) => d.slug.toLowerCase() === 'fabric-api')
  ) {
    dependencies.unshift({
      id: 'P7dR8mSH',
      slug: 'fabric-api',
      name: 'Fabric API',
      version: `0.114.0+mc${instance.mcVersion}`,
      author: 'modmuss50',
      description: 'ほとんどのFabric MODに必要な標準前提ライブラリ',
      enabled: true,
      isDependency: true,
      requiredBy: [hit.title],
      projectType: 'mod',
      fileSizeKb: 2240,
      installedAt: now,
    });
  }

  const targetFolder =
    hit.project_type === 'resourcepack'
      ? 'resourcepacks'
      : hit.project_type === 'shader'
      ? 'shaderpacks'
      : hit.project_type === 'datapack'
      ? 'datapacks'
      : hit.project_type === 'world'
      ? 'saves'
      : 'mods';

  const targetMod: InstalledMod = {
    id: hit.project_id,
    slug: hit.slug,
    name: hit.title,
    version: targetVersionStr,
    author: hit.author,
    description: hit.description,
    iconUrl: hit.icon_url,
    enabled: true,
    isDependency: false,
    projectType: hit.project_type,
    fileSizeKb: targetFileSizeKb,
    downloadUrl: targetDownloadUrl,
    filename: targetFilename,
    relativePath: targetFilename ? `${targetFolder}/${targetFilename}` : undefined,
    installedAt: now,
  };

  return {
    instanceId: instance.id,
    targetMod,
    dependencies,
    alreadyInstalledSlugs,
    sourceLabel,
    warning,
  };
}

export async function fetchProjectVersions(
  projectIdOrSlug: string,
  mcVersion: string,
  loader: string
): Promise<ModrinthVersion[]> {
  const params = new URLSearchParams();
  if (mcVersion) {
    params.set('game_versions', JSON.stringify([mcVersion]));
  }
  if (loader && loader !== 'vanilla') {
    params.set('loaders', JSON.stringify([loader]));
  }
  const qs = params.toString();
  const list = await fetchModrinthJson<ModrinthVersion[]>(
    `/project/${encodeURIComponent(projectIdOrSlug)}/version${qs ? `?${qs}` : ''}`
  );
  if (list.length > 0) return list;
  // Retry with loader filter only if no exact mcVersion match exists
  if (loader && loader !== 'vanilla') {
    const fallbackParams = new URLSearchParams({
      loaders: JSON.stringify([loader]),
    });
    return fetchModrinthJson<ModrinthVersion[]>(
      `/project/${encodeURIComponent(projectIdOrSlug)}/version?${fallbackParams.toString()}`
    );
  }
  return fetchModrinthJson<ModrinthVersion[]>(
    `/project/${encodeURIComponent(projectIdOrSlug)}/version`
  );
}

export async function listModrinthVersions(
  projectIdOrSlug: string,
  opts?: { mcVersion?: string; loader?: string }
): Promise<ModrinthVersion[]> {
  const params = new URLSearchParams();
  if (opts?.mcVersion && opts.mcVersion !== 'all') {
    params.set('game_versions', JSON.stringify([opts.mcVersion]));
  }
  if (opts?.loader && opts.loader !== 'all' && opts.loader !== 'vanilla') {
    params.set('loaders', JSON.stringify([opts.loader]));
  }
  const qs = params.toString();
  return fetchModrinthJson<ModrinthVersion[]>(
    `/project/${encodeURIComponent(projectIdOrSlug)}/version${qs ? `?${qs}` : ''}`
  );
}

export function extractModrinthProjectId(input?: string): string | null {
  if (!input) return null;
  const match = input.match(/\/data\/([A-Za-z0-9]{6,16})\/versions\//i);
  return match ? match[1] : null;
}

/**
 * Batch-fetches real Modrinth titles, icons, descriptions, and slugs for mods
 * imported from .mrpack files (which only contain CDN URLs and filenames).
 */
export async function enrichModsFromModrinth(
  mods: InstalledMod[]
): Promise<{ mods: InstalledMod[]; updatedCount: number }> {
  const idByIndex = new Map<number, string>();
  const uniqueIds = new Set<string>();

  mods.forEach((mod, idx) => {
    const isUrlDesc = /^https?:\/\/cdn\.modrinth\.com\//i.test(mod.description || '');
    const needsEnrich = !mod.iconUrl || isUrlDesc || mod.id.startsWith('mp-');
    if (!needsEnrich) return;

    const extracted =
      extractModrinthProjectId(mod.downloadUrl) ||
      extractModrinthProjectId(mod.description);
    if (extracted) {
      idByIndex.set(idx, extracted);
      uniqueIds.add(extracted);
    } else if (/^[A-Za-z0-9]{8}$/.test(mod.id)) {
      idByIndex.set(idx, mod.id);
      uniqueIds.add(mod.id);
    }
  });

  if (uniqueIds.size === 0) {
    return { mods, updatedCount: 0 };
  }

  const projectMap = new Map<string, ModrinthProjectDetail>();
  const allIds = Array.from(uniqueIds);
  const chunkSize = 100;

  for (let i = 0; i < allIds.length; i += chunkSize) {
    const chunk = allIds.slice(i, i + chunkSize);
    try {
      const encoded = encodeURIComponent(JSON.stringify(chunk));
      const results = await fetchModrinthJson<ModrinthProjectDetail[]>(
        `/projects?ids=${encoded}`
      );
      for (const proj of results) {
        if (proj && proj.id) {
          projectMap.set(proj.id, proj);
        }
      }
    } catch {
      // Continue with remaining chunks
    }
  }

  let updatedCount = 0;
  const nextMods = mods.map((mod, idx) => {
    const pid = idByIndex.get(idx);
    if (!pid) return mod;
    const proj = projectMap.get(pid);
    const recoveredUrl =
      mod.downloadUrl ||
      (/^https?:\/\//i.test(mod.description || '') ? mod.description : undefined);

    if (!proj) {
      if (recoveredUrl && !mod.downloadUrl) {
        return { ...mod, downloadUrl: recoveredUrl };
      }
      return mod;
    }

    updatedCount += 1;
    const cleanFilename =
      mod.filename ||
      (recoveredUrl ? recoveredUrl.split('/').pop()?.split('?')[0] : undefined);
    const cleanVersion =
      mod.version && mod.version !== 'imported'
        ? mod.version
        : cleanFilename
        ? cleanFilename.replace(/\.jar$/i, '')
        : mod.version;

    const resolvedType = proj.project_type || mod.projectType || 'mod';
    const resolvedFolder =
      resolvedType === 'resourcepack'
        ? 'resourcepacks'
        : resolvedType === 'shader'
        ? 'shaderpacks'
        : resolvedType === 'datapack'
        ? 'datapacks'
        : resolvedType === 'world'
        ? 'saves'
        : 'mods';

    return {
      ...mod,
      id: proj.id,
      slug: proj.slug || mod.slug,
      name: proj.title || mod.name,
      description: proj.description || mod.description,
      iconUrl: proj.icon_url || mod.iconUrl,
      projectType: resolvedType,
      version: cleanVersion,
      downloadUrl: recoveredUrl,
      filename: cleanFilename,
      relativePath:
        mod.relativePath || (cleanFilename ? `${resolvedFolder}/${cleanFilename}` : undefined),
    };
  });

  return { mods: nextMods, updatedCount };
}

/**
 * Resolves the best downloadable .mrpack version from Modrinth for a Modpack search hit.
 */
export async function resolveBestModpackVersion(
  projectIdOrSlug: string,
  preferredLoader?: string,
  preferredMcVersion?: string
): Promise<{
  versionNumber: string;
  fileUrl: string;
  filename: string;
  gameVersions: string[];
  loaders: string[];
} | null> {
  const qs = new URLSearchParams();
  if (preferredLoader && preferredLoader !== 'all' && preferredLoader !== 'vanilla') {
    qs.set('loaders', JSON.stringify([preferredLoader]));
  }
  if (preferredMcVersion && preferredMcVersion !== 'all') {
    qs.set('game_versions', JSON.stringify([preferredMcVersion]));
  }

  let versions: ModrinthVersion[] = [];
  if (qs.toString()) {
    try {
      versions = await fetchModrinthJson<ModrinthVersion[]>(
        `/project/${encodeURIComponent(projectIdOrSlug)}/version?${qs.toString()}`
      );
    } catch {
      versions = [];
    }
  }
  if (versions.length === 0) {
    versions = await fetchModrinthJson<ModrinthVersion[]>(
      `/project/${encodeURIComponent(projectIdOrSlug)}/version`
    );
  }

  for (const v of versions) {
    const files = Array.isArray(v.files) ? v.files : [];
    const mrpackFile =
      files.find((f) => f.filename.toLowerCase().endsWith('.mrpack') && f.primary) ||
      files.find((f) => f.filename.toLowerCase().endsWith('.mrpack')) ||
      files.find((f) => f.primary) ||
      files[0];
    if (mrpackFile?.url) {
      return {
        versionNumber: v.version_number,
        fileUrl: mrpackFile.url,
        filename: mrpackFile.filename,
        gameVersions: v.game_versions || [],
        loaders: v.loaders || [],
      };
    }
  }
  return null;
}

export function formatDownloads(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
}
