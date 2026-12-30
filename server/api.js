import express from 'express';
import { getLists, replaceLists, getChallenges, replaceChallenges, getStats, createGame, recordQuestion, recordChallenge, deleteGame } from './db.js';
import { SEED_LIST_IDS } from './seed.js';
import { login, requireAdmin } from './auth.js';
import { verifyPassword } from './passwords.js';
import { createLimiter } from './rate-limit.js';

function isValidList(l) {
  return (
    l && typeof l === 'object' &&
    typeof l.id === 'string' && l.id &&
    typeof l.name === 'string' &&
    typeof l.color === 'string' &&
    // `locked` solo existe en la versión pública, sin preguntas ni contraseña:
    // guardarla borraría ambas.
    l.locked === undefined &&
    (l.password === undefined || typeof l.password === 'string') &&
    (l.hasPassword === undefined || typeof l.hasPassword === 'boolean') &&
    Array.isArray(l.questions) && l.questions.every((q) => typeof q === 'string')
  );
}

const WINDOW_MS = 15 * 60 * 1000;
const adminLimiter = createLimiter({ perClient: 5, total: 100, windowMs: WINDOW_MS });
// Más margen que en /adm: en una misma fiesta todos comparten IP
const unlockLimiter = createLimiter({ perClient: 10, total: 100, windowMs: WINDOW_MS });

// Lo que ve cualquiera: de una lista protegida, solo que lo está y su tamaño.
function toPublicList({ passwordHash, ...list }) {
  if (!passwordHash) return list;
  return { ...list, questions: [], locked: true, questionCount: list.questions.length };
}

function toAdminList({ passwordHash, ...list }) {
  return passwordHash ? { ...list, hasPassword: true } : list;
}

export const api = express();
api.use(express.json({ limit: '2mb' }));

api.post('/api/admin/login', (req, res) => {
  if (adminLimiter.blocked(req, res)) return;
  const token = login(req.body?.password);
  if (token) adminLimiter.succeed(req);
  else adminLimiter.fail(req);
  res.json(token ? { ok: true, token } : { ok: false });
});

api.get('/api/lists', (_req, res) => {
  res.json(getLists().map(toPublicList));
});

api.post('/api/lists/:id/unlock', (req, res) => {
  const list = getLists().find((l) => l.id === req.params.id);
  if (!list) {
    res.status(404).json({ error: 'Lista no encontrada' });
    return;
  }
  if (list.passwordHash) {
    // El recuento es por lista: acertar una no da más intentos en las demás
    if (unlockLimiter.blocked(req, res, list.id)) return;
    if (!verifyPassword(req.body?.password, list.passwordHash)) {
      unlockLimiter.fail(req, list.id);
      res.json({ ok: false });
      return;
    }
    unlockLimiter.succeed(req, list.id);
  }
  res.json({ ok: true, questions: list.questions });
});

api.get('/api/admin/lists', requireAdmin, (_req, res) => {
  res.json(getLists().map(toAdminList));
});

api.put('/api/lists', requireAdmin, (req, res) => {
  const lists = req.body;
  if (!Array.isArray(lists) || !lists.every(isValidList)) {
    res.status(400).json({ error: 'Formato de listas inválido' });
    return;
  }
  const ids = new Set(lists.map((l) => l.id));
  if (ids.size !== lists.length) {
    res.status(400).json({ error: 'Ids de lista duplicados' });
    return;
  }
  for (const seedId of SEED_LIST_IDS) {
    if (!ids.has(seedId)) {
      res.status(400).json({ error: 'No puedes eliminar una lista inicial' });
      return;
    }
  }
  if (!replaceLists(lists)) {
    res.status(409).json({ error: 'La contraseña de una lista ha cambiado: recarga la página' });
    return;
  }
  res.json({ ok: true });
});

api.get('/api/challenges', (_req, res) => {
  res.json(getChallenges());
});

api.put('/api/challenges', requireAdmin, (req, res) => {
  const challenges = req.body;
  if (!Array.isArray(challenges) || !challenges.every((c) => typeof c === 'string' && c.trim())) {
    res.status(400).json({ error: 'Formato de retos inválido' });
    return;
  }
  replaceChallenges(challenges);
  res.json({ ok: true });
});

api.get('/api/stats', requireAdmin, (_req, res) => {
  res.json(getStats());
});

api.post('/api/games', (req, res) => {
  const label = typeof req.body?.label === 'string' ? req.body.label.slice(0, 200) : '';
  const challengesEnabled = req.body?.challengesEnabled === true;
  res.json({ id: createGame(label || 'Partida', challengesEnabled) });
});

api.post('/api/games/:id/question', (req, res) => {
  const gameId = Number(req.params.id);
  const catId = req.body?.catId;
  if (!Number.isInteger(gameId) || typeof catId !== 'string' || !catId) {
    res.status(400).json({ error: 'Petición inválida' });
    return;
  }
  if (!recordQuestion(gameId, catId)) {
    res.status(404).json({ error: 'Partida no encontrada' });
    return;
  }
  res.json({ ok: true });
});

api.post('/api/games/:id/challenge', (req, res) => {
  const gameId = Number(req.params.id);
  if (!Number.isInteger(gameId)) {
    res.status(400).json({ error: 'Petición inválida' });
    return;
  }
  if (!recordChallenge(gameId)) {
    res.status(404).json({ error: 'Partida no encontrada' });
    return;
  }
  res.json({ ok: true });
});

api.delete('/api/games/:id', requireAdmin, (req, res) => {
  const gameId = Number(req.params.id);
  if (!Number.isInteger(gameId)) {
    res.status(400).json({ error: 'Petición inválida' });
    return;
  }
  if (!deleteGame(gameId)) {
    res.status(404).json({ error: 'Partida no encontrada' });
    return;
  }
  res.json({ ok: true });
});
