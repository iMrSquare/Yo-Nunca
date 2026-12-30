// Sesión de administración: un token firmado con caducidad. Al derivarse de
// ADMIN_PASSWORD no hay que guardar nada en el servidor: sobrevive a los
// reinicios y cambiar la contraseña invalida todas las sesiones abiertas.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const SESSION_MS = 12 * 60 * 60 * 1000;

const sha256 = (value) => createHash('sha256').update(value).digest();
// Se comparan los hashes para que el tiempo no dependa ni del contenido ni de la longitud.
const safeEqual = (a, b) => timingSafeEqual(sha256(a), sha256(b));
const sign = (expires, secret) => createHmac('sha256', secret).update(`yn-admin:${expires}`).digest('hex');

export function login(password) {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret || typeof password !== 'string' || !safeEqual(password, secret)) return null;
  const expires = String(Date.now() + SESSION_MS);
  return `${expires}.${sign(expires, secret)}`;
}

function isValidToken(token) {
  const secret = process.env.ADMIN_PASSWORD;
  const match = /^(\d{1,15})\.([0-9a-f]{64})$/.exec(token);
  if (!secret || !match) return false;
  const [, expires, signature] = match;
  return safeEqual(signature, sign(expires, secret)) && Number(expires) > Date.now();
}

export function requireAdmin(req, res, next) {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  if (scheme === 'Bearer' && token && isValidToken(token)) {
    next();
    return;
  }
  res.status(401).json({ error: 'Sesión de administración no válida o caducada' });
}
