// Stockage de fichiers chiffrés au repos (AES-256-GCM, une clé par type de fichier).
// L'interface (putFile / getFile / deleteFile) est volontairement minimale : pour passer à un
// stockage objet compatible S3 en production, il suffit de réimplémenter ces trois fonctions
// (le chiffrement côté application reste valable ; ajouter le chiffrement serveur du fournisseur).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { decrypt, encrypt } from './crypto';

export type StoragePrefix = 'scores' | 'ribs' | 'receipts' | 'audio' | 'chat';

const root = () => path.resolve(process.env.STORAGE_DIR ?? './storage');
const KEY_RE = /^(scores|ribs|receipts|audio|chat)\/[A-Za-z0-9_-]{16,}$/;

function resolveKey(key: string): { file: string; prefix: string } {
  if (!KEY_RE.test(key)) throw new Error('Clé de stockage invalide');
  return { file: path.join(root(), key), prefix: key.split('/')[0] };
}

export async function putFile(prefix: StoragePrefix, data: Buffer): Promise<string> {
  const key = `${prefix}/${crypto.randomBytes(18).toString('base64url')}`;
  const { file } = resolveKey(key);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, encrypt(data, `storage:${prefix}`), { mode: 0o600 });
  return key;
}

export async function getFile(key: string): Promise<Buffer> {
  const { file, prefix } = resolveKey(key);
  const blob = await fs.readFile(file);
  return decrypt(blob, `storage:${prefix}`);
}

export async function deleteFile(key: string | null | undefined): Promise<void> {
  if (!key) return;
  try {
    await fs.unlink(resolveKey(key).file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
}
