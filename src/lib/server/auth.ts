import { env } from 'cloudflare:workers';
import type { APIContext } from 'astro';
import { SignJWT, jwtVerify } from 'jose';
import { getDatabase } from './cloudflare';
import { HttpError } from './http';

export const ACCESS_SECONDS = 15 * 60;
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
export interface AuthUser { id: string; email: string; nombre: string; rol_id: 'administrador' | 'editor'; sesion_id: string; }
interface SessionUser extends AuthUser { expira_en: number; refresh_hash: string; refresh_anterior_hash: string | null; rotada_en: number | null; }
const now = () => Math.floor(Date.now() / 1000);
function secret(): Uint8Array {
  const value = env.AUTH_SECRET;
  if (!value || new TextEncoder().encode(value).byteLength < 32) throw new HttpError(503, 'Falta configurar AUTH_SECRET para habilitar el acceso.');
  return new TextEncoder().encode(value);
}
function cookieNames(context: APIContext) {
  const prefix = context.url.protocol === 'https:' ? '__Host-' : '';
  return { access: `${prefix}ca_access`, refresh: `${prefix}ca_refresh` };
}
async function sign(userId: string, sid: string, kind: 'access' | 'refresh', expires: number) {
  return new SignJWT({ sid, kind }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId).setIssuer('corazones-admin').setAudience('corazones-admin')
    .setIssuedAt().setJti(crypto.randomUUID()).setExpirationTime(expires).sign(secret());
}
async function verify(token: string, kind: 'access' | 'refresh') {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'], issuer: 'corazones-admin', audience: 'corazones-admin', typ: 'JWT', requiredClaims: ['sub', 'exp', 'iat', 'jti'] });
    return payload.kind === kind && typeof payload.sid === 'string' ? payload : null;
  } catch (error) { if (error instanceof HttpError) throw error; return null; }
}
export async function tokenHash(value: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}
async function sessionUser(context: APIContext, sid: string, userId: string): Promise<SessionUser | null> {
  return getDatabase(context.locals).prepare(`SELECT u.id, u.email, u.nombre, u.rol_id, s.id AS sesion_id, s.expira_en, s.refresh_hash, s.refresh_anterior_hash, s.rotada_en
    FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.id = ? AND u.id = ? AND u.activo = 1 AND s.revocada = 0 AND s.expira_en > ?`).bind(sid, userId, now()).first<SessionUser>();
}
function setCookies(context: APIContext, access: string, refresh: string | null, expires: number) {
  const names = cookieNames(context);
  const options = { path: '/', httpOnly: true, secure: context.url.protocol === 'https:', sameSite: 'strict' as const };
  context.cookies.set(names.access, access, { ...options, maxAge: Math.min(ACCESS_SECONDS, expires - now()) });
  if (refresh) context.cookies.set(names.refresh, refresh, { ...options, maxAge: expires - now() });
}
export function clearCookies(context: APIContext) {
  const names = cookieNames(context);
  for (const name of Object.values(names)) context.cookies.delete(name, { path: '/', secure: context.url.protocol === 'https:', httpOnly: true, sameSite: 'strict' });
}
export async function startSession(context: APIContext, userId: string) {
  const sid = crypto.randomUUID();
  const expires = now() + SESSION_SECONDS;
  const refresh = await sign(userId, sid, 'refresh', expires);
  const access = await sign(userId, sid, 'access', now() + ACCESS_SECONDS);
  const db = getDatabase(context.locals);
  await db.batch([
    db.prepare('DELETE FROM sesiones WHERE expira_en <= ?').bind(now()),
    db.prepare('DELETE FROM intentos_acceso WHERE ventana < ?').bind(now() - 900),
    db.prepare('INSERT INTO sesiones (id, usuario_id, refresh_hash, expira_en) VALUES (?, ?, ?, ?)').bind(sid, userId, await tokenHash(refresh), expires),
  ]);
  setCookies(context, access, refresh, expires);
}
export async function authenticate(context: APIContext, allowRefresh = true): Promise<AuthUser | null> {
  const names = cookieNames(context);
  const access = context.cookies.get(names.access)?.value;
  if (access) {
    const payload = await verify(access, 'access');
    if (payload?.sub && typeof payload.sid === 'string') {
      const user = await sessionUser(context, payload.sid, payload.sub);
      if (user) return user;
    }
  }
  if (!allowRefresh) return null;
  const refresh = context.cookies.get(names.refresh)?.value;
  if (!refresh) return null;
  const payload = await verify(refresh, 'refresh');
  if (!payload?.sub || typeof payload.sid !== 'string') { clearCookies(context); return null; }
  const user = await sessionUser(context, payload.sid, payload.sub);
  if (!user) { clearCookies(context); return null; }
  const hash = await tokenHash(refresh);
  if (hash !== user.refresh_hash) {
    // Dos pestañas pueden enviar el mismo refresh antes de recibir la nueva cookie.
    // Durante 10 s se entrega sólo acceso: nunca se repone el refresh anterior.
    if (hash === user.refresh_anterior_hash && user.rotada_en !== null && now() - user.rotada_en <= 10) {
      setCookies(context, await sign(user.id, user.sesion_id, 'access', Math.min(now() + ACCESS_SECONDS, user.expira_en)), null, user.expira_en);
      return user;
    }
    await getDatabase(context.locals).prepare('UPDATE sesiones SET revocada = 1 WHERE id = ?').bind(user.sesion_id).run();
    clearCookies(context); return null;
  }
  const nextRefresh = await sign(user.id, user.sesion_id, 'refresh', user.expira_en);
  const result = await getDatabase(context.locals).prepare('UPDATE sesiones SET refresh_anterior_hash = refresh_hash, refresh_hash = ?, rotada_en = ? WHERE id = ? AND refresh_hash = ? AND revocada = 0')
    .bind(await tokenHash(nextRefresh), now(), user.sesion_id, hash).run();
  if (result.meta.changes !== 1) return authenticate(context);
  setCookies(context, await sign(user.id, user.sesion_id, 'access', Math.min(now() + ACCESS_SECONDS, user.expira_en)), nextRefresh, user.expira_en);
  return user;
}
export async function logout(context: APIContext) {
  // Se revoca incluso si el JWT de acceso ya expiró.
  const token = context.cookies.get(cookieNames(context).refresh)?.value;
  if (token) {
    const payload = await verify(token, 'refresh');
    if (typeof payload?.sid === 'string' && payload.sub) await getDatabase(context.locals).prepare('UPDATE sesiones SET revocada = 1 WHERE id = ? AND usuario_id = ?').bind(payload.sid, payload.sub).run();
  }
  clearCookies(context);
}
export function requireUser(context: APIContext, admin = false): AuthUser {
  const user = context.locals.usuario;
  if (!user) throw new HttpError(401, 'Tu sesión terminó. Vuelve a iniciar sesión.');
  if (admin && user.rol_id !== 'administrador') throw new HttpError(403, 'Sólo un administrador puede realizar esta acción.');
  return user;
}
export async function limitLogin(context: APIContext, email: string) {
  const db = getDatabase(context.locals);
  const time = now();
  const ip = context.request.headers.get('CF-Connecting-IP') ?? 'local';
  for (const [value, limit] of [[`ip:${ip}`, 30], [`email:${email}`, 10]] as const) {
    const key = await tokenHash(value);
    const row = await db.prepare(`INSERT INTO intentos_acceso (clave, ventana, cantidad) VALUES (?, ?, 1)
      ON CONFLICT(clave) DO UPDATE SET cantidad = CASE WHEN ventana <= ? THEN 1 ELSE cantidad + 1 END,
      ventana = CASE WHEN ventana <= ? THEN excluded.ventana ELSE ventana END RETURNING cantidad`).bind(key, time, time - 900, time - 900).first<{ cantidad: number }>();
    if (!row || row.cantidad > limit) throw new HttpError(429, 'Demasiados intentos. Espera 15 minutos antes de volver a entrar.');
  }
}
