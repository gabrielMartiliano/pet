import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Barreira de navegação.
// A autenticação e autorização reais são sempre validadas no NestJS.

const protectedPaths = [
  '/',
  '/home',
  '/pacientes',
  '/filaEspera',
  '/gestaoTriagens',
  '/reservas',
  '/atendimento',
  '/contato',
  '/admin',
];

function hasUnexpiredTokenCookie(token?: string): boolean {
  if (!token) return false;
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return false;
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '=',
    );
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token = request.cookies.get('token')?.value;
  const hasSessionCookie = hasUnexpiredTokenCookie(token);

  const requiresLogin = protectedPaths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (requiresLogin && !hasSessionCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === '/login' && hasSessionCookie) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/pacientes/:path*',
    '/filaEspera/:path*',
    '/gestaoTriagens/:path*',
    '/reservas/:path*',
    '/atendimento/:path*',
    '/contato/:path*',
    '/admin/:path*',
    '/login',
  ],
};
