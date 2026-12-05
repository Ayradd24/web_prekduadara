import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_TOKEN_KEY, isJwtTokenStructurallyValid } from './lib/authToken';

export function proxy(request: NextRequest) {
  const token = request.cookies.get(AUTH_TOKEN_KEY)?.value;
  const isValidToken = isJwtTokenStructurallyValid(token);
  const { pathname } = request.nextUrl;

  if (pathname === '/') {
    const targetPath = isValidToken ? '/dashboard' : '/login';
    return NextResponse.redirect(new URL(targetPath, request.url));
  }

  if (!isValidToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('reason', 'auth_required');
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/dashboard', '/dashboard/:path*'],
};
