import crypto from 'crypto';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

const SESSION_COOKIE_NAME = 'ultron_google_session';
const OAUTH_STATE_COOKIE = 'ultron_oauth_state';

export const GOOGLE_READONLY_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/calendar.readonly',
];

export const GOOGLE_CALENDAR_WRITE_SCOPE =
  'https://www.googleapis.com/auth/calendar.events';

export interface GoogleSessionData {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  scopes: string[];
  email?: string;
  name?: string;
  picture?: string;
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.AUTH_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    'ultron-local-dev-fallback-key';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptPayload(data: unknown): string {
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const json = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

export function decryptPayload<T>(token: string): T | null {
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function getAppOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https';
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  const host = request.headers.get('host');
  if (host) {
    const proto = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https';
    return `${proto}://${host}`;
  }
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  }
  return request.nextUrl.origin;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export async function getGoogleSession(): Promise<GoogleSessionData | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  const session = decryptPayload<GoogleSessionData>(raw);
  if (!session || !session.accessToken) return null;
  return session;
}

export async function setGoogleSessionCookie(session: GoogleSessionData): Promise<void> {
  const store = await cookies();
  const isProd = process.env.NODE_ENV === 'production';
  store.set(SESSION_COOKIE_NAME, encryptPayload(session), {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function clearGoogleSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

export async function setOAuthStateCookie(state: string): Promise<void> {
  const store = await cookies();
  const isProd = process.env.NODE_ENV === 'production';
  store.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 10,
  });
}

export async function consumeOAuthStateCookie(): Promise<string | undefined> {
  const store = await cookies();
  const val = store.get(OAUTH_STATE_COOKIE)?.value;
  store.delete(OAUTH_STATE_COOKIE);
  return val;
}

export async function getValidGoogleAccessToken(): Promise<{
  accessToken: string;
  session: GoogleSessionData;
} | null> {
  const session = await getGoogleSession();
  if (!session) return null;

  // Refresh if token expires within 2 minutes
  if (Date.now() < session.expiresAt - 120_000) {
    return { accessToken: session.accessToken, session };
  }

  if (!session.refreshToken || !isGoogleOAuthConfigured()) {
    return null;
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: session.refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!res.ok) {
    return null;
  }

  const refreshed = (await res.json()) as {
    access_token: string;
    expires_in: number;
    scope?: string;
  };

  const updated: GoogleSessionData = {
    ...session,
    accessToken: refreshed.access_token,
    expiresAt: Date.now() + (refreshed.expires_in || 3600) * 1000,
    scopes: refreshed.scope ? refreshed.scope.split(' ') : session.scopes,
  };

  await setGoogleSessionCookie(updated);
  return { accessToken: updated.accessToken, session: updated };
}
