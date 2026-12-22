import type { APIRoute } from 'astro';
import { authenticate, limitLogin, logout, requireUser, startSession } from '../../../lib/server/auth';
import { getDatabase } from '../../../lib/server/cloudflare';
import { failure, HttpError, json, readJson, emailValue } from '../../../lib/server/http';
import { hashPassword, validPassword, verifyPassword } from '../../../lib/server/password';

export const POST: APIRoute = async (context) => {
  try {
    const action = context.params.action;
    if (action === 'logout') { await logout(context); return context.redirect('/admin/login', 303); }
    if (action === 'refresh') {
      const user = await authenticate(context);
      if (!user) throw new HttpError(401, 'Tu sesión terminó. Vuelve a iniciar sesión.');
      return json({ ok: true });
    }
    const data = await readJson(context.request);
    if (action === 'login') {
      const email = emailValue(data);
      await limitLogin(context, email);
      const password = typeof data.password === 'string' ? data.password : '';
      if (!validPassword(password)) throw new HttpError(401, 'El correo o la contraseña no son correctos.');
      const user = await getDatabase(context.locals).prepare('SELECT id, password_hash, activo FROM usuarios WHERE email = ?').bind(email).first<{ id: string; password_hash: string; activo: number }>();
      // Hash de igual coste para que un correo inexistente no tenga respuesta rápida.
      const dummy = 'scrypt$16384$8$5$00000000000000000000000000000000$' + '00'.repeat(32);
      const valid = await verifyPassword(password, user?.password_hash ?? dummy);
      if (!user || !user.activo || !valid) throw new HttpError(401, 'El correo o la contraseña no son correctos.');
      await startSession(context, user.id);
      return json({ ok: true, redirect: '/admin' });
    }
    if (action === 'password') {
      const user = requireUser(context);
      const current = typeof data.actual === 'string' ? data.actual : '';
      const password = typeof data.password === 'string' ? data.password : '';
      if (!validPassword(current) || !validPassword(password)) throw new HttpError(400, 'Usa una contraseña de entre 12 y 128 caracteres.');
      await limitLogin(context, user.email);
      const row = await getDatabase(context.locals).prepare('SELECT password_hash FROM usuarios WHERE id = ?').bind(user.id).first<{ password_hash: string }>();
      if (!row || !await verifyPassword(current, row.password_hash)) throw new HttpError(400, 'La contraseña actual no es correcta.');
      const db = getDatabase(context.locals);
      await db.batch([
        db.prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?').bind(await hashPassword(password), user.id),
        db.prepare('UPDATE sesiones SET revocada=1 WHERE usuario_id=?').bind(user.id),
      ]);
      await startSession(context, user.id);
      return json({ ok: true });
    }
    throw new HttpError(404, 'Esta operación no existe.');
  } catch (error) { return failure(error); }
};
