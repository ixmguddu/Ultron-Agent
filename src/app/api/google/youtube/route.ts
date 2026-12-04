import { NextRequest, NextResponse } from 'next/server';
import { getValidGoogleAccessToken } from '@/lib/auth';
import { generateYouTubeCoach } from '@/lib/gemini';
import { fetchYouTubeDashboard } from '@/lib/google';
import type { MemoryItem } from '@/types/ultron';

export async function GET() {
  const auth = await getValidGoogleAccessToken();
  if (!auth) {
    return NextResponse.json({ error: 'Google account not connected.' }, { status: 401 });
  }

  try {
    const data = await fetchYouTubeDashboard(auth.accessToken);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load YouTube data.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await getValidGoogleAccessToken();
  if (!auth) {
    return NextResponse.json({ error: 'Google account not connected.' }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      memories?: MemoryItem[];
    };
    const dashboard = await fetchYouTubeDashboard(auth.accessToken);
    if (!dashboard.channel) {
      return NextResponse.json(
        { error: 'No YouTube channel found on this Google account.' },
        { status: 404 }
      );
    }

    const coach = await generateYouTubeCoach({
      channel: dashboard.channel,
      videos: dashboard.videos,
      comments: dashboard.comments,
      memories: body.memories || [],
    });

    return NextResponse.json({
      ...dashboard,
      coach,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate YouTube coaching.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
