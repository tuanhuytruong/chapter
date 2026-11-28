/** Visual rollout guard only; authentication remains unchanged. */
export function isPreviewRoute(pathname: string): boolean {
  return /^(?:\/|\/(?:today|review|playbooks|insights|calendar|momentum|streaks|achievements|quotes|profile|account|pricing|help|feedback)|\/(?:books|playbooks)\/[^/]+)$/.test(pathname);
}
export type UiPreviewMode = 'nousa' | 'calm' | null;
export function getUiPreviewMode({hostname, pathname, search, localDevelopment = false}: {hostname: string; pathname: string; search: string; localDevelopment?: boolean}): UiPreviewMode {
  const allowed = hostname === 'chapter-dev.srv.io.vn' || (localDevelopment && ['localhost', '127.0.0.1', '[::1]'].includes(hostname));
  const params = new URLSearchParams(search);
  const mode = params.get('uiPreview');
  if (!allowed || !isPreviewRoute(pathname)) return null;
  // Default only when absent; malformed/unknown comparisons stay motion-free.
  if (!params.has('uiPreview')) return 'calm';
  return params.getAll('uiPreview').length === 1 && (mode === 'nousa' || mode === 'calm') ? mode : null;
}
/** Carry explicit Original through DEV navigation without activating motion. */
export function getUiNavigationMode(input: Parameters<typeof getUiPreviewMode>[0]): UiPreviewMode | 'original' {
  const mode = getUiPreviewMode(input);
  const values = new URLSearchParams(input.search).getAll('uiPreview');
  return mode ?? (values.length === 1 && values[0] === 'original' && getUiPreviewMode({...input, search: ''}) === 'calm' ? 'original' : null);
}
export function isNousaPreview(input: Parameters<typeof getUiPreviewMode>[0]): boolean { return getUiPreviewMode(input) === 'nousa'; }
export function isCalmPreview(input: Parameters<typeof getUiPreviewMode>[0]): boolean { return getUiPreviewMode(input) === 'calm'; }
export function originalUrl(pathname: string, search = '', hash = ''): string {
  const params = new URLSearchParams(search);
  params.set('uiPreview', 'original');
  return `${pathname}${params.size ? `?${params}` : ''}${hash}`;
}
export function originalLibraryUrl(search: string): string { return originalUrl('/', search); }
export function internalPreviewDestination<T extends { pathname?: string; search?: string; hash?: string }>(destination: T, active: boolean | UiPreviewMode | 'original'): T {
  if (!destination.pathname || !isPreviewRoute(destination.pathname)) return destination;
  const params = new URLSearchParams(destination.search);
  params.delete('uiPreview');
  if (active) params.set('uiPreview', active === true ? 'nousa' : active);
  return { ...destination, search: params.size ? `?${params}` : '' };
}
