// Límite de contraseñas fallidas, en memoria (se reinicia con el servidor).
import { isIP } from 'node:net';

// Tras Cloudflare Tunnel todas las conexiones llegan desde la IP del túnel; la
// del visitante viene en CF-Connecting-IP. Quien acceda directamente al puerto
// puede inventarse esa cabecera, por eso hay además un tope global.
function clientKey(req) {
  const header = req.get('cf-connecting-ip')?.trim() ?? '';
  const ip = (isIP(header) ? header : req.socket.remoteAddress ?? '').toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
  if (isIP(ip) !== 6) return ip;
  // Un solo cliente IPv6 suele disponer de un /64 entero: cuenta como uno
  const [head, tail] = ip.split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(':') : [];
    while (groups.length + rest.length < 8) groups.push('0');
    groups.push(...rest);
  }
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':');
}

export function createLimiter({ perClient, total, windowMs }) {
  const failures = new Map();

  const active = (key) => {
    const entry = failures.get(key);
    if (entry && entry.resetAt <= Date.now()) {
      failures.delete(key);
      return undefined;
    }
    return entry;
  };
  const add = (key) => {
    const entry = active(key);
    if (entry) entry.count++;
    else failures.set(key, { count: 1, resetAt: Date.now() + windowMs });
  };
  const keys = (req, scope) => ({ client: `${scope}|${clientKey(req)}`, all: `${scope}|*` });

  return {
    // Responde 429 y devuelve true si ya no quedan intentos.
    blocked(req, res, scope = '') {
      const { client, all } = keys(req, scope);
      const hits = [[active(client), perClient], [active(all), total]]
        .filter(([entry, max]) => entry && entry.count >= max)
        .map(([entry]) => entry.resetAt);
      if (!hits.length) return false;
      const seconds = Math.max(1, Math.ceil((Math.max(...hits) - Date.now()) / 1000));
      res.set('Retry-After', String(seconds)).status(429).json({ error: 'Demasiados intentos fallidos' });
      return true;
    },
    // El tope global corta los registros nuevos, así que el mapa no crece sin fin.
    fail(req, scope = '') {
      for (const key of failures.keys()) active(key);
      const { client, all } = keys(req, scope);
      add(client);
      add(all);
    },
    succeed(req, scope = '') {
      failures.delete(keys(req, scope).client);
    },
  };
}
