// Contraseñas de las listas: solo se guarda su hash (scrypt con sal aleatoria),
// así que se pueden comprobar o cambiar, pero no recuperar.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const HASH_BYTES = 32;
const HASH_RE = /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{64})$/;

export const isHashed = (stored) => HASH_RE.test(stored);

export function hashPassword(password) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(password, salt, HASH_BYTES).toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const match = HASH_RE.exec(stored);
  if (!match || typeof password !== 'string') return false;
  const [, salt, hash] = match;
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, 'hex'), HASH_BYTES), Buffer.from(hash, 'hex'));
}
