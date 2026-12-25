// Central API URL helper so fetch('/api/...') works in both web browser
// and standalone Electron desktop app (.exe running from file:// protocol).
export const DEFAULT_DESKTOP_API_BASE = 'https://frost-launcher.ai.studio';

export function isFileProtocol(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'file:';
}

export function getApiBaseUrl(): string {
  if (!isFileProtocol()) return '';
  try {
    const custom = localStorage.getItem('frost-api-base-url');
    if (custom && /^https?:\/\//i.test(custom)) return custom.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  return DEFAULT_DESKTOP_API_BASE;
}

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${cleanPath}`;
}
