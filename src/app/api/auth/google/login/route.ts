import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  GOOGLE_CALENDAR_WRITE_SCOPE,
  GOOGLE_READONLY_SCOPES,
  getAppOrigin,
  isGoogleOAuthConfigured,
  setOAuthStateCookie,
} from '@/lib/auth';

export async function GET(request: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    const origin = getAppOrigin(request);
    return NextResponse.redirect(
      new URL('/google?error=missing_google_oauth_env', origin)
    );
  }

  const upgrade = request.nextUrl.searchParams.get('upgrade');
  const rawReturn = request.nextUrl.searchParams.get('returnTo') || '/google';
  const returnTo =
    rawReturn.startsWith('/') && !rawReturn.startsWith('//') ? rawReturn : '/google';

  const nonce = crypto.randomBytes(16).toString('hex');
  const statePayload = Buffer.from(
    JSON.stringify({ nonce, returnTo }),
    'utf8'
  ).toString('base64url');

  await setOAuthStateCookie(nonce);

  const scopes =
    upgrade === 'calendar_write'
      ? [...GOOGLE_READONLY_SCOPES, GOOGLE_CALENDAR_WRITE_SCOPE]
      : GOOGLE_READONLY_SCOPES;

  const origin = getAppOrigin(request);
  const redirectUri = `${origin}/api/auth/google/callback`;

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID!);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', scopes.join(' '));
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('include_granted_scopes', 'true');
  authUrl.searchParams.set('prompt', upgrade ? 'consent' : 'select_account consent');
  authUrl.searchParams.set('state', statePayload);

  return NextResponse.redirect(authUrl);
}
