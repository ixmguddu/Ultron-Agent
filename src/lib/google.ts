import type {
  CalendarEventItem,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from '@/types/ultron';

const YT_BASE = 'https://www.googleapis.com/youtube/v3';
const CAL_BASE = 'https://www.googleapis.com/calendar/v3';

export async function fetchTodayCalendarEvents(
  accessToken: string,
  timeZone = 'Asia/Kolkata'
): Promise<CalendarEventItem[]> {
  const now = new Date();
  // Compute start & end of day in target timezone safely
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateStr = formatter.format(now); // YYYY-MM-DD
  const startOfDay = new Date(`${dateStr}T00:00:00`);
  const endOfDay = new Date(startOfDay.getTime() + 36 * 60 * 60 * 1000); // cover full local day + buffer

  const params = new URLSearchParams({
    calendarId: 'primary',
    timeMin: new Date(startOfDay.getTime() - 6 * 60 * 60 * 1000).toISOString(),
    timeMax: endOfDay.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '20',
    timeZone,
  });

  const res = await fetch(`${CAL_BASE}/calendars/primary/events?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      attendees?: unknown[];
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };

  return (data.items || [])
    .filter((ev) => {
      const s = ev.start?.dateTime || ev.start?.date;
      if (!s) return false;
      const evDate = formatter.format(new Date(s));
      return evDate === dateStr;
    })
    .map((ev) => ({
      id: ev.id,
      summary: ev.summary || '(Untitled Event)',
      start: ev.start?.dateTime || ev.start?.date || '',
      end: ev.end?.dateTime || ev.end?.date || '',
      location: ev.location,
      description: ev.description,
      htmlLink: ev.htmlLink,
      attendeesCount: ev.attendees?.length || 0,
    }));
}

export async function createCalendarEvent(
  accessToken: string,
  payload: {
    summary: string;
    startIso: string;
    endIso: string;
    description?: string;
    timeZone?: string;
  }
): Promise<CalendarEventItem> {
  const res = await fetch(`${CAL_BASE}/calendars/primary/events`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: payload.summary,
      description: payload.description || 'Scheduled via ULTRON AI',
      start: {
        dateTime: payload.startIso,
        timeZone: payload.timeZone || 'Asia/Kolkata',
      },
      end: {
        dateTime: payload.endIso,
        timeZone: payload.timeZone || 'Asia/Kolkata',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar create error (${res.status}): ${errText}`);
  }

  const ev = (await res.json()) as {
    id: string;
    summary?: string;
    htmlLink?: string;
    start?: { dateTime?: string };
    end?: { dateTime?: string };
  };

  return {
    id: ev.id,
    summary: ev.summary || payload.summary,
    start: ev.start?.dateTime || payload.startIso,
    end: ev.end?.dateTime || payload.endIso,
    htmlLink: ev.htmlLink,
  };
}

export async function fetchYouTubeDashboard(accessToken: string): Promise<{
  channel: YouTubeChannelStats | null;
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
}> {
  const chRes = await fetch(
    `${YT_BASE}/channels?part=snippet,statistics,contentDetails&mine=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  if (!chRes.ok) {
    const errText = await chRes.text();
    throw new Error(`YouTube API error (${chRes.status}): ${errText}`);
  }

  const chData = (await chRes.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
      };
      statistics?: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
      };
      contentDetails?: {
        relatedPlaylists?: { uploads?: string };
      };
    }>;
  };

  const ch = chData.items?.[0];
  if (!ch) {
    return { channel: null, videos: [], comments: [] };
  }

  const channel: YouTubeChannelStats = {
    id: ch.id,
    title: ch.snippet?.title || 'My Channel',
    handle: ch.snippet?.customUrl,
    thumbnail: ch.snippet?.thumbnails?.medium?.url || ch.snippet?.thumbnails?.default?.url,
    subscriberCount: ch.statistics?.subscriberCount || '0',
    viewCount: ch.statistics?.viewCount || '0',
    videoCount: ch.statistics?.videoCount || '0',
  };

  const uploadsPlaylistId = ch.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsPlaylistId) {
    return { channel, videos: [], comments: [] };
  }

  const plRes = await fetch(
    `${YT_BASE}/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploadsPlaylistId)}&maxResults=5`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  if (!plRes.ok) {
    return { channel, videos: [], comments: [] };
  }

  const plData = (await plRes.json()) as {
    items?: Array<{
      contentDetails?: { videoId?: string };
    }>;
  };

  const videoIds = (plData.items || [])
    .map((item) => item.contentDetails?.videoId)
    .filter((id): id is string => Boolean(id));

  if (videoIds.length === 0) {
    return { channel, videos: [], comments: [] };
  }

  const vidRes = await fetch(
    `${YT_BASE}/videos?part=snippet,statistics&id=${encodeURIComponent(videoIds.join(','))}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  const videos: YouTubeVideoItem[] = [];
  if (vidRes.ok) {
    const vidData = (await vidRes.json()) as {
      items?: Array<{
        id: string;
        snippet?: {
          title?: string;
          publishedAt?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
        statistics?: {
          viewCount?: string;
          likeCount?: string;
          commentCount?: string;
        };
      }>;
    };

    for (const v of vidData.items || []) {
      videos.push({
        id: v.id,
        title: v.snippet?.title || 'Untitled Video',
        publishedAt: v.snippet?.publishedAt || '',
        thumbnail: v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url,
        viewCount: v.statistics?.viewCount || '0',
        likeCount: v.statistics?.likeCount || '0',
        commentCount: v.statistics?.commentCount || '0',
      });
    }
  }

  // Fetch top comments across latest 2 videos
  const comments: YouTubeCommentItem[] = [];
  for (const video of videos.slice(0, 2)) {
    const cRes = await fetch(
      `${YT_BASE}/commentThreads?part=snippet&videoId=${encodeURIComponent(video.id)}&order=relevance&maxResults=5`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    );
    if (!cRes.ok) continue;

    const cData = (await cRes.json()) as {
      items?: Array<{
        id: string;
        snippet?: {
          topLevelComment?: {
            snippet?: {
              authorDisplayName?: string;
              textOriginal?: string;
              textDisplay?: string;
              likeCount?: number;
              publishedAt?: string;
            };
          };
        };
      }>;
    };

    for (const thread of cData.items || []) {
      const top = thread.snippet?.topLevelComment?.snippet;
      if (!top) continue;
      comments.push({
        id: thread.id,
        videoId: video.id,
        videoTitle: video.title,
        authorDisplayName: top.authorDisplayName || 'Viewer',
        textDisplay: top.textOriginal || top.textDisplay || '',
        likeCount: top.likeCount || 0,
        publishedAt: top.publishedAt || '',
      });
    }
  }

  return { channel, videos, comments };
}
