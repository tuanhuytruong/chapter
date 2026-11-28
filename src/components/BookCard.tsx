import React from 'react';
import { useLocation } from 'react-router-dom';
import { usePreviewNavigate as useNavigate } from './PreviewNavigation';
import { Flame, BookOpen } from 'lucide-react';
import type { BookRow } from '../types';
import { progressPct, daysToFinish } from '../api';
import { progressShortLabel } from '../readingUnits';

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  paused: 'Paused',
  finished: 'Finished',
};
const STATUS_COLOR: Record<string, string> = {
  active: 'bg-green-100 text-green-700',
  paused: 'bg-amber-100 text-amber-700',
  finished: 'bg-blue-100 text-blue-700',
};

const BookCard: React.FC<{ book: BookRow; streak?: number; readOnly?: boolean; lazyCover?: boolean; previewEntry?: number }> = ({ book, streak, readOnly = false, lazyCover = false, previewEntry }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const pct = progressPct(book);

  return (
    <button
      data-preview-book
      data-preview-entry={previewEntry !== undefined ? "true" : undefined}
      style={previewEntry !== undefined ? { animationDelay: `${previewEntry * 20}ms` } : undefined}
      onClick={() => navigate(`/books/${book.id}`, { state: { calmReturnKey: location.key, returnTo: `${location.pathname}${location.search}` } })}
      className="group bg-natural-cream border border-natural-border rounded-[24px] p-4 shadow-sm hover:shadow-md transition text-left flex flex-col gap-3 cursor-pointer"
    >
      <div className="flex gap-4">
        <div className="w-12 h-16 shrink-0 rounded-lg overflow-hidden bg-natural-cream border border-natural-border flex items-center justify-center">
          {book.cover_url ? (
            <img src={book.cover_url} alt={book.title} {...(lazyCover ? { loading: "lazy" as const, decoding: "async" as const } : {})} referrerPolicy="no-referrer" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} className="w-full h-full object-cover" />
          ) : (
            <BookOpen className="w-5 h-5 text-natural-stone" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-natural-dark font-sans text-sm leading-tight line-clamp-2">{book.title}</h3>
          <p className="text-[11px] text-natural-stone font-sans italic truncate">by {book.author}</p>
          <span data-preview-status={book.status} className={`inline-block mt-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full font-sans ${STATUS_COLOR[book.status]}`}>
            {STATUS_LABEL[book.status]}
          </span>
          <span className="ml-1 inline-block mt-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full font-sans bg-natural-sage/10 text-natural-sage">{readOnly ? `Read-only · ${book.owner_name || "Reader"}` : book.can_edit ? "Your book" : `Read-only · ${book.owner_name || "Reader"}`}</span>
        </div>
      </div>

      <div>
        <div data-preview-progress className="h-1.5 bg-natural-cream rounded-full overflow-hidden mb-1 border border-natural-border">
          <div className="h-full bg-natural-sage rounded-full" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex justify-between text-[10px] text-natural-stone font-sans mb-1">
          <span>{pct}% · {progressShortLabel(book)}</span>
          {streak ? <span className="flex items-center gap-0.5 text-natural-clay font-bold"><Flame className="w-3 h-3 fill-natural-clay" />{streak}d</span> : null}
        </div>
        {daysToFinish(book) !== null && (
          <p className="text-[10px] text-natural-stone/70 font-sans">Your current plan · ~{daysToFinish(book)} days</p>
        )}
      </div>
    </button>
  );
};

export default BookCard;
