import { Buffer } from 'node:buffer';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { ScryptOptions } from 'node:crypto';

// Configuración scrypt de OWASP con 16 MiB, compatible con Workers (nodejs_compat).
const KEY_LENGTH = 32;
const options: ScryptOptions = { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 };

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export function validPassword(password: string): boolean {
  return password.length >= 12 && password.length <= 128;
}

export async function hashPassword(password: string): Promise<string> {
  if (!validPassword(password)) throw new Error('Usa una contraseña de entre 12 y 128 caracteres.');
  const salt = randomBytes(16);
  const hash = await deriveKey(password, salt);
  return `scrypt$16384$8$5$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('$');
  if (parts.length !== 6) return false;
  const [algorithm, n, r, p, salt, expected] = parts;
  if (
    algorithm !== 'scrypt' ||
    n !== '16384' ||
    r !== '8' ||
    p !== '5' ||
    !/^[a-f0-9]{32}$/.test(salt) ||
    !/^[a-f0-9]{64}$/.test(expected)
  ) {
    return false;
  }
  const actual = await deriveKey(password, Buffer.from(salt, 'hex'));
  const target = Buffer.from(expected, 'hex');
  return actual.length === target.length && timingSafeEqual(actual, target);
}
