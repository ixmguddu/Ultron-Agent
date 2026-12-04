import { NextRequest, NextResponse } from 'next/server';
import { getValidGoogleAccessToken } from '@/lib/auth';
import { generateMorningBrief } from '@/lib/gemini';
import { fetchTodayCalendarEvents, fetchYouTubeDashboard } from '@/lib/google';
import type { CalendarEventItem, MemoryItem, YouTubeChannelStats, YouTubeVideoItem } from '@/types/ultron';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      watchlist?: string[];
      memories?: MemoryItem[];
      timeZone?: string;
    };

    const watchlist =
      Array.isArray(body.watchlist) && body.watchlist.length > 0
        ? body.watchlist.map((s) => s.trim()).filter(Boolean)
        : ['RELIANCE.NS', 'TCS.NS', 'NVDA', 'AAPL'];

    const timeZone = body.timeZone || 'Asia/Kolkata';

    let calendarEvents: CalendarEventItem[] = [];
    let youtubeStats: YouTubeChannelStats | null = null;
    let latestVideo: YouTubeVideoItem | null = null;

    const googleAuth = await getValidGoogleAccessToken();
    if (googleAuth) {
      const [calRes, ytRes] = await Promise.allSettled([
        fetchTodayCalendarEvents(googleAuth.accessToken, timeZone),
        fetchYouTubeDashboard(googleAuth.accessToken),
      ]);
      if (calRes.status === 'fulfilled') {
        calendarEvents = calRes.value;
      }
      if (ytRes.status === 'fulfilled') {
        youtubeStats = ytRes.value.channel;
        latestVideo = ytRes.value.videos[0] || null;
      }
    }

    const brief = await generateMorningBrief({
      watchlist,
      calendarEvents,
      youtubeStats,
      latestVideo,
      memories: body.memories || [],
      timeZone,
    });

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      disclaimer: 'General info, not investment advice',
      ultronIntro: brief.ultronIntro,
      spokenSummary: brief.spokenSummary,
      calendarEvents,
      youtubeStats,
      latestVideo,
      marketBrief: brief.marketBrief,
      groundingSources: brief.groundingSources,
      watchlist,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate Morning Brief.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
