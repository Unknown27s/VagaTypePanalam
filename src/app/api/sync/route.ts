import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { readJsonWithLimit } from '@/lib/validation';
import { rateLimit } from '@/lib/rateLimit';
import { asRecord, mergeSyncData, parseSyncData, type SyncData } from '@/lib/syncData';

const MAX_SYNC_BODY_BYTES = 25 * 1024 * 1024;
const noCache = { 'Cache-Control': 'private, no-store' };

async function getAccount(request: Request): Promise<string | null> {
  const id = (await auth())?.user?.id;
  const expected = request.headers.get('X-Vanga-Progress-Account');
  return id && (!expected || id === expected) ? id : null;
}

export async function POST(request: Request) {
  const userId = await getAccount(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const limit = rateLimit(`sync:${userId}`, { limit: 30, windowMs: 60_000 });
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many sync requests' }, {
      status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) },
    });
  }

  try {
    const parsed = await readJsonWithLimit(request, MAX_SYNC_BODY_BYTES);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const baseRevision = asRecord(parsed.body)?.baseRevision;
    const incoming = parseSyncData(parsed.body, true);
    if (!incoming || (baseRevision != null && typeof baseRevision !== 'string')) {
      return NextResponse.json({ error: 'Invalid sync payload' }, { status: 400 });
    }

    const current = await prisma.cloudBackup.findUnique({ where: { userId } });
    const previousRevision = current?.updatedAt.toISOString() ?? null;
    if (baseRevision !== undefined && baseRevision !== previousRevision) return conflict();

    const empty: SyncData = { sessions: [], stats: [], lessons: [], profile: null };
    const merged = mergeSyncData(parseSyncData(current) ?? empty, incoming);
    const updatedAt = new Date(Math.max(Date.now(), (current?.updatedAt.getTime() ?? 0) + 1));
    const data = {
      sessions: merged.sessions as unknown as Prisma.InputJsonValue,
      stats: merged.stats as unknown as Prisma.InputJsonValue,
      profile: { ...merged.profile, lessons: merged.lessons } as unknown as Prisma.InputJsonValue,
      updatedAt,
    };
    if (current) {
      const result = await prisma.cloudBackup.updateMany({
        where: { userId, updatedAt: current.updatedAt },
        data,
      });
      if (result.count !== 1) return conflict();
    } else {
      await prisma.cloudBackup.create({ data: { userId, ...data } });
    }
    return NextResponse.json({ success: true, updatedAt }, { headers: noCache });
  } catch (error) {
    if (asRecord(error)?.code === 'P2002') return conflict();
    console.error('Could not save the cloud backup:', error);
    return NextResponse.json({ error: 'Could not save the cloud backup' }, { status: 500 });
  }
}

function conflict() {
  return NextResponse.json({ error: 'Backup changed. Refresh and retry.' }, { status: 409 });
}

export async function GET(request: Request) {
  const userId = await getAccount(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noCache });

  try {
    const since = new URL(request.url).searchParams.get('since');
    if (since) {
      const revision = await prisma.cloudBackup.findUnique({ where: { userId }, select: { updatedAt: true } });
      if (revision?.updatedAt.toISOString() === since) return new Response(null, { status: 204, headers: noCache });
    }
    const backup = await prisma.cloudBackup.findUnique({ where: { userId } });
    if (!backup) return NextResponse.json({ error: 'No backup found' }, { status: 404, headers: noCache });
    return NextResponse.json({ ...parseSyncData(backup), updatedAt: backup.updatedAt }, { headers: noCache });
  } catch (error) {
    console.error('Could not load the cloud backup:', error);
    return NextResponse.json({ error: 'Could not load the cloud backup' }, { status: 500, headers: noCache });
  }
}
