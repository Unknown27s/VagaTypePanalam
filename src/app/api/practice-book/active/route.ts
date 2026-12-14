import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { decompressContent } from '@/lib/compression';
import { extractPracticeBookWords } from '@/lib/practiceBook';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const select = {
      id: true, title: true, description: true, updatedAt: true,
    } as const;
    const activeBook = await prisma.practiceBook.findFirst({ where: { isActive: true }, select })
      ?? await prisma.practiceBook.findFirst({ orderBy: { createdAt: 'desc' }, select });

    if (!activeBook) {
      return NextResponse.json({ error: 'No practice book found' }, { status: 404 });
    }

    const etag = `"${activeBook.id}-${activeBook.updatedAt.getTime()}-practice-v1"`;
    const headers = { ETag: etag, 'Cache-Control': 'public, max-age=60, s-maxage=60' };
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers });
    }

    const record = await prisma.practiceBook.findFirst({
      where: { id: activeBook.id, updatedAt: activeBook.updatedAt },
      select: { content: true, compressedContent: true },
    });
    if (!record) {
      return NextResponse.json({ error: 'Book changed. Please try again.' }, { status: 409 });
    }

    const content = record.content || (record.compressedContent
      ? await decompressContent(record.compressedContent)
      : '');
    const words = extractPracticeBookWords(content);
    if (!words.length) {
      return NextResponse.json({ error: 'This book has no practice text' }, { status: 404 });
    }

    return NextResponse.json({ success: true, book: { ...activeBook, words } }, { headers });
  } catch (error) {
    console.error('Failed to load the active practice book:', error);
    return NextResponse.json({ error: 'Could not load the weekly book' }, { status: 500 });
  }
}
