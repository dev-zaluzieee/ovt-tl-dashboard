import { NextResponse, type NextRequest } from 'next/server';
import { fail, recordingsFailure, requireCallsAccess } from '@/lib/calls-guard';
import { authedFetch } from '@/lib/playerBackend';

/**
 * /api/calls/quality/<path> → player backend /api/quality/<path> (Hodnocení hovorů).
 * Stejná ochrana jako ostatní cesty k nahrávkám: přihlášený TL s aktivním uživatelem
 * v ERP (requireCallsAccess), zápisy navíc kontrola CSRF. Hodnocení je pro všechny
 * přihlášené TL (rozhodnutí provozu), proto se tu nevyžaduje grant na jednotlivý hovor.
 * Tělo a status backendu se vrací beze změny; chyby mají { message }.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// POST /quality/coaching běží s AI synchronně (20–60 s).
export const maxDuration = 120;

const SEGMENT_RE = /^[A-Za-z0-9_-]{1,64}$/;
type Ctx = { params: Promise<{ path: string[] }> };

async function proxy(request: NextRequest, context: Ctx): Promise<NextResponse> {
  const method = request.method.toUpperCase();
  const access = await requireCallsAccess(request, { write: method !== 'GET' });
  if (!access.ok) return access.response;

  const { path } = await context.params;
  const segments = path ?? [];
  if (segments.length === 0 || segments.some((s) => !SEGMENT_RE.test(s))) {
    return fail(400, 'Neplatná cesta.', 'INVALID_PATH');
  }
  const target = `/api/quality/${segments.join('/')}${request.nextUrl.search}`;

  let body: string | undefined;
  if (method !== 'GET') {
    const text = await request.text();
    if (text.length > 1_000_000) return fail(413, 'Požadavek je příliš velký.', 'TOO_LARGE');
    body = text.length > 0 ? text : undefined;
  }

  let upstream: Response;
  try {
    upstream = await authedFetch(target, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body,
      cache: 'no-store',
    });
  } catch (e) {
    return recordingsFailure(e);
  }

  const text = await upstream.text();
  const headers = { 'Cache-Control': 'no-store' };
  if (text.length === 0) {
    return upstream.ok
      ? NextResponse.json(null, { status: upstream.status === 204 ? 200 : upstream.status, headers })
      : fail(upstream.status, `Služba hodnocení vrátila chybu (${upstream.status}).`, 'QUALITY_ERROR');
  }
  try {
    return NextResponse.json(JSON.parse(text) as unknown, { status: upstream.status, headers });
  } catch {
    return fail(502, 'Služba hodnocení vrátila neplatnou odpověď.', 'QUALITY_BAD_RESPONSE');
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
