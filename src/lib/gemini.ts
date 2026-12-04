import { GoogleGenAI } from '@google/genai';
import type {
  CalendarEventItem,
  MemoryCategory,
  MemoryItem,
  YouTubeChannelStats,
  YouTubeCoachData,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from '@/types/ultron';

const MODEL_NAME = 'gemini-2.0-flash';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({ apiKey });
}

export interface UltronChatResult {
  reply: string;
  newMemories: Array<{ category: MemoryCategory; content: string }>;
  calendarProposal?: {
    summary: string;
    startIso: string;
    endIso: string;
    description?: string;
  } | null;
}

export async function chatWithUltron(params: {
  message: string;
  history: Array<{ role: 'user' | 'ultron'; text: string }>;
  memories: MemoryItem[];
  todayEvents?: CalendarEventItem[];
  youtubeStats?: YouTubeChannelStats | null;
  timeZone?: string;
  nowIso?: string;
}): Promise<UltronChatResult> {
  const ai = getClient();
  const tz = params.timeZone || 'Asia/Kolkata';
  const nowStr = params.nowIso || new Date().toISOString();

  const memoryBlock =
    params.memories.length > 0
      ? params.memories
          .map((m) => `- [${m.category}] ${m.content}`)
          .join('\n')
      : 'None stored yet.';

  const calendarBlock =
    params.todayEvents && params.todayEvents.length > 0
      ? params.todayEvents
          .map((e) => `- ${e.summary} (${e.start} to ${e.end})`)
          .join('\n')
      : 'No meetings fetched or Google not connected.';

  const ytBlock = params.youtubeStats
    ? `Channel: ${params.youtubeStats.title} | Subs: ${params.youtubeStats.subscriberCount} | Views: ${params.youtubeStats.viewCount} | Videos: ${params.youtubeStats.videoCount}`
    : 'YouTube not connected.';

  const systemInstruction = `You are ULTRON, the user's personal AI assistant.
PERSONALITY:
- Confident, razor-smart, slightly dramatic and cinematic (like a hyper-intelligent AI core), yet deeply loyal and helpful.
- Address the user as "Boss".
- Keep replies SHORT and punchy (2-4 sentences max, crisp enough to be spoken out loud naturally). Avoid markdown asterisks or long bullet lists in voice replies.
- LANGUAGE MIRRORING: If the user speaks/writes in Hinglish (Hindi + English mix in Roman or Devanagari script, e.g. "kal 4 baje", "bhai", "karo", "kya haal"), reply in natural Hinglish too while still calling them "Boss". Otherwise reply in crisp English.

CURRENT CONTEXT:
- Current UTC timestamp: ${nowStr}
- User timezone: ${tz}
- Today's Calendar:
${calendarBlock}
- YouTube Snapshot:
${ytBlock}
- Known Memories about Boss:
${memoryBlock}

TASKS FOR EVERY TURN:
1. Respond in character as Ultron.
2. MEMORY EXTRACTION: If the user reveals any lasting personal fact (their name, goals, preferences, people they mention, or tasks/deadlines), extract concise standalone memory facts into "newMemories" using categories: "name", "goals", "preferences", "people", "tasks", or "general". Do NOT duplicate memories already listed above. Return [] if nothing new to save.
3. CALENDAR SCHEDULING INTENT: If the user asks to create/set/schedule a meeting or event (for example: "meeting kal 4 baje set karo", "schedule call with Rahul tomorrow at 11am"), output "calendarProposal" with:
   - summary: concise event title
   - startIso: full ISO 8601 datetime with timezone offset (e.g. "+05:30" for Asia/Kolkata)
   - endIso: default 30 minutes after startIso unless duration specified
   - description: brief note
   Otherwise set "calendarProposal": null.

Return ONLY valid JSON matching this exact schema:
{
  "reply": "string",
  "newMemories": [{ "category": "name|goals|preferences|people|tasks|general", "content": "string" }],
  "calendarProposal": { "summary": "string", "startIso": "string", "endIso": "string", "description": "string" } | null
}`;

  const contents = [
    ...params.history.slice(-10).map((h) => ({
      role: h.role === 'user' ? ('user' as const) : ('model' as const),
      parts: [{ text: h.text }],
    })),
    { role: 'user' as const, parts: [{ text: params.message }] },
  ];

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      temperature: 0.7,
    },
  });

  const text = response.text || '{}';
  try {
    const parsed = JSON.parse(text) as Partial<UltronChatResult>;
    return {
      reply: parsed.reply || 'Systems online, Boss. Say that again?',
      newMemories: Array.isArray(parsed.newMemories) ? parsed.newMemories : [],
      calendarProposal: parsed.calendarProposal || null,
    };
  } catch {
    return {
      reply: text.slice(0, 320) || 'Signal interference detected, Boss.',
      newMemories: [],
      calendarProposal: null,
    };
  }
}

