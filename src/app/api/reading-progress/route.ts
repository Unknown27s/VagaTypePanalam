import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { readJsonWithLimit } from '@/lib/validation';
import { asRecord } from '@/lib/syncData';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

async function getAccount(request: Request): Promise<string | null> {
  const id = (await auth())?.user?.id;
  const expected = request.headers.get('X-Vanga-Progress-Account');
  return id && (!expected || expected === id) ? id : null;
}

export async function GET(request: Request) {
  const userId = await getAccount(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers });

  const bookId = new URL(request.url).searchParams.get('bookId');
  if (!bookId) return NextResponse.json({ error: 'Book ID required' }, { status: 400, headers });
  try {
    const progress = await prisma.readingProgress.findUnique({
      where: { userId_bookId: { userId, bookId } },
      select: { position: true, updatedAt: true },
    });
    return NextResponse.json({ userId, bookId, ...progress, position: progress?.position ?? 0 }, { headers });
  } catch (error) {
    console.error('Could not load book progress:', error);
    return NextResponse.json({ error: 'Could not load book progress' }, { status: 500, headers });
  }
}

export async function POST(request: Request) {
  const userId = await getAccount(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers });

  const result = await readJsonWithLimit(request, 4096);
  const { bookId, position, updatedAt } = (result.ok ? asRecord(result.body) : null) ?? {};
  if (typeof bookId !== 'string' || !bookId || bookId.length > 100 || typeof position !== 'number'
    || !Number.isSafeInteger(position) || position < 0 || position > 2_147_483_647
    || (updatedAt != null && (typeof updatedAt !== 'number' || !Number.isSafeInteger(updatedAt) || updatedAt < 0))) {
    return NextResponse.json({ error: 'Invalid book progress' }, { status: 400, headers });
  }

  try {
    const timestamp = new Date(Math.min(typeof updatedAt === 'number' ? updatedAt : Date.now(), Date.now()));
    const where = { userId, bookId, updatedAt: { lt: timestamp } };
    const data = { position, updatedAt: timestamp };
    const changed = await prisma.readingProgress.updateMany({ where, data });
    if (!changed.count) {
      try {
        await prisma.readingProgress.create({ data: { userId, bookId, ...data } });
      } catch (error) {
        if (asRecord(error)?.code !== 'P2002') throw error;
        await prisma.readingProgress.updateMany({ where, data });
      }
    }
    return NextResponse.json({ success: true }, { headers });
  } catch (error) {
    console.error('Could not save book progress:', error);
    return NextResponse.json({ error: 'Could not save book progress' }, { status: 500, headers });
  }
}
