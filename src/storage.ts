import type { QuestionList, Stats } from './types';
import { SEED_LISTS, SEED_CHALLENGES } from './seed';

interface StatsResponse {
  games: number;
  questions: number;
  challenges: number;
  byCat: Record<string, number>;
  recent: { id: number; label: string; n: number; challenges: number; challengesEnabled: boolean; startedAt: number }[];
}

// Token que devuelve el login de /adm; el servidor lo exige para modificar datos.
const ADMIN_TOKEN_KEY = 'yn_admin_token';

export type AdminResult = 'ok' | 'unauthorized' | 'error';

export function hasAdminSession(): boolean {
  return sessionStorage.getItem(ADMIN_TOKEN_KEY) !== null;
}

async function adminFetch(url: string, init: RequestInit = {}): Promise<Response | 'unauthorized' | 'error'> {
  const token = sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? '';
  try {
    const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    if (res.ok) return res;
    if (res.status !== 401) return 'error';
    // No borrar un token más nuevo si la respuesta llega tras volver a entrar
    if (sessionStorage.getItem(ADMIN_TOKEN_KEY) === token) sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    return 'unauthorized';
  } catch {
    return 'error';
  }
}

async function adminRequest(url: string, init: RequestInit): Promise<AdminResult> {
  const res = await adminFetch(url, init);
  return typeof res === 'string' ? res : 'ok';
}

function formatWhen(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const time = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (days <= 0) return `Hoy, ${time}`;
  if (days === 1) return `Ayer, ${time}`;
  if (days < 7) return `Hace ${days} días, ${time}`;
  return `${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}, ${time}`;
}

export async function fetchLists(): Promise<QuestionList[]> {
  try {
    const res = await fetch('/api/lists');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length) return data;
    }
  } catch {
    // sin conexión con el servidor — se juega con las listas de fábrica
  }
  return SEED_LISTS;
}

// Listas completas, también las protegidas. Sin listas de fábrica como alternativa:
// si fallara la carga, editarlas y guardar machacaría las del servidor.
export async function fetchAdminLists(): Promise<QuestionList[] | 'unauthorized' | 'error'> {
  const res = await adminFetch('/api/admin/lists');
  if (typeof res === 'string') return res;
  try {
    const data = await res.json();
    return Array.isArray(data) ? data : 'error';
  } catch {
    return 'error';
  }
}

const WRONG_PASSWORD = 'Contraseña incorrecta';
const CHECK_FAILED = 'No se pudo comprobar la contraseña';

function rejectedMessage(res: Response): string {
  if (res.status !== 429) return CHECK_FAILED;
  const minutes = Math.max(1, Math.ceil(Number(res.headers.get('Retry-After')) / 60) || 1);
  return `Demasiados intentos. Prueba de nuevo en ${minutes} min`;
}

// Devuelve las preguntas de una lista protegida o, si no se abre, el mensaje de error.
export async function unlockList(id: string, password: string): Promise<string[] | string> {
  try {
    const res = await fetch(`/api/lists/${encodeURIComponent(id)}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) return rejectedMessage(res);
    const data = await res.json();
    return data.ok === true && Array.isArray(data.questions) ? data.questions : WRONG_PASSWORD;
  } catch {
    return CHECK_FAILED;
  }
}

export function saveLists(lists: QuestionList[]): Promise<AdminResult> {
  return adminRequest('/api/lists', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lists),
    keepalive: true,
  });
}

export async function fetchChallenges(): Promise<string[]> {
  try {
    const res = await fetch('/api/challenges');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length) return data;
    }
  } catch {
    // sin conexión con el servidor — se juega con los retos de fábrica
  }
  return SEED_CHALLENGES;
}

export function saveChallenges(challenges: string[]): Promise<AdminResult> {
  return adminRequest('/api/challenges', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(challenges),
    keepalive: true,
  });
}

export async function fetchStats(): Promise<Stats | 'unauthorized' | 'error'> {
  const res = await adminFetch('/api/stats');
  if (typeof res === 'string') return res;
  try {
    const data: StatsResponse = await res.json();
    return {
      games: data.games ?? 0,
      questions: data.questions ?? 0,
      challenges: data.challenges ?? 0,
      byCat: data.byCat ?? {},
      recent: (data.recent ?? []).map((r) => ({
        id: r.id, label: r.label, n: r.n, challenges: r.challenges,
        challengesEnabled: r.challengesEnabled, when: formatWhen(r.startedAt),
      })),
    };
  } catch {
    return 'error';
  }
}

export async function startGameRemote(label: string, challengesEnabled: boolean): Promise<number | null> {
  try {
    const res = await fetch('/api/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, challengesEnabled }),
    });
    if (res.ok) return (await res.json()).id ?? null;
  } catch {
    // sin conexión — la partida no se registra
  }
  return null;
}

// Abre la sesión de administración. Devuelve null si va bien o el mensaje de error.
export async function loginAdmin(password: string): Promise<string | null> {
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) return rejectedMessage(res);
    const data = await res.json();
    if (data.ok !== true || typeof data.token !== 'string') return WRONG_PASSWORD;
    sessionStorage.setItem(ADMIN_TOKEN_KEY, data.token);
    return null;
  } catch {
    return CHECK_FAILED;
  }
}

export function recordQuestionRemote(game: Promise<number | null>, catId: string): void {
  void game.then((id) => {
    if (id == null) return;
    return fetch(`/api/games/${id}/question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ catId }),
      keepalive: true,
    });
  }).catch(() => { /* sin conexión — se pierde el evento */ });
}

export function recordChallengeRemote(game: Promise<number | null>): void {
  void game.then((id) => {
    if (id == null) return;
    return fetch(`/api/games/${id}/challenge`, { method: 'POST', keepalive: true });
  }).catch(() => { /* sin conexión — se pierde el evento */ });
}

export function deleteGameRemote(id: number): Promise<AdminResult> {
  return adminRequest(`/api/games/${id}`, { method: 'DELETE' });
}
