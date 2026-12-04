import { NextResponse } from 'next/server';
import {
  GOOGLE_CALENDAR_WRITE_SCOPE,
  getGoogleSession,
  isGoogleOAuthConfigured,
} from '@/lib/auth';

export async function GET() {
  const session = await getGoogleSession();
  const scopes = session?.scopes || [];

  return NextResponse.json({
    connected: Boolean(session),
    email: session?.email,
    name: session?.name,
    picture: session?.picture,
    scopes,
    hasReadOnly:
      scopes.includes('https://www.googleapis.com/auth/youtube.readonly') ||
      scopes.includes('https://www.googleapis.com/auth/calendar.readonly'),
    hasCalendarWrite: scopes.includes(GOOGLE_CALENDAR_WRITE_SCOPE),
    envConfigured: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID),
      googleOAuth: isGoogleOAuthConfigured(),
    },
  });
}
