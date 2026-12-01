import { useMemo } from 'react';
import { resolveCv, type ResolvedCv } from 'core/resolve';
import { useCv, useLibrary } from 'db/hooks';
import { getDeveloperActivityYears } from 'helpers/dates';

/** Loads a CV and the library, and resolves them for rendering (undefined while loading). */
export default function useResolvedCv(id: string): ResolvedCv | undefined {
  const cv = useCv(id);
  const library = useLibrary();
  return useMemo(
    () => (cv && library ? resolveCv(cv, library, { years: getDeveloperActivityYears() }) : undefined),
    [cv, library],
  );
}
