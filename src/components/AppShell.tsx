import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { FOUNDATION_INFO } from '../data/seedData';
import { useLanguage } from '../context/LanguageContext';
import type { Crumb, PageId } from '../types';

export function TreeLogo({
  className = 'h-4 w-4',
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12 22v-9" />
      <path d="M12 16l-3-2.5" />
      <path d="M12 14l3-2.5" />
      <path d="M12 2.5c-3.4 0-6.1 2.7-6.1 6 0 1 .2 1.9.6 2.7-1.6.9-2.7 2.6-2.7 4.5 0 2.8 2.3 5 5.2 5h6c2.9 0 5.2-2.2 5.2-5 0-1.9-1.1-3.6-2.7-4.5.4-.8.6-1.7.6-2.7 0-3.3-2.7-6-6.1-6Z" />
    </svg>
  );
}

interface AppShellProps {
  children: React.ReactNode;
  crumbs?: Crumb[];
  currentPage?: PageId;
  onNavigate?: (page: PageId) => void;
  onNavigateHome?: () => void;
  fullScroll?: boolean;
}

export function AppShell({
  children,
  crumbs = [],
  currentPage = 'map',
  onNavigate,
  onNavigateHome,
  fullScroll = false,
}: AppShellProps) {
  const { lang, setLang, t, phoneText } = useLanguage();

  const handleGoHome = () => {
    if (crumbs[0]?.onClick) {
      crumbs[0].onClick();
    } else if (onNavigateHome) {
      onNavigateHome();
    } else if (onNavigate) {
      onNavigate('map');
    }
  };

  const navItems: { id: PageId; label: string }[] = [
    { id: 'map', label: t('Map', 'মানচিত্র') },
    { id: 'sponsors', label: t('Sponsors', 'স্পনসরস') },
    { id: 'tracker', label: t('Tree Tracker', 'গাছ ট্র্যাকার') },
    { id: 'messages', label: t('Leadership', 'নেতৃত্ব') },
  ];

  const brandName = t(FOUNDATION_INFO.name, 'সবুজ আশা ফাউন্ডেশন');

  return (
    <div
      className={`flex flex-col bg-background text-foreground ${
        fullScroll ? 'min-h-dvh' : 'min-h-dvh lg:h-dvh lg:overflow-hidden'
      }`}
    >
      <header className="sticky top-0 z-30 shrink-0 border-b border-border/70 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-8 md:gap-6 md:py-3">
          <button
            onClick={handleGoHome}
            className="flex min-w-0 shrink items-center gap-2.5 text-left transition-opacity hover:opacity-85 cursor-pointer"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
              <TreeLogo className="h-4 w-4" />
            </span>
            <span className="truncate font-display text-sm font-bold tracking-tight text-foreground whitespace-nowrap sm:text-base lg:text-lg">
              {brandName}
            </span>
          </button>

          <nav
            aria-label={t('Main menu', 'মূল মেনু')}
            className="hidden md:flex items-center gap-8"
          >
            {navItems.map((item) => {
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() =>
                    item.id === 'map' ? handleGoHome() : onNavigate?.(item.id)
                  }
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-primary font-semibold after:absolute after:inset-x-0 after:-bottom-[13px] after:h-0.5 after:bg-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div
              role="group"
              aria-label={t('Switch language', 'ভাষা পরিবর্তন করুন')}
              className="inline-flex items-center divide-x divide-border/70 border border-border/80 text-[11px]"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2 py-1 font-semibold transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('bn')}
                aria-pressed={lang === 'bn'}
                className={`px-2 py-1 font-semibold transition-colors cursor-pointer ${
                  lang === 'bn'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                বাং
              </button>
            </div>

            <button
              onClick={() => onNavigate?.('admin')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer sm:px-3.5 sm:py-2 ${
                currentPage === 'admin'
                  ? 'bg-foreground text-background'
                  : 'border border-primary/40 bg-secondary/70 text-primary hover:bg-primary hover:text-primary-foreground'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {t('Admin Panel', 'অ্যাডমিন প্যানেল')}
              </span>
              <span className="sm:hidden">{t('Admin', 'অ্যাডমিন')}</span>
            </button>
          </div>
        </div>

        <nav
          aria-label={t('Mobile menu', 'মোবাইল মেনু')}
          className="grid grid-cols-4 divide-x divide-border/50 border-t border-border/50 md:hidden"
        >
          {navItems.map((item) => {
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() =>
                  item.id === 'map' ? handleGoHome() : onNavigate?.(item.id)
                }
                className={`px-1 py-2 text-center text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-secondary/50 font-semibold text-primary border-b-2 border-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {crumbs.length > 1 && (
        <div className="shrink-0 border-b border-border/50 bg-secondary/15">
          <nav
            aria-label={t('Breadcrumb', 'নেভিগেশন পথ')}
            className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-1.5 text-xs whitespace-nowrap sm:px-8"
          >
            {crumbs.map((crumb, idx) => {
              const isLast = idx === crumbs.length - 1;
              return (
                <span key={idx} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-muted-foreground/60">/</span>}
                  {isLast ? (
                    <span className="font-semibold text-foreground">{crumb.label}</span>
                  ) : (
                    <button
                      onClick={crumb.onClick}
                      className="px-1 py-0.5 text-muted-foreground transition-colors hover:text-primary hover:underline cursor-pointer"
                    >
                      {crumb.label}
                    </button>
                  )}
                </span>
              );
            })}
          </nav>
        </div>
      )}

      <main className={fullScroll ? 'flex-1' : 'min-h-0 flex-1'}>{children}</main>

      <footer className="shrink-0 border-t border-border/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-[11px] text-muted-foreground sm:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-num font-medium text-foreground/80">
              {t(`© 2026 ${FOUNDATION_INFO.name}`, '© ২০২৬ সবুজ আশা ফাউন্ডেশন')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-num">
              {t(FOUNDATION_INFO.reg, 'এনজিও ব্যুরো রেজি. নং ০০০০')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span>{FOUNDATION_INFO.email}</span>
            <span aria-hidden="true">·</span>
            <span className="font-num whitespace-nowrap">
              {phoneText(FOUNDATION_INFO.phone)}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
