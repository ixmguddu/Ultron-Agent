import { NextRequest, NextResponse } from 'next/server';
import { summarizeMeeting } from '@/lib/gemini';
import type { MemoryItem } from '@/types/ultron';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      title?: string;
      transcript?: string;
      memories?: MemoryItem[];
    };

    const transcript = body.transcript?.trim();
    if (!transcript) {
      return NextResponse.json(
        { error: 'Transcript cannot be empty.' },
        { status: 400 }
      );
    }

    const result = await summarizeMeeting({
      title: body.title || 'Live Meeting',
      transcript,
      memories: body.memories || [],
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Meeting summary failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
