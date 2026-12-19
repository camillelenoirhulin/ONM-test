// Cryptographie : chiffrement au repos (AES-256-GCM), jetons, signatures d'URL, mots de passe (scrypt).
import crypto from 'node:crypto';
import { appSecret } from './env';

const keyCache = new Map<string, Buffer>();
/** Une clé distincte par usage (partitions, RIB, liens…), dérivée du secret applicatif. */
function key(purpose: string): Buffer {
  let k = keyCache.get(purpose);
  if (!k) {
    k = crypto.createHmac('sha256', appSecret()).update(`key:${purpose}`).digest();
    keyCache.set(purpose, k);
  }
  return k;
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256(s: string): string {
  return crypto.createHash('sha256').update(s).digest('hex');
}

export function encrypt(data: Buffer, purpose: string): Buffer {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(purpose), iv);
  const enc = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]);
}

export function decrypt(blob: Buffer, purpose: string): Buffer {
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const data = blob.subarray(28);
  const d = crypto.createDecipheriv('aes-256-gcm', key(purpose), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]);
}

export function encryptText(s: string, purpose: string): string {
  return encrypt(Buffer.from(s, 'utf8'), purpose).toString('base64url');
}
export function decryptText(s: string, purpose: string): string {
  return decrypt(Buffer.from(s, 'base64url'), purpose).toString('utf8');
}

export function sign(data: string, purpose = 'signature'): string {
  return crypto.createHmac('sha256', key(purpose)).update(data).digest('base64url');
}
export function verifySignature(data: string, sig: string, purpose = 'signature'): boolean {
  const a = Buffer.from(sign(data, purpose));
  const b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Mots de passe (comptes admin / staff) ----------
const SCRYPT = { N: 16384, r: 8, p: 1 } as const;

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64, SCRYPT);
  return `scrypt$${salt.toString('base64url')}$${h.toString('base64url')}`;
}

export function verifyPassword(pw: string, stored: string | null | undefined): boolean {
  // Même coût de calcul quand le compte n'existe pas : pas de différence de timing exploitable.
  const parts = (stored ?? 'scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAA').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'base64url');
  const expected = Buffer.from(parts[2], 'base64url');
  const h = crypto.scryptSync(pw, salt, expected.length || 64, SCRYPT);
  return !!stored && expected.length > 0 && h.length === expected.length && crypto.timingSafeEqual(h, expected);
}

/** Longueur minimale d'un mot de passe staff / admin. */
export const MIN_PASSWORD = 12;
