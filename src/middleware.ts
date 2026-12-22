import { defineMiddleware } from 'astro:middleware';
import { authenticate } from './lib/server/auth';
import { failure, HttpError, sameOrigin } from './lib/server/http';

export const onRequest = defineMiddleware(async (context, next) => {
  const path = context.url.pathname.replace(/\/$/, '');
  if (!(path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/') || path.startsWith('/api/auth/'))) return next();
  const response = await (async () => {
    try {
      if (context.url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(context.url.hostname)) {
        return new Response('El panel requiere HTTPS.', { status: 400 });
      }
      if (!['GET', 'HEAD', 'OPTIONS'].includes(context.request.method)) sameOrigin(context);
      const publicRoute = path === '/admin/login' || path === '/api/auth/login' || path === '/api/auth/logout';
      if (!publicRoute) {
        const user = await authenticate(context);
        if (!user) {
          if (path.startsWith('/api/')) throw new HttpError(401, 'Tu sesión terminó. Vuelve a iniciar sesión.');
          return context.redirect('/admin/login', 303);
        }
        context.locals.usuario = user;
        if (['/admin/usuarios', '/admin/configuracion'].includes(path) && user.rol_id !== 'administrador') return context.redirect('/admin', 303);
      }
      return await next();
    } catch (error) { return failure(error); }
  })();
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'same-origin');
  return response;
});
