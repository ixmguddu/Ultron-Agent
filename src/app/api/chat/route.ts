import { NextRequest, NextResponse } from 'next/server';
import {
  GOOGLE_CALENDAR_WRITE_SCOPE,
  getValidGoogleAccessToken,
} from '@/lib/auth';
import { chatWithUltron } from '@/lib/gemini';
import { fetchTodayCalendarEvents, fetchYouTubeDashboard } from '@/lib/google';
import type { MemoryItem } from '@/types/ultron';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      message?: string;
      history?: Array<{ role: 'user' | 'ultron'; text: string }>;
      memories?: MemoryItem[];
      timeZone?: string;
    };

    const message = body.message?.trim();
    if (!message) {
      return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
    }

    const timeZone = body.timeZone || 'Asia/Kolkata';
    let todayEvents;
    let youtubeStats = null;
    let hasCalendarWrite = false;

    const googleAuth = await getValidGoogleAccessToken();
    if (googleAuth) {
      hasCalendarWrite = googleAuth.session.scopes.includes(GOOGLE_CALENDAR_WRITE_SCOPE);
      // Fetch lightweight Google context in parallel, ignoring individual scope/quota errors
      const [eventsRes, ytRes] = await Promise.allSettled([
        fetchTodayCalendarEvents(googleAuth.accessToken, timeZone),
        fetchYouTubeDashboard(googleAuth.accessToken),
      ]);
      if (eventsRes.status === 'fulfilled') todayEvents = eventsRes.value;
      if (ytRes.status === 'fulfilled') youtubeStats = ytRes.value.channel;
    }

    const result = await chatWithUltron({
      message,
      history: body.history || [],
      memories: body.memories || [],
      todayEvents,
      youtubeStats,
      timeZone,
      nowIso: new Date().toISOString(),
    });

    return NextResponse.json({
      reply: result.reply,
      newMemories: result.newMemories,
      calendarProposal: result.calendarProposal
        ? {
            ...result.calendarProposal,
            needsUpgrade: googleAuth ? !hasCalendarWrite : true,
            googleConnected: Boolean(googleAuth),
          }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process chat.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
