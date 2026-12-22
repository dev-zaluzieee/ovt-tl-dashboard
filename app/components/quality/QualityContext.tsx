'use client';

import { createContext, useContext, useMemo, useState } from 'react';
import type { EvaluationDto, FormsDto, OperatorDto } from '@/lib/qualityTypes';
import { qualityApi } from './qualityApi';
import { EMPTY_FILTERS, rosterByName, teamsList, type QualityFilters } from './qualityLogic';
import { useLoad, type Loaded } from './useLoad';

/**
 * Data shared by every tab of /hodnoceni-hovoru: forms config, operator roster
 * and the evaluation list (without transcripts). Lives in the section layout,
 * so switching tabs doesn't refetch.
 */
interface QualityCtx {
  forms: Loaded<FormsDto>;
  operators: Loaded<OperatorDto[]>;
  evaluations: Loaded<EvaluationDto[]>;
  roster: Map<string, OperatorDto>;
  teams: string[];
  /** Filters shared by Uložená hodnocení and Statistiky. */
  filters: QualityFilters;
  setFilters: (f: QualityFilters) => void;
}

const Ctx = createContext<QualityCtx | null>(null);

const loadForms = () => qualityApi.forms();
const loadOperators = () => qualityApi.operators();
const loadEvaluations = () => qualityApi.listEvaluations();

export function QualityProvider({ children }: { children: React.ReactNode }) {
  const forms = useLoad(loadForms);
  const operators = useLoad(loadOperators);
  const evaluations = useLoad(loadEvaluations);
  const [filters, setFilters] = useState<QualityFilters>(EMPTY_FILTERS);

  const value = useMemo<QualityCtx>(() => {
    const ops = operators.data ?? [];
    return {
      forms,
      operators,
      evaluations,
      roster: rosterByName(ops),
      teams: teamsList(forms.data, ops),
      filters,
      setFilters,
    };
  }, [forms, operators, evaluations, filters]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useQuality(): QualityCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useQuality must be used inside <QualityProvider>');
  return v;
}