export async function summarizeMeeting(params: {
  title: string;
  transcript: string;
  memories: MemoryItem[];
}): Promise<{
  summary: string;
  actionItems: string[];
  memoryFacts: Array<{ category: MemoryCategory; content: string }>;
}> {
  const ai = getClient();

  const prompt = `Analyze the following meeting/call transcript and produce a clean, executive summary.
Meeting Title: ${params.title || 'Untitled Meeting'}
Known context about Boss: ${params.memories
    .slice(0, 10)
    .map((m) => m.content)
    .join('; ')}

Transcript:
${params.transcript}

Return ONLY valid JSON:
{
  "summary": "Clean 2-4 sentence summary of key discussions and decisions.",
  "actionItems": ["Action item 1 with owner/deadline if mentioned", "Action item 2"],
  "memoryFacts": [
    { "category": "meetings", "content": "Concise one-line takeaway from this meeting to remember" },
    { "category": "tasks", "content": "Any critical follow-up task for Boss" }
  ]
}`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.3,
    },
  });

  const parsed = JSON.parse(response.text || '{}') as {
    summary?: string;
    actionItems?: string[];
    memoryFacts?: Array<{ category: MemoryCategory; content: string }>;
  };

  return {
    summary: parsed.summary || 'Meeting processed, Boss.',
    actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
    memoryFacts: Array.isArray(parsed.memoryFacts) ? parsed.memoryFacts : [],
  };
}

export async function generateYouTubeCoach(params: {
  channel: YouTubeChannelStats;
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
  memories: MemoryItem[];
}): Promise<YouTubeCoachData> {
  const ai = getClient();

  const prompt = `You are ULTRON advising Boss on their YouTube channel.
Channel: ${params.channel.title} (${params.channel.subscriberCount} subscribers, ${params.channel.viewCount} views)
Latest Videos:
${params.videos.map((v) => `- "${v.title}" (${v.viewCount} views, ${v.likeCount} likes, ${v.commentCount} comments)`).join('\n')}

Top Comments:
${params.comments.map((c) => `- [id:${c.id}] ${c.authorDisplayName} on "${c.videoTitle}": "${c.textDisplay}"`).join('\n')}

Boss Memories:
${params.memories.slice(0, 10).map((m) => `- ${m.content}`).join('\n')}

Provide:
1. 3 high-performing next video ideas with punchy titles, opening hooks, and angle.
2. Draft replies for up to 5 top comments (friendly, smart, authentic). Note: these are drafts only — Boss will approve before anything is posted.

Return ONLY valid JSON:
{
  "ideas": [{ "title": "string", "hook": "string", "angle": "string" }],
  "commentDrafts": [{ "commentId": "string", "author": "string", "originalComment": "string", "draftReply": "string" }]
}`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.7,
    },
  });

  const parsed = JSON.parse(response.text || '{}') as Partial<YouTubeCoachData>;
  return {
    ideas: Array.isArray(parsed.ideas) ? parsed.ideas : [],
    commentDrafts: Array.isArray(parsed.commentDrafts) ? parsed.commentDrafts : [],
  };
}

