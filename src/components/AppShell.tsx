import useCalmScroll from '../hooks/useCalmScroll';
import '../styles/calm-motion.css';
import usePreviewScroll from "../hooks/usePreviewScroll";
import PreviewSurfacePresence from "./PreviewSurfacePresence";
import { getUiPreviewMode } from '../uiPreview';
import PreviewRouteTransition from './PreviewRouteTransition';
import { PreviewRouteReadinessProvider, usePreviewRouteReadiness } from './PreviewRouteReadiness';
import '../styles/nousa-preview.css';
import React, { useEffect, useRef, useState } from 'react';
import usePresence from '../hooks/usePresence';
import { Outlet, useLocation } from 'react-router-dom';
import { NavLink } from './PreviewNavigation';
import { presetFromAvatarValue } from '../avatar-presets';
import AnimalAvatar from './AnimalAvatar';
import JourneyDrawer from './JourneyDrawer';
import { BookMarked, Brain, Map, BookCopy, Moon, Sparkles, Sun, LogOut, Settings2, MoreHorizontal, X, CircleHelp, ChevronDown, UserRound, CreditCard, MessageSquare } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { api, type QuietStreakSummary } from '../api';
import ReadingRhythmChip from './ReadingRhythmChip';
import { getQuietStreakTierPresentation } from '../quietStreakPresentation';
import useSwipeNav from '../hooks/useSwipeNav';

const primaryLink = (active: boolean) => active
  ? 'flex min-h-10 items-center justify-center gap-1.5 border-b-2 border-natural-dark pb-0.5 font-bold text-natural-dark md:min-h-0 no-underline'
  : 'flex min-h-10 items-center justify-center gap-1.5 text-natural-stone hover:text-natural-dark md:min-h-0 no-underline';

function Avatar({ user }: { user: ReturnType<typeof useAuth>["user"] }) {
  const preset = presetFromAvatarValue(user?.avatarUrl);
  return <div className={`flex h-8 w-8 overflow-hidden rounded-full ${preset?.tone || 'bg-natural-sage/20'}`}>{preset ? <AnimalAvatar id={preset.id} className="h-full w-full" /> : <span className="flex h-full w-full items-center justify-center font-sans text-[10px] font-bold text-natural-sage">{user?.displayName?.[0]?.toUpperCase()}</span>}</div>;
}

export default function AppShell() {
  const location = useLocation();
  return <PreviewRouteReadinessProvider pathname={location.pathname}><AppShellContent /></PreviewRouteReadinessProvider>;
}

