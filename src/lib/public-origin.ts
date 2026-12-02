import type { NextRequest } from 'next/server';

/**
 * The origin the browser used to reach the app.
 *
 * Behind Tailscale Serve (or another HTTPS reverse proxy), Next sees the
 * proxied request as https://localhost:3000, so OAuth redirect URIs point at
 * the wrong host. APP_URL supplies the public origin for HTTPS requests while
 * keeping plain http://localhost development working unchanged.
 */
export function getPublicOrigin(request: NextRequest): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
  const forwardedProto = request.headers.get('x-forwarded-proto');
  const forwardedHost = request.headers.get('x-forwarded-host');
  const isHttps = request.nextUrl.protocol === 'https:' || forwardedProto === 'https';

  if (configured && isHttps) {
    return configured;
  }

  if (forwardedHost) {
    const protocol = forwardedProto || request.nextUrl.protocol.replace(':', '');
    return `${protocol}://${forwardedHost}`;
  }

  return request.nextUrl.origin;
}