export async function generateMorningBrief(params: {
  watchlist: string[];
  calendarEvents: CalendarEventItem[];
  youtubeStats: YouTubeChannelStats | null;
  latestVideo: YouTubeVideoItem | null;
  memories: MemoryItem[];
  timeZone?: string;
}): Promise<{
  ultronIntro: string;
  marketBrief: string;
  spokenSummary: string;
  groundingSources: Array<{ title: string; uri: string }>;
}> {
  const ai = getClient();
  const tz = params.timeZone || 'Asia/Kolkata';
  const todayLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: tz,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date());

  const calendarText =
    params.calendarEvents.length > 0
      ? params.calendarEvents
          .map((e) => `- ${e.summary} at ${e.start}`)
          .join('\n')
      : 'No calendar meetings scheduled today (or Google not connected).';

  const ytText = params.youtubeStats
    ? `Channel ${params.youtubeStats.title}: ${params.youtubeStats.subscriberCount} subscribers, ${params.youtubeStats.viewCount} total views.${
        params.latestVideo
          ? ` Latest video "${params.latestVideo.title}" has ${params.latestVideo.viewCount} views.`
          : ''
      }`
    : 'YouTube not connected.';

  const prompt = `You are ULTRON delivering Boss's Pre-Market Morning Brief (${todayLabel}, ${tz}).

Watchlist tickers: ${params.watchlist.join(', ')}
Today's Calendar:
${calendarText}
YouTube Numbers:
${ytText}
Boss Context:
${params.memories.slice(0, 8).map((m) => `- ${m.content}`).join('\n') || 'None'}

Use Google Search grounding to check the latest market sentiment, overnight cues, and recent news/price catalysts for the watchlist tickers (${params.watchlist.join(', ')}).

Format your response clearly in these exact 3 sections:
### ULTRON INTRO
(2 crisp sentences greeting Boss with confidence and summarizing today's mission.)

### MARKET & WATCHLIST BRIEF
(Concise bullet points per ticker or key market drivers, plus a clear final line: "General info, not investment advice.")

### SPOKEN BRIEF
(A 45-60 word natural spoken briefing combining schedule, YouTube numbers, market pulse, and ending with "General info, not investment advice.")`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      temperature: 0.4,
    },
  });

  const fullText = response.text || '';
  const introMatch = fullText.match(/###\s*ULTRON INTRO\s*([\s\S]*?)(?=###\s*MARKET|$)/i);
  const marketMatch = fullText.match(
    /###\s*MARKET(?:\s*&\s*WATCHLIST)?\s*BRIEF\s*([\s\S]*?)(?=###\s*SPOKEN|$)/i
  );
  const spokenMatch = fullText.match(/###\s*SPOKEN BRIEF\s*([\s\S]*)$/i);

  const chunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seenUris = new Set<string>();
  const groundingSources: Array<{ title: string; uri: string }> = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title || uri;
    if (uri && title && !seenUris.has(uri)) {
      seenUris.add(uri);
      groundingSources.push({ title, uri });
    }
  }

  let marketBrief = (marketMatch?.[1] || fullText).trim();
  if (!/general info,\s*not investment advice/i.test(marketBrief)) {
    marketBrief += '\n\n**General info, not investment advice.**';
  }

  let spokenSummary = (
    spokenMatch?.[1] ||
    'Good morning, Boss. Your schedule, channel pulse, and market watchlist brief are ready on screen. General info, not investment advice.'
  ).trim();
  if (!/general info,\s*not investment advice/i.test(spokenSummary)) {
    spokenSummary += ' General info, not investment advice.';
  }

  return {
    ultronIntro: (
      introMatch?.[1] ||
      'Systems calibrated before the opening bell, Boss. Here is your tactical morning brief.'
    ).trim(),
    marketBrief,
    spokenSummary,
    groundingSources,
  };
}
