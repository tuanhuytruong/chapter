import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import type { RoutePresentation } from '../components/PreviewRouteReadiness';
const positions = new Map<string, number>();
let currentOwner: string | null = null;
export function clearCalmScroll() { positions.clear(); currentOwner = null; }
function save(key: string, y: number) { positions.delete(key); positions.set(key, y); while (positions.size > 50) positions.delete(positions.keys().next().value!); }
export default function useCalmScroll(active: boolean, owner: string | null, ready: RoutePresentation) {
  const location = useLocation(), type = useNavigationType();
  const previous = useRef(location.pathname);
  const entered = useRef<string | null>(null);
  const readyRef = useRef(ready); readyRef.current = ready;
  const keyRef = useRef(location.key); keyRef.current = location.key;
  useLayoutEffect(() => {
    if (!active) return;
    if (currentOwner !== owner) { positions.clear(); currentOwner = owner; }
    const prior = history.scrollRestoration; history.scrollRestoration = 'manual';
    return () => { history.scrollRestoration = prior; };
  }, [active, owner]);
  // Save before route DOM replacement, not after readiness updates.
  useLayoutEffect(() => {
    if (!active || !owner) return;
    const key = `${owner}:${location.key}`;
    const remember = () => { if (keyRef.current === location.key && readyRef.current !== 'pending' && entered.current === location.key) save(key, window.scrollY); };
    window.addEventListener('scroll', remember, { passive: true });
    return () => { window.removeEventListener('scroll', remember); };
  }, [active, owner, location.key]);
  useLayoutEffect(() => {
    if (!active || !owner || ready === 'pending' || entered.current === location.key) return;
    const changed = previous.current !== location.pathname; previous.current = location.pathname;
    entered.current = location.key;
    const params = new URLSearchParams(location.search);
    // BookDetail owns explicit session/round anchors, which always outrank POP.
    if (['returnLog', 'log', 'returnRound', 'round'].some(k => params.has(k))) return;
    if (location.hash) {
      // Native hash scrolling may run against a lazy-route skeleton. Retry only
      // after core readiness, and never override a user's subsequent input.
      let frame = 0, cancelled = false;
      const began = performance.now();
      const stop = () => { cancelled = true; cancelAnimationFrame(frame); };
      const restoreHash = () => {
        if (cancelled) return;
        let id: string;
        try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
        const target = document.getElementById(id);
        if (target) { target.scrollIntoView({ behavior: 'instant', block: 'start' }); target.focus({ preventScroll: true }); }
        else if (performance.now() - began < 500) frame = requestAnimationFrame(restoreHash);
      };
      window.addEventListener('wheel', stop, { passive: true }); window.addEventListener('touchstart', stop, { passive: true }); window.addEventListener('keydown', stop);
      frame = requestAnimationFrame(restoreHash);
      return () => { stop(); window.removeEventListener('wheel', stop); window.removeEventListener('touchstart', stop); window.removeEventListener('keydown', stop); };
    }
    const state = location.state as { calmReturnKey?: string; calmReturnPath?: string } | null;
    // Outbound BookCard metadata is not a request to restore on Detail.
    const returnTo = state?.calmReturnPath === location.pathname ? state.calmReturnKey : undefined;
    const target = positions.get(`${owner}:${type === 'POP' ? location.key : returnTo || ''}`);
    if (target === undefined && !changed) return; // query-only updates preserve scroll
    let frame = 0, cancelled = false;
    const began = performance.now();
    const stop = () => { cancelled = true; cancelAnimationFrame(frame); };
    const restore = () => {
      if (cancelled) return;
      window.scrollTo({ top: target ?? 0, behavior: 'instant' });
      if (Math.abs(window.scrollY - (target ?? 0)) > 8 && performance.now() - began < 500) frame = requestAnimationFrame(restore);
    };
    window.addEventListener('wheel', stop, { passive: true }); window.addEventListener('touchstart', stop, { passive: true }); window.addEventListener('keydown', stop);
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(restore); });
    return () => { stop(); window.removeEventListener('wheel', stop); window.removeEventListener('touchstart', stop); window.removeEventListener('keydown', stop); };
  }, [active, owner, ready, location.key, location.pathname, location.hash, type]);
}
