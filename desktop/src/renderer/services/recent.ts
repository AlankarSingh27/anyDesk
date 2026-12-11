import type { RecentDevice } from './types';

const KEY = 'remotedesk.recent';
const LIMIT = 12;

function read(): RecentDevice[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as RecentDevice[]) : [];
  } catch {
    return [];
  }
}

function write(items: RecentDevice[]): void {
  localStorage.setItem(KEY, JSON.stringify(items));
}

export function listRecent(): RecentDevice[] {
  return read().sort((a, b) => b.connectedAt - a.connectedAt);
}

export function rememberDevice(id: string, name: string): RecentDevice[] {
  const items = read();
  const existing = items.find((item) => item.id === id);
  const next = [
    { id, name, connectedAt: Date.now(), favorite: existing?.favorite ?? false },
    ...items.filter((item) => item.id !== id)
  ].slice(0, LIMIT);
  write(next);
  return next;
}

export function toggleFavorite(id: string): RecentDevice[] {
  const next = read().map((item) =>
    item.id === id ? { ...item, favorite: !item.favorite } : item
  );
  write(next);
  return next;
}
