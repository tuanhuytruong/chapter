import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { RouteReadiness } from '../routeReadiness';
export type RoutePresentation = 'pending' | 'ready' | 'error';
type RouteReadinessContextValue = {
  generation: number;
  presentation: RoutePresentation;
  settle: (presentation?: Exclude<RoutePresentation, 'pending'>) => void;
};
const RouteReadinessContext = createContext<RouteReadinessContextValue | null>(null);
export function PreviewRouteReadinessProvider({ pathname, children }: { pathname: string; children: ReactNode }) {
  const authority = useRef(new RouteReadiness(pathname));
  const generation = authority.current.visit(pathname);
  const [state, setState] = useState({ generation, presentation: 'pending' as RoutePresentation });
  const presentation = state.generation === generation ? state.presentation : 'pending';
  const value = useMemo<RouteReadinessContextValue>(() => ({
    generation, presentation,
    settle: (next = 'ready') => {
      if (!authority.current.current(generation)) return;
      setState(current => !authority.current.current(generation) ? current : current.generation === generation && current.presentation !== 'pending' ? current : { generation, presentation: next });
    },
  }), [generation, presentation]);
  return <RouteReadinessContext.Provider value={value}>{children}</RouteReadinessContext.Provider>;
}
export function usePreviewRouteReadiness() { return useContext(RouteReadinessContext); }
/** Core success, empty and error are terminal; optional data never gates reveal. */
export function usePreviewRouteSettled(loading: boolean) {
  const readiness = usePreviewRouteReadiness();
  useEffect(() => { if (!loading) readiness?.settle(); }, [loading, readiness]);
}
