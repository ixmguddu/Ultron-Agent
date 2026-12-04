export type MemoryCategory =
  | 'name'
  | 'goals'
  | 'preferences'
  | 'people'
  | 'tasks'
  | 'meetings'
  | 'general';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  source: 'auto' | 'manual' | 'meeting';
  createdAt: string;
  updatedAt: string;
}

export interface ChatActionCalendarProposal {
  type: 'calendar_create';
  summary: string;
  startIso: string;
  endIso: string;
  description?: string;
  status: 'pending' | 'created' | 'needs_upgrade' | 'cancelled';
  htmlLink?: string;
}

export interface ChatActionYouTubeDraft {
  type: 'youtube_draft';
  videoTitle?: string;
  commentAuthor?: string;
  originalComment?: string;
  draftReply?: string;
  videoIdeas?: string[];
  status: 'draft' | 'approved';
}

export type ChatAction = ChatActionCalendarProposal | ChatActionYouTubeDraft;

export interface ChatMessage {
  id: string;
  role: 'user' | 'ultron';
  text: string;
  timestamp: string;
  savedMemories?: Array<{ category: MemoryCategory; content: string }>;
  action?: ChatAction;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  htmlLink?: string;
  attendeesCount?: number;
}

export interface YouTubeChannelStats {
  id: string;
  title: string;
  handle?: string;
  thumbnail?: string;
  subscriberCount: string;
  viewCount: string;
  videoCount: string;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail?: string;
  viewCount: string;
  likeCount: string;
  commentCount: string;
}

export interface YouTubeCommentItem {
  id: string;
  videoId: string;
  videoTitle?: string;
  authorDisplayName: string;
  textDisplay: string;
  likeCount: number;
  publishedAt: string;
}

export interface YouTubeCoachData {
  ideas: Array<{ title: string; hook: string; angle: string }>;
  commentDrafts: Array<{
    commentId: string;
    author: string;
    originalComment: string;
    draftReply: string;
  }>;
}

export interface MeetingRecord {
  id: string;
  title: string;
  transcript: string;
  summary: string;
  actionItems: string[];
  createdAt: string;
  durationSeconds: number;
}

export interface MorningBriefData {
  generatedAt: string;
  disclaimer: string;
  ultronIntro: string;
  spokenSummary: string;
  calendarEvents: CalendarEventItem[];
  youtubeStats: YouTubeChannelStats | null;
  latestVideo: YouTubeVideoItem | null;
  marketBrief: string;
  groundingSources: Array<{ title: string; uri: string }>;
  watchlist: string[];
}

export interface GoogleAuthStatus {
  connected: boolean;
  email?: string;
  name?: string;
  picture?: string;
  scopes: string[];
  hasReadOnly: boolean;
  hasCalendarWrite: boolean;
  envConfigured: {
    gemini: boolean;
    elevenlabs: boolean;
    googleOAuth: boolean;
  };
}
