
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Barreira de navegação.
// A autenticação e autorização reais devem ser feitas no NestJS.

const protectedPaths = [
  '/',
  '/home',
  '/pacientes',
  '/filaEspera',
  '/Agendamentos',
];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Verifica se existe um cookie de sessão.
  const token = request.cookies.get('token')?.value;
  const hasSessionCookie = Boolean(token);

  // Verifica se a rota exige autenticação.
  const requiresLogin = protectedPaths.some(
    (path) =>
      pathname === path || pathname.startsWith(`${path}/`),
  );

  // Usuário sem cookie tentando acessar página protegida.
  if (requiresLogin && !hasSessionCookie) {
    const loginUrl = new URL('/login', request.url);

    loginUrl.searchParams.set('next', pathname);

    return NextResponse.redirect(loginUrl);
  }

  // Usuário com cookie tentando acessar a página de login.
  if (pathname === '/login' && hasSessionCookie) {
    return NextResponse.redirect(
      new URL('/', request.url),
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/pacientes/:path*',
    '/filaEspera/:path*',
    '/Agendamentos/:path*',
    '/login',
  ],
};
