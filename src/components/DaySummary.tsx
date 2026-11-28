import { isCalmPreview } from '../uiPreview';
import PreviewDisclosure from './PreviewDisclosure';
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Quote, FileText, RotateCcw, StickyNote, Bookmark } from 'lucide-react';
import type { LogRow, ReadingMarkerKind, SummaryMode } from '../types';
import { api } from '../api';

// Light cleanup of raw PDF/EPUB-extracted text for display: collapse runs of
// whitespace, drop blank lines, and keep paragraph breaks so the preview is
// readable. We don't alter wording — this only normalizes spacing.
function formatRawText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line, i, arr) => !(line === "" && (i === 0 || arr[i - 1] === "")))
    .join("\n")
    .trim();
}

interface DaySummaryProps {
  log: LogRow;
  bookTitle?: string;
  bookAuthor?: string;
  bookId?: string;
  canEdit?: boolean;
  highlight?: string;
  fileType?: 'pdf' | 'epub';
  summaryMode?: SummaryMode;
  onRetryComplete?: () => void;
  isNavigationTarget?: boolean;
  onNavigationHandled?: () => void;
  onMarkerCreated?: () => void;
  onRequestSource?: (logId: string) => Promise<LogRow>;
  onReturnToAiReader?: () => void;
  onCreateReferenceCard?: () => void;
}

/** Highlight search matches in text */
function HighlightText({ text, query }: { text: string; query: string }) {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) return <>{text}</>;
  const escaped = normalizedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === normalizedQuery.toLowerCase()
          ? <mark key={i} className="bg-yellow-200 text-natural-dark rounded">{part}</mark>
          : part
      )}
    </>
  );
}

function InlineMarkdown({ text, highlight }: { text: string; highlight?: string }) {
  // Defensive: LLMs sometimes emit "**Label:*** text" (bold close + stray list
  // asterisk). Collapse any run of 3+ asterisks to a plain bold close so no
  // literal "*" leaks into the rendered text.
  const parts = text.replace(/\*{3,}/g, "**").split(/(\*\*[^*]+\*\*)/g);
  return <>{parts.map((part, index) => part.startsWith('**') && part.endsWith('**')
    ? <strong key={index} className="font-bold text-natural-dark">{highlight ? <HighlightText text={part.slice(2, -2)} query={highlight} /> : part.slice(2, -2)}</strong>
    : <React.Fragment key={index}>{highlight ? <HighlightText text={part} query={highlight} /> : part}</React.Fragment>)}</>;
}

