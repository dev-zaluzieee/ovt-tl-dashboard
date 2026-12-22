/**
 * Types of the player backend "quality" module (hodnocení hovorů).
 * Mirrors the API contract 1:1 — shared by the proxy route and the client UI,
 * so keep this file free of server-only imports.
 */

export type Dir = 'in' | 'out';
/** NA only for criteria listed in FormsDto.offerCriteria. */
export type CritStatus = 'PASSED' | 'PARTIALLY_PASSED' | 'FAILED' | 'NA';
export type OfferStatus = 'made' | 'missing' | 'not_suitable';
/** The last one is the combined call (FormsDto.combRole). */
export type Role = '' | 'Navolávač' | 'Trasovač' | 'Navolávač + trasování';

export interface Criterion {
  id: string;
  n: string;
  max: number;
  d: string;
}
export interface Category {
  n: string;
  w: number;
  goal: string;
  crit: Criterion[];
}
export interface Form {
  name: string;
  cats: Category[];
}

export interface FormsDto {
  forms: { in: Form; out: Form };
  offerCriteria: string[];
  low: number;
  brands: string[];
  combRole: string;
  roles: { in: [string, string][]; out: [string, string][] };
  noviceDays: number;
  defaultTeams: string[];
  teamNotes: Record<string, string>;
  noneTeam: string;
}

export interface CritResult {
  status: CritStatus;
  quote: string;
  comment: string;
}
export interface Offer {
  status: OfferStatus;
  made: boolean;
  what: string;
  quote: string;
  comment: string;
}

export type EvaluationStatus = 'processing' | 'done' | 'error' | 'skipped';

export interface EvaluationDto {
  id: string;
  callId: string | null;
  externalCallId: string | null;
  status: EvaluationStatus;
  stage: string | null;
  errorMessage: string | null;
  dir: Dir;
  type: Dir;
  brand: string;
  role: Role;
  operator: string;
  team: string;
  customer: string;
  phone: string;
  date: string;
  novice: boolean;
  results: Record<string, CritResult>;
  offer: Offer | null;
  summary: string;
  strengths: string;
  improvements: string;
  score: number;
  transcript?: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  reevaluatedAt: string | null;
}

export interface OperatorDto {
  id: string;
  name: string;
  team: string;
  homeOffice: boolean;
  novice: boolean;
  noviceSince: string;
  isNoviceNow: boolean;
  noviceUntil: string | null;
}

export interface LostCrit {
  id: string;
  n: string;
  t: Dir;
  max: number;
  c: number;
  p: number;
  lost: number;
  fail: number;
  part: number;
}
export interface MonthSum {
  k: string;
  c: number;
  avg: number;
  op: number | null;
}
export interface OperatorStatsDto {
  name: string;
  count: number;
  avg: number;
  offerTotal: number;
  offerOk: number;
  offerMissing: number;
  lost: LostCrit[];
  month: {
    cur: MonthSum;
    prev: MonthSum;
    diff: number;
    up: { n: string; d: number }[];
    down: { n: string; d: number }[];
  } | null;
}

export interface CoachingDto {
  operator: string;
  createdAt: string;
  basedOn: number;
  avg: number;
  summary: string;
  progress: string;
  monthDiff: number | null;
  strengths: string[];
  weaknesses: string[];
  focus: { area: string; why: string; how: string; points: string }[];
}

export interface FocusDto {
  month: string;
  title: string;
  questions: { id: string; text: string }[];
  updatedAt: string;
}
export interface FocusAnswer {
  a: 'ano' | 'ne' | 'nelze';
  quote: string;
}
export interface FocusStateDto {
  focus: FocusDto | null;
  answers: Record<string, Record<string, FocusAnswer>>;
  running: boolean;
  progress: { done: number; total: number } | null;
}

// Request bodies --------------------------------------------------------------

export interface EvaluateCallBody {
  dir?: Dir;
  brand?: string;
  role?: string;
  operator?: string;
  customer?: string;
  force?: boolean;
}

export interface CreateEvaluationBody {
  transcript: string;
  dir?: Dir;
  brand?: string;
  role?: string;
  operator?: string;
  customer?: string;
  phone?: string;
  date?: string;
  externalCallId?: string;
}

export interface PatchEvaluationBody {
  results?: Record<string, CritResult>;
  offer?: Offer | null;
  summary?: string;
  strengths?: string;
  improvements?: string;
  operator?: string;
  brand?: string;
  customer?: string;
  phone?: string;
  date?: string;
}

export interface ReevaluateBody {
  dir?: Dir;
  brand?: string;
  role?: string;
}

export interface CreateOperatorBody {
  name: string;
  team: string;
  homeOffice?: boolean;
  novice?: boolean;
}

export interface PatchOperatorBody {
  name?: string;
  team?: string;
  homeOffice?: boolean;
  novice?: boolean;
  noviceSince?: string;
}
