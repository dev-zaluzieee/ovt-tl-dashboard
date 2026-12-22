/**
 * Browser-side typed client for the quality module. Everything goes through
 * the /api/calls/quality/[...path] proxy (service-account JWT lives server-side).
 * Non-2xx responses carry `{ message }`; we throw it as a QualityApiError.
 */

import type {
  CoachingDto,
  CreateEvaluationBody,
  CreateOperatorBody,
  EvaluateCallBody,
  EvaluationDto,
  FocusStateDto,
  FormsDto,
  OperatorDto,
  OperatorStatsDto,
  PatchEvaluationBody,
  PatchOperatorBody,
  ReevaluateBody,
} from '@/lib/qualityTypes';

export class QualityApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
  }
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/calls/quality${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new QualityApiError('Nepodařilo se spojit se serverem.', 0);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'message' in data
        ? (data as { message: unknown }).message
        : null;
    const text = Array.isArray(msg) ? msg.join(', ') : typeof msg === 'string' ? msg : '';
    throw new QualityApiError(text || `Chyba serveru (${res.status}).`, res.status);
  }
  return data as T;
}

const enc = encodeURIComponent;

function qs(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  return q.size > 0 ? `?${q}` : '';
}

export const qualityApi = {
  forms: () => request<FormsDto>('GET', '/forms'),

  callEvaluation: (callId: string) =>
    request<EvaluationDto | null>('GET', `/calls/${enc(callId)}`),
  evaluateCall: (callId: string, body: EvaluateCallBody = {}) =>
    request<EvaluationDto>('POST', `/calls/${enc(callId)}/evaluate`, body),

  createEvaluation: (body: CreateEvaluationBody) =>
    request<EvaluationDto>('POST', '/evaluations', body),
  listEvaluations: (q: { from?: string; to?: string; operator?: string; team?: string } = {}) =>
    request<EvaluationDto[]>('GET', `/evaluations${qs(q)}`),
  getEvaluation: (id: string) => request<EvaluationDto>('GET', `/evaluations/${enc(id)}`),
  patchEvaluation: (id: string, body: PatchEvaluationBody) =>
    request<EvaluationDto>('PATCH', `/evaluations/${enc(id)}`, body),
  reevaluate: (id: string, body: ReevaluateBody = {}) =>
    request<EvaluationDto>('POST', `/evaluations/${enc(id)}/reevaluate`, body),
  deleteEvaluation: (id: string) =>
    request<{ ok: true }>('DELETE', `/evaluations/${enc(id)}`),

  operators: () => request<OperatorDto[]>('GET', '/operators'),
  createOperator: (body: CreateOperatorBody) =>
    request<OperatorDto>('POST', '/operators', body),
  patchOperator: (id: string, body: PatchOperatorBody) =>
    request<OperatorDto>('PATCH', `/operators/${enc(id)}`, body),
  deleteOperator: (id: string) => request<{ ok: true }>('DELETE', `/operators/${enc(id)}`),
  unassignedOperators: () => request<string[]>('GET', '/operators/unassigned'),

  operatorStats: () => request<OperatorStatsDto[]>('GET', '/stats/operators'),
  coaching: () => request<CoachingDto[]>('GET', '/coaching'),
  createCoaching: (operator: string) => request<CoachingDto>('POST', '/coaching', { operator }),

  focus: (month: string) => request<FocusStateDto>('GET', `/focus/${enc(month)}`),
  saveFocus: (month: string, title: string, questions: string[]) =>
    request<FocusStateDto>('PUT', `/focus/${enc(month)}`, { title, questions }),
  runFocus: (month: string) => request<FocusStateDto>('POST', `/focus/${enc(month)}/run`),
};

export function errorMessage(e: unknown, fallback = 'Neočekávaná chyba.'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

export const POLL_MS = 3000;