function isFallbackSummary(summary: string | null): boolean {
  return Boolean(summary && /\[mock (?:summary|Deep Reading)\s*—/i.test(summary));
}

function DeepReadingSummary({ text, highlight }: { text: string; highlight?: string }) {
  const sections = [...text.matchAll(/^##\s+(.+)\n([\s\S]*?)(?=\n##\s+|$)/gm)].map((m) => ({ title: m[1].trim(), body: m[2].trim() }));
  if (!sections.length) return <p className="text-sm leading-relaxed text-natural-dark"><InlineMarkdown text={text} highlight={highlight} /></p>;
  return <div className="space-y-3 font-sans"><p className="text-[10px] font-bold uppercase tracking-widest text-natural-sage">Deep Reading</p>{sections.map((section, index) => <section key={section.title} className={index ? 'border-t border-natural-border pt-3' : ''}><h4 className="text-xs font-bold text-natural-dark">{section.title}</h4><div className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-natural-dark"><InlineMarkdown text={section.body} highlight={highlight} /></div></section>)}</div>;
}

const DaySummary: React.FC<DaySummaryProps> = ({ log, bookTitle, bookAuthor, bookId, canEdit = false, highlight, fileType = 'pdf', summaryMode = 'casual', onRetryComplete, isNavigationTarget = false, onNavigationHandled, onMarkerCreated, onRequestSource, onReturnToAiReader, onCreateReferenceCard }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [navigationHighlight, setNavigationHighlight] = useState(false);
  const [open, setOpen] = useState(false);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [notesText, setNotesText] = useState(() => log.notes || '');
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [markOpen, setMarkOpen] = useState(false);
  const [markerKind, setMarkerKind] = useState<ReadingMarkerKind>("idea");
  const [markerNote, setMarkerNote] = useState("");
  const [savingMarker, setSavingMarker] = useState(false);
  const [markerError, setMarkerError] = useState<string | null>(null);
  const [illustrationPage, setIllustrationPage] = useState<number | null>(() => log.illustration_pages?.[0] ?? null);
  const [illustrationLoading, setIllustrationLoading] = useState(false);
  const [illustrationError, setIllustrationError] = useState<string | null>(null);
  const [illustrationAnalysis, setIllustrationAnalysis] = useState(() => log.illustrations?.[0]?.analysis ?? null);
  const sourceTextId = `session-${log.id}-source-text`;
  const notesId = `session-${log.id}-notes`;

  // Capture pointer-down before the browser can focus/reflow the control.
  const captureScroll = (button: HTMLButtonElement) => {
    button.dataset.chapterScrollY = String(window.scrollY);
  };
  const preserveScroll = (button: HTMLButtonElement, update: () => void) => {
    const saved = Number(button.dataset.chapterScrollY);
    delete button.dataset.chapterScrollY;
    const top = Number.isFinite(saved) ? saved : window.scrollY;
    update();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: "auto" });
    }));
  };

  // Auto-save on blur
  const saveNotes = useCallback(async (text: string) => {
    setSaving(true);
    try {
      await api.updateLogNotes(log.book_id, log.id, text);
    } catch {
      // silent — the toast system could show this but we keep it subtle
    } finally {
      setSaving(false);
    }
  }, [log.book_id, log.id]);

  useEffect(() => {
    if (!isNavigationTarget) return;
    setNavigationHighlight(true);
    const frame = window.requestAnimationFrame(() => {
      const card = cardRef.current;
      card?.scrollIntoView({ behavior: isCalmPreview({ hostname: location.hostname, pathname: location.pathname, search: location.search, localDevelopment: import.meta.env.DEV }) && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? "instant" : "smooth", block: "center" });
      card?.focus({ preventScroll: true });
      onNavigationHandled?.();
    });
    const clearHighlight = window.setTimeout(() => setNavigationHighlight(false), 1800);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(clearHighlight);
    };
  }, [isNavigationTarget, onNavigationHandled]);

  const saveMarker = useCallback(async () => {
    if (!bookId) return;
    setSavingMarker(true); setMarkerError(null);
    try {
      await api.createMarker(bookId, { log_id: log.id, page_position: log.page_start, kind: markerKind, note: markerNote });
      setMarkerNote(""); setMarkOpen(false); onMarkerCreated?.();
    } catch (e: any) { setMarkerError(e.message || "Could not save marker"); }
    finally { setSavingMarker(false); }
  }, [bookId, log.id, log.page_start, markerKind, markerNote, onMarkerCreated]);

  const toggleSource = useCallback(async (button: HTMLButtonElement) => {
    if (open) {
      preserveScroll(button, () => setOpen(false));
      return;
    }
    if (log.raw_text) {
      preserveScroll(button, () => setOpen(true));
      return;
    }
    if (!onRequestSource || !log.raw_text_available) return;
    setSourceLoading(true);
    setSourceError(null);
    try {
      await onRequestSource(log.id);
      preserveScroll(button, () => setOpen(true));
    } catch (error: any) {
      setSourceError(error.message || "Source text unavailable");
    } finally {
      setSourceLoading(false);
    }
  }, [log.id, log.raw_text, log.raw_text_available, onRequestSource, open]);

  const analyseIllustration = useCallback(async () => {
    if (!bookId || illustrationPage === null) return;
    setIllustrationLoading(true); setIllustrationError(null);
    try {
      const result = await api.analyseIllustration(bookId, log.id, illustrationPage);
      setIllustrationAnalysis(result.analysis);
    } catch { setIllustrationError("Illustration analysis is unavailable right now."); }
    finally { setIllustrationLoading(false); }
  }, [bookId, illustrationPage, log.id]);

  const retrySummary = useCallback(async () => {
    setRetrying(true);
    setRetryError(null);
    try {
      await api.retryLog(log.book_id, log.id);
      onRetryComplete?.();
    } catch (e: any) {
      setRetryError(e.message || 'Could not retry this session');
    } finally {
      setRetrying(false);
    }
  }, [log.book_id, log.id, onRetryComplete]);

  // log.date is a YYYY-MM-DD string or ISO datetime (e.g. "2026-07-20T17:00:00.000Z"
  // when pg serializes a DATE as a UTC timestamp). Pass the raw string to Date()
  // directly — toLocaleDateString with timeZone: "Asia/Bangkok" then correctly
  // converts to the app's calendar day regardless of the wire format.
  const date = new Date(String(log.date)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });

  return (
    <div ref={cardRef} tabIndex={-1} className={`bg-natural-cream border rounded-2xl p-4 shadow-sm space-y-2 outline-none transition ${navigationHighlight ? "border-natural-sage ring-2 ring-natural-sage/30" : "border-natural-border"}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="shrink-0 text-xs font-bold text-natural-dark font-sans">{date}</span>
          <span className="shrink-0 text-xs text-natural-stone font-sans bg-natural-cream px-2 py-0.5 rounded-full">Session {log.session}</span>
          {log.chapter_title ? (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1 truncate rounded-full bg-natural-cream px-2 py-0.5 text-xs text-natural-sage sm:max-w-[480px]" title={log.chapter_title}>
              <FileText aria-hidden="true" className="h-3 w-3 shrink-0" />
              {log.chapter_title}
            </span>
          ) : (
            <span className="text-xs text-natural-stone font-sans bg-natural-cream px-2 py-0.5 rounded-full">{fileType === 'epub' ? 'Chunks' : 'Pages'} {log.page_start}–{log.page_end}</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {onReturnToAiReader && (
            <button type="button" onClick={onReturnToAiReader} className="min-h-8 rounded-full border border-natural-sage/35 px-2 text-[10px] font-bold text-natural-sage hover:bg-natural-sage/10">
              Back to AI Reader
            </button>
          )}
          {canEdit && (log.raw_text_available || log.raw_text) && (
            <button type="button" onClick={retrySummary} disabled={retrying} aria-label={`Retry summary for session ${log.session}`} title="Retry summary" className="flex min-h-8 min-w-8 items-center justify-center rounded-full text-natural-stone transition hover:bg-natural-bg hover:text-natural-dark disabled:opacity-50">
              <RotateCcw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
            </button>
          )}
          {canEdit && bookId && (
            <button type="button" onClick={() => { setMarkerError(null); setMarkOpen(value => !value); }} aria-expanded={markOpen} aria-label="Mark this session" className="flex min-h-8 items-center gap-1 rounded-full px-2 text-[10px] font-bold text-natural-stone transition hover:bg-natural-bg hover:text-natural-dark">
              <Bookmark className="h-3.5 w-3.5" /> Mark
            </button>
          )}
          {(log.raw_text_available || log.raw_text) && (
            <button type="button" onPointerDown={(event) => captureScroll(event.currentTarget)} onClick={(event) => void toggleSource(event.currentTarget)} disabled={sourceLoading} aria-label={open ? 'Collapse source text' : 'Expand source text'} aria-expanded={open} aria-controls={sourceTextId} className="flex min-h-8 min-w-8 items-center justify-center rounded-full text-natural-stone transition hover:bg-natural-bg hover:text-natural-dark disabled:opacity-50">
              {sourceLoading ? <RotateCcw className="h-3.5 w-3.5 animate-spin" /> : open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {retryError && <p className="text-[10px] text-red-600">{retryError}</p>}
      {sourceError && <p className="text-[10px] text-red-600">{sourceError}</p>}
      {canEdit && fileType === "pdf" && illustrationPage !== null && bookId && (
        <section className="rounded-xl border border-natural-border bg-natural-bg/50 p-3" aria-live="polite">
          <p className="text-xs font-bold text-natural-dark">This session includes {log.illustration_pages?.length || 1} illustration{(log.illustration_pages?.length || 1) === 1 ? "" : "s"}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {(log.illustration_pages?.length || 0) > 1 && <select value={illustrationPage} onChange={(event) => { setIllustrationPage(Number(event.target.value)); setIllustrationAnalysis(log.illustrations?.find((i) => i.pageNumber === Number(event.target.value))?.analysis ?? null); }} aria-label="Illustration page" className="min-h-11 rounded-lg border border-natural-border bg-natural-cream px-2 text-xs">{log.illustration_pages?.map((page) => <option key={page} value={page}>Page {page}</option>)}</select>}
            <a href={api.illustrationPageUrl(bookId, log.id, illustrationPage)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-natural-sage/40 px-3 text-xs font-bold text-natural-sage">View page</a>
            <button type="button" onClick={analyseIllustration} disabled={illustrationLoading} className="min-h-11 rounded-lg bg-natural-sage px-3 text-xs font-bold text-white disabled:opacity-50">{illustrationLoading ? "Analyzing…" : illustrationAnalysis ? "Analyze again" : "Analyze illustration"}</button>
          </div>
          {illustrationError && <p className="mt-2 text-[11px] text-red-600">{illustrationError}</p>}
          {illustrationAnalysis && <div className="mt-2 text-xs leading-relaxed text-natural-dark"><InlineMarkdown text={illustrationAnalysis} /></div>}
        </section>
      )}
      {markOpen && <div className="rounded-xl border border-natural-border bg-natural-bg/50 p-3">
        <p className="text-[11px] font-bold text-natural-dark">Private marker · {fileType === "epub" ? "Chunk" : "Page"} {log.page_start}</p>
        <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Marker type">
          {(["idea", "question", "quote", "return_to"] as ReadingMarkerKind[]).map((kind) => <button key={kind} type="button" onClick={() => setMarkerKind(kind)} className={`rounded-full px-2 py-1 text-[10px] ${markerKind === kind ? "bg-natural-sage text-white" : "bg-natural-cream text-natural-stone"}`}>{kind === "return_to" ? "Return to" : kind[0].toUpperCase() + kind.slice(1)}</button>)}
        </div>
        <textarea value={markerNote} onChange={(event) => setMarkerNote(event.target.value)} maxLength={500} rows={2} placeholder="Optional private note" className="mt-2 w-full rounded-lg border border-natural-border bg-natural-cream px-2 py-1.5 text-xs outline-none focus:ring-2 focus:ring-natural-sage" />
        {markerError && <p className="mt-1 text-[10px] text-red-600">{markerError}</p>}
        <div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => setMarkOpen(false)} className="text-xs text-natural-stone">Cancel</button><button type="button" onClick={saveMarker} disabled={savingMarker} className="rounded-lg bg-natural-sage px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{savingMarker ? "Saving…" : "Save marker"}</button></div>
      </div>}

      {log.summary && (summaryMode === 'deep_reading' ? <DeepReadingSummary text={log.summary} highlight={highlight} /> : <p className="text-sm text-natural-dark font-sans leading-relaxed">{highlight ? <HighlightText text={log.summary} query={highlight} /> : log.summary}</p>)}

      {canEdit && (!log.summary || isFallbackSummary(log.summary)) && log.raw_text && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-natural-clay/30 bg-natural-clay/5 p-2">
          <span className="flex-1 text-[11px] text-natural-stone">{isFallbackSummary(log.summary) ? 'This session uses a temporary summary because the AI service was unavailable. Use the retry button above when ready.' : 'Summary unavailable for this session. Use the retry button above when ready.'}</span>
          {retryError && <p className="w-full text-[10px] text-red-600">{retryError}</p>}
        </div>
      )}

      {log.key_insights && log.key_insights.length > 0 && (
        <ul className="space-y-1">
          {log.key_insights.map((ins, i) => (
            <li key={i} className="flex gap-1.5 text-sm text-natural-muted font-sans">
              <span className="text-natural-sage mt-0.5">•</span><InlineMarkdown text={ins.replace(/^[-•*]\s+/, "")} highlight={highlight} />
            </li>
          ))}
        </ul>
      )}

      {log.quote && (
        <p className="flex gap-1.5 text-xs italic text-natural-stone font-sans border-l-2 border-natural-clay pl-2">
          <Quote className="w-3 h-3 shrink-0 mt-0.5" />{highlight ? <HighlightText text={log.quote} query={highlight} /> : log.quote}
        </p>
      )}

      {onCreateReferenceCard && <button type="button" onClick={onCreateReferenceCard} className="min-h-11 rounded-full border border-natural-sage px-3 text-xs font-bold text-natural-sage">Create reusable card</button>}

      {/* Personal notes are editable only by the book owner. */}
      {canEdit && <div>
        <button
          type="button"
          onPointerDown={(event) => captureScroll(event.currentTarget)}
          onClick={(event) => preserveScroll(event.currentTarget, () => setShowNotes(s => !s))}
          aria-expanded={showNotes}
          aria-controls={notesId}
          className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-natural-stone hover:text-natural-dark font-sans"
        >
          <StickyNote className="w-3 h-3" /> Notes{log.notes ? ' *' : ''}{saving ? ' …' : ''}
        </button>
        <PreviewDisclosure open={Boolean(showNotes)}>{showNotes && (
          <textarea
            id={notesId}
            value={notesText}
            onChange={e => setNotesText(e.target.value)}
            onBlur={e => saveNotes(e.target.value)}
            rows={3}
            className="w-full mt-1 px-3 py-2 text-xs font-sans leading-relaxed bg-natural-cream/50 border border-natural-border rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-natural-sage placeholder:text-natural-stone/50"
            placeholder="Write your own notes about today's reading…"
          />
        )}</PreviewDisclosure>
      </div>}

      <PreviewDisclosure open={Boolean(open && log.raw_text)}>{open && log.raw_text && (
        <div id={sourceTextId} className="pt-2 border-t border-natural-border">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-natural-stone font-sans mb-1"><FileText className="w-3 h-3" /> Raw extracted text</p>
          <pre className="text-[11px] leading-relaxed text-natural-muted font-sans whitespace-pre-wrap break-words max-h-56 overflow-y-auto bg-natural-cream rounded-xl p-3">{formatRawText(log.raw_text)}</pre>
        </div>
      )}</PreviewDisclosure>

    </div>
  );
};

export default DaySummary;
