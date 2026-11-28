import { useAuth } from '../AuthContext';
import { libraryCache } from '../routeDataCache';
import useDelayedPending from '../hooks/useDelayedPending';
import PreviewSurfacePresence from "../components/PreviewSurfacePresence";
import { usePreviewActive, usePreviewMode } from "../components/PreviewNavigation";
import { usePreviewRouteSettled } from '../components/PreviewRouteReadiness';
import { isNousaPreview } from '../uiPreview';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePreviewNavigate as useNavigate } from '../components/PreviewNavigation';
import { Plus, BookOpen, Search, ChevronDown, ChevronUp, ListOrdered, Play, ArrowRight, ArrowLeft } from 'lucide-react';
import { api, computeStreak, progressPct } from '../api';
import type { BookRow, LibrarySearchKind, LibrarySearchResult } from '../types';
import BookCard from '../components/BookCard';
import AddBookModal from '../components/AddBookModal';
import Toast from '../components/Toast';
import QuoteWall from '../components/QuoteWall';
import SortMenu from '../components/SortMenu';
import { GuideCard, useOnboarding } from '../onboarding';
import { captureAnalyticsEvent } from "../analytics";
import LibrarySearchResults from '../components/LibrarySearchResults';

type Filter = 'all' | 'active' | 'queued' | 'paused' | 'finished';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'queued', label: 'Queue' },
  { id: 'finished', label: 'Finished' },
  { id: 'paused', label: 'Paused' },
  { id: 'all', label: 'All' },
];

type Sort = 'recent' | 'title' | 'progress' | 'streak';
const SORTS: { id: Sort; label: string }[] = [
  { id: 'recent', label: 'Recent' },
  { id: 'title', label: 'Title A-Z' },
  { id: 'progress', label: 'Progress ↑' },
  { id: 'streak', label: 'Streak ↓' },
];

