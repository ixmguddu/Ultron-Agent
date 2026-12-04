import { NextRequest, NextResponse } from 'next/server';
import {
  GOOGLE_CALENDAR_WRITE_SCOPE,
  getValidGoogleAccessToken,
} from '@/lib/auth';
import { createCalendarEvent, fetchTodayCalendarEvents } from '@/lib/google';

export async function GET(request: NextRequest) {
  const auth = await getValidGoogleAccessToken();
  if (!auth) {
    return NextResponse.json({ error: 'Google account not connected.' }, { status: 401 });
  }

  try {
    const tz = request.nextUrl.searchParams.get('timeZone') || 'Asia/Kolkata';
    const events = await fetchTodayCalendarEvents(auth.accessToken, tz);
    return NextResponse.json({
      events,
      hasCalendarWrite: auth.session.scopes.includes(GOOGLE_CALENDAR_WRITE_SCOPE),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load Calendar events.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await getValidGoogleAccessToken();
  if (!auth) {
    return NextResponse.json({ error: 'Google account not connected.' }, { status: 401 });
  }

  if (!auth.session.scopes.includes(GOOGLE_CALENDAR_WRITE_SCOPE)) {
    return NextResponse.json(
      {
        needsUpgrade: true,
        error:
          'Calendar is currently connected in Read-Only mode. Grant Calendar Event permission to create events.',
      },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      summary?: string;
      startIso?: string;
      endIso?: string;
      description?: string;
      timeZone?: string;
    };

    if (!body.summary || !body.startIso || !body.endIso) {
      return NextResponse.json(
        { error: 'summary, startIso, and endIso are required.' },
        { status: 400 }
      );
    }

    const created = await createCalendarEvent(auth.accessToken, {
      summary: body.summary,
      startIso: body.startIso,
      endIso: body.endIso,
      description: body.description,
      timeZone: body.timeZone || 'Asia/Kolkata',
    });

    return NextResponse.json({ event: created });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create calendar event.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