function AppShellContent() {
  const location = useLocation();
  const { presentation } = usePreviewRouteReadiness()!;
  const mode = getUiPreviewMode({ hostname: window.location.hostname, pathname: location.pathname, search: location.search, localDevelopment: import.meta.env.DEV });
  const preview = mode !== null;
  const { user, logout } = useAuth();
  usePreviewScroll(mode === 'nousa');
  useCalmScroll(mode === 'calm', user?.id ?? null, presentation);
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [journeyOpen, setJourneyOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [rhythm, setRhythm] = useState<QuietStreakSummary | null>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuPresence = usePresence(mobileMenuOpen);
  const contentRef = useRef<HTMLDivElement>(null);
  const swipeNav = useSwipeNav(contentRef);
  const toggleDark = () => { const next = !isDark; document.documentElement.classList.toggle('dark', next); localStorage.setItem('theme', next ? 'dark' : 'light'); setIsDark(next); };
  const closeMobileMenu = (restoreFocus = false) => { setMobileMenuOpen(false); if (restoreFocus && mobileMenuRef.current?.contains(document.activeElement)) window.setTimeout(() => mobileMenuTriggerRef.current?.focus(), 0); };
  const closeAccountMenu = (restoreFocus = false) => { setAccountMenuOpen(false); if (restoreFocus && accountMenuRef.current?.contains(document.activeElement)) window.setTimeout(() => accountTriggerRef.current?.focus(), 0); };
  useEffect(() => { swipeNav.attach(); return swipeNav.detach; }, [swipeNav]);
  useEffect(() => { if (!mobileMenuOpen) return; const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeMobileMenu(true); }; document.addEventListener('keydown', onKeyDown); return () => document.removeEventListener('keydown', onKeyDown); }, [mobileMenuOpen]);
  useEffect(() => { if (!accountMenuOpen) return; const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeAccountMenu(true); }; const onPointerDown = (event: PointerEvent) => { if (!accountMenuRef.current?.contains(event.target as Node) && !accountTriggerRef.current?.contains(event.target as Node)) closeAccountMenu(); }; document.addEventListener('keydown', onKeyDown); document.addEventListener('pointerdown', onPointerDown); return () => { document.removeEventListener('keydown', onKeyDown); document.removeEventListener('pointerdown', onPointerDown); }; }, [accountMenuOpen]);
  useEffect(() => { let active = true; if (!user) { setRhythm(null); return; } void api.getRhythm().then(({ quiet_streak }) => { if (active) setRhythm(quiet_streak); }).catch(() => { if (active) setRhythm(null); }); return () => { active = false; }; }, [user?.id]);
  useEffect(() => { setJourneyOpen(false); closeAccountMenu(); }, [location.pathname]);
  useEffect(() => {
    if (mode !== 'calm') return;
    const params = new URLSearchParams(location.search);
    if (params.get('uiPreview') !== 'calm') return;
    params.delete('uiPreview');
    window.history.replaceState(window.history.state, '', `${location.pathname}${params.size ? `?${params}` : ''}${location.hash}`);
  }, [location.pathname, location.search, location.hash, mode]);
  const rhythmPresentation = getQuietStreakTierPresentation(rhythm?.highest_tier?.id);
  const desktopMenuItem = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-natural-dark hover:bg-natural-sage/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-natural-sage/50';
  return <div data-ui-preview={mode || undefined} className="min-h-screen bg-natural-bg text-natural-dark flex flex-col font-sans"><header data-preview-header className="sticky top-0 z-40 border-b border-natural-border bg-natural-bg"><div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-8"><div className="flex h-14 items-center justify-between gap-3 md:h-20">
    <NavLink to="/" aria-label="Chapter — Read less. Learn more." className="flex min-w-0 shrink items-center gap-2 md:gap-3"><img src="/chapter-book-mark.svg" alt="" className="h-9 w-9 shrink-0 md:h-11 md:w-11" /><div className="min-w-0 leading-none"><span className="block font-sans text-[1.35rem] font-bold tracking-tight text-natural-dark md:text-[1.65rem]">chapter</span><span className="hidden pt-1 font-sans text-[9px] font-medium tracking-[0.08em] text-natural-stone md:block">Read less. Learn more.</span></div></NavLink>
    <nav className="hidden shrink-0 items-center gap-6 font-sans text-xs font-semibold uppercase tracking-widest md:flex" aria-label="Primary navigation"><NavLink to="/today" aria-label="Today" className={({ isActive }) => primaryLink(isActive)}><Sparkles className="h-3.5 w-3.5" /><span>Today</span></NavLink><NavLink to="/" end aria-label="Library" className={({ isActive }) => primaryLink(isActive)}><BookMarked className="h-3.5 w-3.5" /><span>Library</span></NavLink><NavLink to="/review" aria-label="Returns" className={({ isActive }) => primaryLink(isActive)}><Brain className="h-3.5 w-3.5" /><span>Returns</span></NavLink><NavLink to="/playbooks" aria-label="Playbooks" className={({ isActive }) => primaryLink(isActive)}><BookCopy className="h-3.5 w-3.5" /><span>Playbooks</span></NavLink></nav>
    <div className="hidden shrink-0 items-center gap-2 md:flex"><button onClick={() => setJourneyOpen(true)} aria-label="Open reading journey" title="Your Journey" aria-expanded={journeyOpen} aria-controls="journey-menu" className="flex h-8 w-8 items-center justify-center rounded-full border border-natural-border bg-natural-cream text-natural-stone outline-none hover:text-natural-dark focus-visible:ring-2 focus-visible:ring-natural-sage/50"><Map className="h-3.5 w-3.5" /></button><ReadingRhythmChip rhythm={rhythm} /><div className="relative"><button ref={accountTriggerRef} type="button" onClick={() => setAccountMenuOpen((open) => !open)} aria-label="Open account menu" aria-haspopup="menu" aria-expanded={accountMenuOpen} aria-controls="desktop-account-menu" className="flex min-h-11 items-center gap-2 rounded-full border border-natural-border bg-natural-cream px-2 outline-none hover:border-natural-sage/50 focus-visible:ring-2 focus-visible:ring-natural-sage/50"><Avatar user={user} /><span className="hidden max-w-[96px] truncate text-xs font-medium text-natural-dark lg:inline">{user?.displayName}</span><ChevronDown className={`h-3.5 w-3.5 text-natural-stone transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} /></button><PreviewSurfacePresence active={preview} open={accountMenuOpen} family="menu">{accountMenuOpen && <div ref={accountMenuRef} id="desktop-account-menu" role="menu" aria-label="Account menu" className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-72 rounded-2xl border border-natural-border bg-natural-cream p-2 shadow-xl"><div className="flex items-center gap-3 px-3 py-3"><Avatar user={user} /><div className="min-w-0"><p className="truncate text-sm font-bold text-natural-dark">{user?.displayName || 'Your profile'}</p><p className="truncate text-xs text-natural-stone">@{user?.username}</p></div></div><div className="border-t border-natural-border pt-1"><NavLink role="menuitem" to="/profile" onClick={() => closeAccountMenu()} className={desktopMenuItem}><UserRound className="h-4 w-4 text-natural-stone" />Profile</NavLink><NavLink role="menuitem" to="/streaks" onClick={() => closeAccountMenu()} className={desktopMenuItem}><CircleHelp className={`h-4 w-4 ${rhythmPresentation.menu.icon}`} /><span className="flex-1">Reading rhythm</span><span className={`text-xs ${rhythmPresentation.menu.value}`}>{rhythm?.current_streak ? `${rhythm.current_streak} days` : 'View'}</span></NavLink><NavLink role="menuitem" aria-label="Help" to="/help" onClick={() => closeAccountMenu()} className={desktopMenuItem}><CircleHelp className="h-4 w-4 text-natural-stone" />Help</NavLink><NavLink role="menuitem" to="/feedback" onClick={() => closeAccountMenu()} className={desktopMenuItem}><MessageSquare className="h-4 w-4 text-natural-stone" />Send feedback</NavLink><NavLink role="menuitem" to="/account" onClick={() => closeAccountMenu()} className={desktopMenuItem}><Settings2 className="h-4 w-4 text-natural-stone" />Telegram settings</NavLink><button role="menuitem" type="button" onClick={toggleDark} className={desktopMenuItem}>{isDark ? <Sun className="h-4 w-4 text-natural-clay" /> : <Moon className="h-4 w-4 text-natural-stone" />}Appearance · {isDark ? 'Light' : 'Dark'}</button></div><div className="mt-1 border-t border-natural-border pt-1"><NavLink role="menuitem" to="/pricing" onClick={() => closeAccountMenu()} className={desktopMenuItem}><CreditCard className="h-4 w-4 text-natural-stone" />Plan & membership</NavLink><button role="menuitem" type="button" onClick={() => void logout()} className={`${desktopMenuItem} text-natural-clay`}><LogOut className="h-4 w-4" />Sign out</button></div></div>}</PreviewSurfacePresence></div></div>
    <button ref={mobileMenuTriggerRef} onClick={() => setMobileMenuOpen((open) => !open)} aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileMenuOpen} aria-controls="mobile-account-menu" className="flex h-10 w-10 items-center justify-center rounded-full border border-natural-border bg-natural-cream text-natural-stone outline-none focus-visible:ring-2 focus-visible:ring-natural-sage/50 md:hidden">{mobileMenuOpen ? <X className="h-5 w-5" /> : <MoreHorizontal className="h-5 w-5" />}</button>
  </div><nav className="flex h-11 items-stretch justify-around border-t border-natural-border font-sans text-[10px] font-bold uppercase tracking-[0.12em] md:hidden" aria-label="Primary navigation"><NavLink to="/today" onClick={() => setMobileMenuOpen(false)} className={({ isActive }) => `flex flex-1 items-center justify-center gap-1.5 ${isActive ? 'border-b-2 border-natural-dark text-natural-dark' : 'text-natural-stone'}`}><Sparkles className="h-3.5 w-3.5" />Today</NavLink><NavLink to="/" end onClick={() => setMobileMenuOpen(false)} className={({ isActive }) => `flex flex-1 items-center justify-center gap-1.5 ${isActive ? 'border-b-2 border-natural-dark text-natural-dark' : 'text-natural-stone'}`}><BookMarked className="h-3.5 w-3.5" />Library</NavLink><NavLink to="/playbooks" onClick={() => setMobileMenuOpen(false)} className={({ isActive }) => `flex flex-1 items-center justify-center gap-1 ${isActive ? 'border-b-2 border-natural-dark text-natural-dark' : 'text-natural-stone'}`}><BookCopy className="h-3.5 w-3.5" />Playbooks</NavLink><NavLink to="/review" onClick={() => setMobileMenuOpen(false)} className={({ isActive }) => `flex flex-1 items-center justify-center gap-1 ${isActive ? 'border-b-2 border-natural-dark text-natural-dark' : 'text-natural-stone'}`}><Brain className="h-3.5 w-3.5" />Returns</NavLink></nav>
  <PreviewSurfacePresence active={preview} open={mobileMenuOpen} family="menu">{(preview ? mobileMenuOpen : mobileMenuPresence.mounted) && <div ref={mobileMenuRef} id="mobile-account-menu" inert={!mobileMenuOpen} data-state={mobileMenuPresence.phase} aria-hidden={!mobileMenuOpen} className="motion-menu border-t border-natural-border py-2 md:hidden"><NavLink to="/profile" tabIndex={mobileMenuOpen ? 0 : -1} onClick={() => closeMobileMenu()} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-medium text-natural-dark"><Avatar user={user} /><span>Profile</span></NavLink><ReadingRhythmChip rhythm={rhythm} mobile onNavigate={() => closeMobileMenu()} /><NavLink to="/help" aria-label="Help" tabIndex={mobileMenuOpen ? 0 : -1} onClick={() => closeMobileMenu()} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-medium text-natural-dark"><CircleHelp className="h-4 w-4 text-natural-stone" />Help</NavLink><NavLink to="/feedback" tabIndex={mobileMenuOpen ? 0 : -1} onClick={() => closeMobileMenu()} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-medium text-natural-dark"><MessageSquare className="h-4 w-4 text-natural-stone" />Send feedback</NavLink><NavLink to="/account" tabIndex={mobileMenuOpen ? 0 : -1} onClick={() => closeMobileMenu()} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-medium text-natural-dark"><Settings2 className="h-4 w-4 text-natural-stone" />Telegram settings</NavLink><button tabIndex={mobileMenuOpen ? 0 : -1} onClick={toggleDark} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-sm font-medium text-natural-dark">{isDark ? <Sun className="h-4 w-4 text-natural-clay" /> : <Moon className="h-4 w-4 text-natural-stone" />}Appearance · {isDark ? 'Light' : 'Dark'}</button><div className="my-1 border-t border-natural-border"/><NavLink to="/pricing" tabIndex={mobileMenuOpen ? 0 : -1} onClick={() => closeMobileMenu()} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm font-medium text-natural-dark"><CreditCard className="h-4 w-4 text-natural-stone" />Plan & membership</NavLink><button tabIndex={mobileMenuOpen ? 0 : -1} onClick={() => void logout()} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-sm font-medium text-natural-clay"><LogOut className="h-4 w-4" />Sign out</button></div>}</PreviewSurfacePresence>
  </div></header><JourneyDrawer open={journeyOpen} onClose={() => setJourneyOpen(false)} /><main ref={contentRef} className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-8 lg:px-8"><PreviewRouteTransition mode={mode} active={preview} pathname={location.pathname} presentation={presentation}><div key={location.pathname} className="route-content"><Outlet /></div></PreviewRouteTransition></main></div>;
}
