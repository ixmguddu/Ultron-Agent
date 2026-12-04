import { NextRequest, NextResponse } from 'next/server';
import {
  consumeOAuthStateCookie,
  getAppOrigin,
  getGoogleSession,
  isGoogleOAuthConfigured,
  setGoogleSessionCookie,
} from '@/lib/auth';

export async function GET(request: NextRequest) {
  const origin = getAppOrigin(request);
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(new URL('/google?error=missing_google_oauth_env', origin));
  }

  const error = request.nextUrl.searchParams.get('error');
  if (error) {
    return NextResponse.redirect(
      new URL(`/google?error=${encodeURIComponent(error)}`, origin)
    );
  }

  const code = request.nextUrl.searchParams.get('code');
  const stateParam = request.nextUrl.searchParams.get('state');
  const expectedNonce = await consumeOAuthStateCookie();

  let returnTo = '/google';
  let nonceValid = false;

  if (stateParam && expectedNonce) {
    try {
      const decoded = JSON.parse(
        Buffer.from(stateParam, 'base64url').toString('utf8')
      ) as { nonce?: string; returnTo?: string };
      nonceValid = decoded.nonce === expectedNonce;
      if (
        decoded.returnTo &&
        decoded.returnTo.startsWith('/') &&
        !decoded.returnTo.startsWith('//')
      ) {
        returnTo = decoded.returnTo;
      }
    } catch {
      nonceValid = false;
    }
  }

  if (!code || !nonceValid) {
    return NextResponse.redirect(new URL('/google?error=invalid_oauth_state', origin));
  }

  const redirectUri = `${origin}/api/auth/google/callback`;
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(new URL('/google?error=token_exchange_failed', origin));
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
  };

  let email: string | undefined;
  let name: string | undefined;
  let picture: string | undefined;

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (userRes.ok) {
    const info = (await userRes.json()) as {
      email?: string;
      name?: string;
      picture?: string;
    };
    email = info.email;
    name = info.name;
    picture = info.picture;
  }

  const existing = await getGoogleSession();
  await setGoogleSessionCookie({
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || existing?.refreshToken,
    expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
    scopes: tokenData.scope ? tokenData.scope.split(' ') : existing?.scopes || [],
    email: email || existing?.email,
    name: name || existing?.name,
    picture: picture || existing?.picture,
  });

  return NextResponse.redirect(new URL(`${returnTo}?connected=1`, origin));
}