export default function Library() {
  const surfacePreview = usePreviewActive();
  const calm = usePreviewMode() === 'calm';
  const { user } = useAuth();
  const requestGeneration = useRef(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const preview = isNousaPreview({hostname: window.location.hostname, pathname: window.location.pathname, search: `?${searchParams}`, localDevelopment: import.meta.env.DEV});

  const scope = searchParams.get('scope') === 'all' ? 'all' : 'mine';
  const cached = calm && user ? libraryCache.get<BookRow[]>(user.id, scope, 'books') : undefined;
  const [books, setBooks] = useState<BookRow[]>(cached || []);
  const displayData = useRef<{ identity: string; books: BookRow[] } | null>(cached ? { identity: `${user?.id}:${scope}`, books: cached } : null);
  const [identity, setIdentity] = useState(`${user?.id}:${scope}`);
  const sameIdentity = identity === `${user?.id}:${scope}`;
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [streakState, setStreakState] = useState<'pending' | 'ready' | 'error'>('pending');
  const [streaks, setStreaks] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(!cached);
  const delayedPending = useDelayedPending(loading || !sameIdentity);
  const filter = (FILTERS.some((item) => item.id === searchParams.get('filter')) ? searchParams.get('filter') : 'active') as Filter;
  const sort = (SORTS.some((item) => item.id === searchParams.get('sort')) ? searchParams.get('sort') : 'recent') as Sort;
  const search = searchParams.get('q') || '';
  const setBrowse = (next: Partial<{ scope: 'mine' | 'all'; filter: Filter; sort: Sort; q: string }>) => { const params = new URLSearchParams(searchParams); const state = { scope, filter, sort, q: search, ...next }; params.set('scope', state.scope); params.set('filter', state.filter); params.set('sort', state.sort); state.q ? params.set('q', state.q) : params.delete('q'); setSearchParams(params); };
  const setFilter = (value: Filter) => setBrowse({ filter: value });
  const setSort = (value: Sort) => setBrowse({ sort: value });
  const setSearch = (value: string) => setBrowse({ q: value });
  const [showAdd, setShowAdd] = useState(false);
  const [searchDraft, setSearchDraft] = useState(search);
  const composingSearch = useRef(false);
  const [isSearchComposing, setIsSearchComposing] = useState(false);
  const [globalResults, setGlobalResults] = useState<LibrarySearchResult[]>([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalKind, setGlobalKind] = useState<LibrarySearchKind | undefined>();
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const { dismiss } = useOnboarding();

  const load = useCallback(async () => {
    const generation = ++requestGeneration.current;
    const current = () => generation === requestGeneration.current;
    if (!calm || !user) {
      setLoading(true);
      try {
        const [list, datesByBook] = await Promise.all([api.listBooks(scope), api.getBookStreakDates(scope)]);
        if (!current()) return;
        setBooks(list);
        setStreaks(Object.fromEntries(list.map(book => [book.id, computeStreak(datesByBook[book.id] || [])])));
      } catch (e: any) { if (current()) setToast({ type: 'err', msg: e.message }); }
      finally { if (current()) setLoading(false); }
      return;
    }
    const owner = user.id;
    const hit = libraryCache.get<BookRow[]>(owner, scope, 'books');
    const identity = `${owner}:${scope}`;
    const retained = hit ?? (displayData.current?.identity === identity ? displayData.current.books : undefined);
    setIdentity(identity);
    setBooks(retained || []);
    setStreaks({}); setStreakState('pending'); setLoadError(null);
    setLoading(!retained); setRefreshing(!!retained);
    // Streak badges are optional. Streak sorting explicitly waits for this state.
    void libraryCache.load(owner, scope, 'streaks', () => api.getBookStreakDates(scope))
      .then(dates => { if (current()) { setStreaks(Object.fromEntries(Object.entries(dates).map(([id, values]) => [id, computeStreak(values)]))); setStreakState('ready'); } })
      .catch((error: any) => { if (current()) { setStreakState('error'); if (error.status === 401 || error.status === 403) { displayData.current = null; setBooks([]); setLoadError('Access unavailable. Please sign in again.'); } } });
    try {
      const list = await libraryCache.load(owner, scope, 'books', () => api.listBooks(scope));
      if (current()) { displayData.current = { identity, books: list }; setBooks(list); }
    } catch (error: any) {
      if (current()) {
        if (error.status === 401 || error.status === 403) { displayData.current = null; setBooks([]); }
        setLoadError(error.status === 401 || error.status === 403 ? 'Access unavailable. Please sign in again.' : 'Unable to refresh your shelf. Please retry.');
      }
    } finally { if (current()) { setLoading(false); setRefreshing(false); } }
  }, [scope, calm, user?.id]);
  useEffect(() => { void load(); return () => { requestGeneration.current++; }; }, [load]);
  // Access denial from any active API (including search) purges retained UI,
  // not just the memory cache. Fence pending core/streak callbacks as well.
  useEffect(() => libraryCache.subscribeAccessDenied(() => {
    requestGeneration.current++;
    displayData.current = null;
    setBooks([]); setStreaks({}); setGlobalResults([]); setGlobalLoading(false);
    setLoading(false); setRefreshing(false); setStreakState('error');
    setLoadError('Access unavailable. Please sign in again.');
    setGlobalError('unavailable');
  }), []);
  // Updating the URL on every keystroke interrupts Vietnamese IME composition
  // (for example "việt" can become "vieêệt"). Keep an input draft and commit
  // after composition/pause instead; Book Detail follows the same principle.
  useEffect(() => { if (!composingSearch.current) setSearchDraft(search); }, [search]);
  useEffect(() => { if (isSearchComposing || searchDraft === search) return; const timer = window.setTimeout(() => setSearch(searchDraft), 260); return () => window.clearTimeout(timer); }, [isSearchComposing, searchDraft, search]);
  // Query from the draft rather than waiting for URL synchronization first.
  // This keeps Vietnamese IME safe while removing the previous serial 260ms + 220ms delay.
  const globalQuery = searchDraft.trim();
  useEffect(() => { if (scope !== "mine" || globalQuery.length < 2 || isSearchComposing) { setGlobalResults([]); setGlobalLoading(false); setGlobalError(null); return; } let cancelled=false; const timer=window.setTimeout(() => { setGlobalLoading(true); const generation = requestGeneration.current; api.searchLibrary(globalQuery,{kind:globalKind}).then((rows)=>{if(!cancelled && generation === requestGeneration.current){setGlobalResults(rows);setGlobalError(null)}}).catch(()=>{if(!cancelled && generation === requestGeneration.current)setGlobalError("unavailable")}).finally(()=>{if(!cancelled && generation === requestGeneration.current)setGlobalLoading(false)}); },160); return ()=>{cancelled=true;window.clearTimeout(timer)}; }, [scope,globalQuery,globalKind,isSearchComposing]);
  // Search results with a saved-session source use the same immutable anchor as
  // Returns. This selects the originating reading round, opens that session and
  // scrolls/highlights it instead of stopping at the enclosing book.
  const openSearchResult = (result: LibrarySearchResult) => { if (result.kind === "reference_card" && result.referenceCardId) { navigate(`/playbooks/${result.referenceCardId}`); return; } const params = new URLSearchParams(); if (result.logId) { params.set("returnLog", result.logId); if (result.readingRound != null) params.set("returnRound", String(result.readingRound)); } if (result.kind === "story_session" || result.kind === "story_memory") params.set("view","story-thread"); if (result.kind === "wiki") params.set("tab","ai-reader"); navigate(`/books/${result.bookId}${params.size ? `?${params}` : ""}`); };

  const statusCounts = useMemo(() => books.reduce<Record<Filter, number>>((counts, book) => {
    counts[book.status as Filter] = (counts[book.status as Filter] || 0) + 1;
    counts.all += 1;
    return counts;
  }, { all: 0, active: 0, queued: 0, paused: 0, finished: 0 }), [books]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = books.filter((book) => filter === 'all' || book.status === filter);
    if (q) list = list.filter((book) => book.title.toLowerCase().includes(q) || book.author.toLowerCase().includes(q));
    const sorted = [...list];
    if (sort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'progress') sorted.sort((a, b) => progressPct(a) - progressPct(b));
    else if (sort === 'streak') sorted.sort((a, b) => (streaks[b.id] || 0) - (streaks[a.id] || 0));
    return sorted;
  }, [books, filter, search, sort, streaks]);

  usePreviewRouteSettled(loading || (calm && !sameIdentity));

  const queued = useMemo(() => books.filter((book) => book.status === 'queued')
    .sort((a, b) => (a.queue_order ?? 999) - (b.queue_order ?? 999)), [books]);

  const readerGroups = useMemo(() => {
    const groups = new Map<string, { name: string; books: BookRow[] }>();
    for (const book of visible) {
      const key = book.owner_id || 'unassigned';
      const group = groups.get(key) || { name: book.owner_name || 'Unassigned reader', books: [] };
      group.books.push(book);
      groups.set(key, group);
    }
    return [...groups.values()];
  }, [visible]);

  const changeScope = (nextScope: 'mine' | 'all') => {
    setBrowse({ scope: nextScope, filter: 'active', q: '' });
  };

  const startQueuedBook = async (book: BookRow) => {
    try {
      await api.updateBook(book.id, { status: 'active' } as any);
      setToast({ type: 'ok', msg: `Started "${book.title}"!` });
      await load();
    } catch (e: any) {
      setToast({ type: 'err', msg: e.message });
    }
  };

  const moveQueuedBook = async (index: number, direction: -1 | 1) => {
    const next = [...queued];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    try {
      const updated = await api.reorderQueue(next.map((book) => book.id));
      setBooks((current) => [...current.filter((book) => book.status !== 'queued'), ...updated]);
    } catch (e: any) {
      setToast({ type: 'err', msg: e.message });
    }
  };

  const emptyCopy = scope === 'all'
    ? 'No readers have books matching these filters.'
    : filter === 'active' ? 'No active books yet. Start with a book when you are ready.'
      : filter === 'queued' ? 'Your queue is clear. Add a book to keep a gentle next read in view.'
        : filter === 'finished' ? 'No finished books yet.'
          : filter === 'paused' ? 'No paused books right now.'
            : 'Add your first book to start the daily reading companion.';
  const showQueue = scope === 'mine' && filter === 'queued';

  if (calm && !sameIdentity) return <div aria-busy="true" aria-label="Loading shelf" className="min-h-72" />;
  return (
    <div data-preview-library aria-busy={calm && (loading || refreshing)} className="space-y-6">
      {calm && loadError && <p role="alert">{loadError} <button onClick={() => void load()}>Retry</button></p>}
      {calm && refreshing && <p role="status" className="text-xs text-natural-stone">Refreshing shelf…</p>}
      {scope === 'mine' && !loading && books.length === 0 && <GuideCard step="welcome" title="Begin with one book, one small session"><p>Chapter keeps the reading surface quiet: add a book, read at your pace, and let the companion notes arrive after your progress is safely saved.</p><button onClick={() => { void dismiss('welcome'); captureAnalyticsEvent("book_add_started", { source: "welcome" }); setShowAdd(true); }} className="min-h-11 rounded-full bg-natural-sage px-4 text-xs font-bold text-white hover:bg-natural-sage-dark">Add your first book</button></GuideCard>}

      <div data-preview-title className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-sans text-2xl font-bold text-natural-dark">{scope === 'mine' ? 'My Shelf' : 'All Readers'}</h1>
          <p className="font-sans text-xs text-natural-stone">{scope === 'mine' ? 'Your reading, at your pace' : 'Browse shared shelves — books are read-only.'}</p>
        </div>
        {scope === 'mine' && <button onClick={() => { captureAnalyticsEvent("book_add_started", { source: "library" }); setShowAdd(true); }} className="flex min-h-11 items-center justify-center gap-1.5 self-start rounded-full bg-natural-sage px-4 py-2.5 font-sans text-xs font-bold uppercase tracking-wider text-white shadow-sm hover:bg-natural-sage-dark sm:self-auto"><Plus className="h-3.5 w-3.5" /> Add Book</button>}
      </div>

      <div data-preview-shelves className="border-b border-natural-border">
        <div className="-mb-px flex w-full flex-wrap items-center gap-x-0" role="group" aria-label="Shelf filters">
          {FILTERS.filter((item) => scope === 'mine' || item.id !== 'queued').map((item) => {
            const count = statusCounts[item.id];
            return <button key={item.id} type="button" onClick={() => setFilter(item.id)} aria-pressed={filter === item.id}
              className={`min-h-11 border-b-2 px-2.5 py-3 font-sans text-[11px] font-semibold uppercase tracking-[0.11em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-natural-sage focus-visible:ring-inset sm:px-3 sm:text-xs sm:tracking-widest ${filter === item.id ? 'border-natural-dark text-natural-dark' : 'border-transparent text-natural-stone hover:text-natural-dark'}`}>
              {item.label}{count > 0 && <span className="ml-1 tabular-nums text-[10px] text-natural-stone sm:ml-1.5">{count}</span>}
            </button>;
          })}
          <button type="button" onClick={() => changeScope(scope === 'mine' ? 'all' : 'mine')} className="flex min-h-11 basis-full items-center gap-1.5 border-b-2 border-transparent px-2.5 py-3 font-sans text-[11px] font-bold text-natural-stone transition hover:text-natural-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-natural-sage focus-visible:ring-inset sm:ml-auto sm:basis-auto sm:px-3 sm:text-xs">
            {scope === 'mine' ? <>Explore readers <ArrowRight className="h-3.5 w-3.5" /></> : <><ArrowLeft className="h-3.5 w-3.5" /> Back to my shelf</>}
          </button>
        </div>
      </div>

      {!showQueue && <div data-preview-toolbar className="grid grid-cols-1 gap-2 sm:flex sm:justify-end">
        <div className="flex min-h-11 items-center gap-1.5 rounded-full border border-natural-border bg-natural-cream px-3 py-2 sm:w-auto">
          <Search className="h-3.5 w-3.5 shrink-0 text-natural-stone" />
          <input value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} onCompositionStart={() => { composingSearch.current = true; setIsSearchComposing(true); }} onCompositionEnd={(event) => { composingSearch.current = false; setSearchDraft(event.currentTarget.value); setIsSearchComposing(false); }} onKeyDown={(event) => { if (event.key === "Enter" && globalResults[0]) { event.preventDefault(); openSearchResult(globalResults[0]); } }} placeholder={scope === 'mine' ? "Search your library" : "Search title/author"} aria-label={scope === 'mine' ? "Search your library" : "Search title and author"} className="min-w-0 flex-1 bg-transparent font-sans text-xs outline-none sm:w-52 sm:flex-none" />
        </div>
        {scope === 'mine' && globalQuery.length >= 2 && <div className="flex flex-wrap gap-1" role="group" aria-label="Search type">{([undefined,'book','wiki','quote','note','story_memory'] as Array<LibrarySearchKind|undefined>).map((kind) => <button key={kind || 'all'} type="button" onClick={() => setGlobalKind(kind)} aria-pressed={globalKind === kind} className={`min-h-11 rounded-full border px-3 text-[10px] font-bold ${globalKind === kind ? 'border-natural-sage bg-natural-sage/10 text-natural-sage' : 'border-natural-border text-natural-stone'}`}>{kind ? ({book:'Books',wiki:'Ideas',quote:'Quotes',note:'Notes',story_memory:'Story'} as any)[kind] : 'All'}</button>)}</div>}
        <SortMenu value={sort} onChange={setSort} />
      </div>}

      {scope === 'mine' && globalQuery.length >= 2 ? <LibrarySearchResults results={globalResults} loading={globalLoading} error={globalError} onOpen={openSearchResult} /> : calm && !sameIdentity ? <div className="min-h-72" aria-label="Loading shelf" /> : calm && sort === 'streak' && streakState !== 'ready' ? <p role="status">{streakState === 'error' ? 'Streak sorting unavailable. Choose another sort or retry.' : 'Loading streak sorting…'}</p> : loading ? <div style={calm && !delayedPending ? { visibility: 'hidden' } : undefined} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((index) => <div key={index} className="h-36 animate-pulse rounded-[24px] border border-natural-border bg-natural-cream" />)}</div>
        : calm && loadError && !books.length ? <div className="min-h-36" /> : showQueue && queued.length > 0 ? <section className="rounded-[28px] border border-natural-border bg-natural-cream p-4 shadow-xs sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><p className="font-sans text-xs font-bold uppercase tracking-[0.16em] text-natural-sage">Personal queue</p><h2 className="mt-1 flex items-center gap-2 font-sans text-lg font-bold text-natural-dark"><ListOrdered className="h-5 w-5" /> Up next</h2></div><span className="rounded-full bg-white px-3 py-1 font-sans text-xs font-bold text-natural-stone">{queued.length} book{queued.length === 1 ? '' : 's'}</span></div>
          <div className="space-y-2">{queued.map((book, index) => <article key={book.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-natural-border bg-white/65 p-3 sm:flex-nowrap"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-natural-sage/15 text-sm font-bold text-natural-sage">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate font-sans text-sm font-bold text-natural-dark">{book.title}</p><p className="truncate font-sans text-xs text-natural-stone">{book.author}</p></div><div className="flex shrink-0 gap-1"><button aria-label={`Move ${book.title} earlier`} onClick={() => moveQueuedBook(index, -1)} disabled={index === 0} className="flex h-11 w-11 items-center justify-center rounded-xl border border-natural-border disabled:opacity-35"><ChevronUp className="h-4 w-4" /></button><button aria-label={`Move ${book.title} later`} onClick={() => moveQueuedBook(index, 1)} disabled={index === queued.length - 1} className="flex h-11 w-11 items-center justify-center rounded-xl border border-natural-border disabled:opacity-35"><ChevronDown className="h-4 w-4" /></button><button onClick={() => startQueuedBook(book)} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-natural-sage px-3 font-sans text-xs font-bold text-white hover:bg-natural-sage-dark"><Play className="h-3.5 w-3.5" /> Start</button></div></article>)}</div>
        </section>
          : visible.length === 0 ? <div className="flex flex-col items-center justify-center space-y-3 rounded-[32px] border border-natural-border bg-natural-cream p-16 text-center"><BookOpen className="h-10 w-10 text-natural-stone" /><p className="font-sans text-sm font-bold text-natural-dark">{showQueue ? 'Your queue is clear' : 'No books here yet'}</p><p className="font-sans text-xs text-natural-stone">{emptyCopy}</p>{scope === 'mine' && <button onClick={() => { captureAnalyticsEvent("book_add_started", { source: "library" }); setShowAdd(true); }} className="flex items-center gap-1.5 rounded-full bg-natural-sage px-4 py-2.5 font-sans text-xs font-bold uppercase tracking-wider text-white"><Plus className="h-3.5 w-3.5" /> Add Book</button>}</div>
            : scope === 'all' ? <div className="space-y-6">{readerGroups.map((group) => <section key={group.name} className="space-y-3"><h2 className="font-sans text-sm font-bold text-natural-dark">{group.name}'s shelf <span className="font-normal text-natural-stone">({group.books.length})</span></h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{group.books.map((book, index) => <BookCard key={book.id} book={book} streak={streaks[book.id]} readOnly lazyCover={index >= 6} />)}</div></section>)}</div>
              : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{visible.map((book, index) => <BookCard key={book.id} book={book} streak={streaks[book.id]} lazyCover={index >= 6} />)}</div>}

      {scope === 'mine' && <div className="border-t border-natural-border pt-8"><QuoteWall /></div>}
      <PreviewSurfacePresence active={surfacePreview} open={Boolean(showAdd)} family="modal" portalSelector='[data-preview-portal="add-book"]'>{showAdd && <AddBookModal onClose={() => setShowAdd(false)} onAdded={load} onToast={setToast} />}</PreviewSurfacePresence>
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
