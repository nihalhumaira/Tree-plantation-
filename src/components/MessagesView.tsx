import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { LEADERSHIP_MESSAGES } from '../data/seedData';
import type { PageId } from '../types';
import { AppShell } from './AppShell';

interface MessagesViewProps {
  onBack: () => void;
  onNavigate: (page: PageId) => void;
}

export function MessagesView({ onBack, onNavigate }: MessagesViewProps) {
  const { lang, padNum, t } = useLanguage();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const current = LEADERSHIP_MESSAGES[selectedIdx] ?? LEADERSHIP_MESSAGES[0];
  const isBn = lang === 'bn';

  return (
    <AppShell
      crumbs={[
        { label: t('Bangladesh', 'বাংলাদেশ'), onClick: onBack },
        { label: t('Leadership', 'নেতৃত্ব') },
      ]}
      onNavigateHome={() => onNavigate('map')}
      onNavigate={onNavigate}
      currentPage="messages"
      fullScroll
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-10">
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-primary cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t('Back', 'ফিরে যান')}</span>
        </button>

        <div className="border-b border-border/70 pb-5">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            {t('Executive Leadership & Vision', 'নির্বাহী নেতৃত্ব ও রূপকল্প')}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-4xl">
            {t('Leadership Statements', 'নেতৃত্বের বার্তা')}
          </h1>
        </div>

        <div className="mt-6 grid items-start gap-8 lg:grid-cols-12 lg:gap-12">
          <aside className="min-w-0 lg:col-span-4 lg:border-r lg:border-border/70 lg:pr-8">
            <ul className="grid grid-cols-1 gap-2 border-b border-border/60 pb-4 sm:grid-cols-2 lg:grid-cols-1 lg:gap-0 lg:divide-y lg:divide-border/60 lg:border-b-0 lg:pb-0">
              {LEADERSHIP_MESSAGES.map((leader, idx) => {
                const active = idx === selectedIdx;
                return (
                  <li key={leader.name} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      aria-current={active ? 'true' : undefined}
                      className={`group flex w-full min-w-0 items-start justify-between gap-3 border-l-2 px-3 py-3 text-left transition-colors cursor-pointer lg:items-center lg:px-2.5 lg:py-4 ${
                        active
                          ? 'border-primary bg-secondary/60 text-foreground lg:bg-secondary/35'
                          : 'border-transparent text-muted-foreground hover:bg-secondary/25 hover:text-foreground'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3 lg:items-center">
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors ${
                            active
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-secondary text-secondary-foreground group-hover:bg-primary/15'
                          }`}
                        >
                          {leader.initials}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span
                            className={`block break-words text-sm font-semibold leading-snug ${
                              active ? 'text-primary' : 'text-foreground'
                            }`}
                          >
                            {isBn ? leader.nameBn : leader.name}
                          </span>
                          <span className="mt-0.5 block break-words text-xs leading-snug text-muted-foreground">
                            {isBn ? leader.roleBn : leader.role}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`w-6 shrink-0 text-right font-num text-xs font-bold ${
                          active ? 'text-primary' : 'text-muted-foreground/55'
                        }`}
                      >
                        {padNum(idx + 1, 2)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          <article
            key={selectedIdx}
            className="flex min-w-0 flex-col gap-6 lg:col-span-8"
          >
            <div className="pb-2">
              <span
                aria-hidden="true"
                className="block font-display text-5xl leading-none text-primary/40 select-none"
              >
                “
              </span>
              <blockquote className="mt-2 break-words font-display text-lg leading-relaxed text-foreground sm:text-xl lg:text-2xl lg:leading-relaxed">
                {isBn ? current.messageBn : current.message}
              </blockquote>
              <div className="mt-6 flex items-center gap-3 border-l-2 border-primary pl-4">
                <div className="min-w-0">
                  <div className="break-words font-display text-base font-bold text-foreground sm:text-lg">
                    {isBn ? current.nameBn : current.name}
                  </div>
                  <div className="break-words text-xs font-medium leading-snug text-muted-foreground">
                    {isBn ? current.roleBn : current.role}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-border/70 pt-6">
              <h2 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                {t(
                  'Strategic Priorities & Future Roadmap',
                  'কৌশলগত অগ্রাধিকার ও ভবিষ্যৎ পরিকল্পনা'
                )}
              </h2>
              <ul className="mt-4 grid grid-cols-1 border-t border-border/50 text-sm sm:grid-cols-2 sm:gap-x-8">
                {(isBn ? current.plansBn : current.plans).map((plan, idx) => (
                  <li
                    key={plan}
                    className="flex min-w-0 items-start gap-3 border-b border-border/50 py-3.5"
                  >
                    <span className="w-6 shrink-0 pt-0.5 font-num text-xs font-bold text-primary">
                      {padNum(idx + 1, 2)}
                    </span>
                    <span className="min-w-0 flex-1 break-words leading-relaxed text-foreground/90">
                      {plan}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      </div>
    </AppShell>
  );
}
