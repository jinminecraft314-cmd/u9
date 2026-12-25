import type { ModLoader } from '../types/launcher';

export interface LoaderVersionItem {
  version: string;
  stable: boolean;
}

const loaderCache = new Map<string, LoaderVersionItem[]>();

export async function fetchLoaderVersions(
  loader: ModLoader,
  mcVersion: string
): Promise<LoaderVersionItem[]> {
  if (loader === 'vanilla') {
    return [{ version: mcVersion, stable: true }];
  }
  const key = `${loader}:${mcVersion}`;
  const cached = loaderCache.get(key);
  if (cached) return cached;

  try {
    if (loader === 'fabric') {
      const res = await fetch(
        `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}`
      );
      if (res.ok) {
        const data = (await res.json()) as Array<{
          loader: { version: string; stable: boolean };
        }>;
        const list = data.map((d) => ({
          version: d.loader.version,
          stable: Boolean(d.loader.stable),
        }));
        if (list.length > 0) {
          loaderCache.set(key, list);
          return list;
        }
      }
      // Fallback to global Fabric loader versions list
      const allRes = await fetch('https://meta.fabricmc.net/v2/versions/loader');
      if (allRes.ok) {
        const data = (await allRes.json()) as Array<{ version: string; stable: boolean }>;
        const list = data.slice(0, 80).map((d) => ({
          version: d.version,
          stable: Boolean(d.stable),
        }));
        loaderCache.set(key, list);
        return list;
      }
    }

    if (loader === 'quilt') {
      const res = await fetch(
        `https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(mcVersion)}`
      );
      if (res.ok) {
        const data = (await res.json()) as Array<{
          loader: { version: string };
        }>;
        const list = data.map((d) => ({
          version: d.loader.version,
          stable: !d.loader.version.includes('beta') && !d.loader.version.includes('alpha'),
        }));
        if (list.length > 0) {
          loaderCache.set(key, list);
          return list;
        }
      }
    }
  } catch {
    // Offline fallback handled below
  }

  return [];
}
