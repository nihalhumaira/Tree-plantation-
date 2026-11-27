import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { InspectionCondition, Language, ProjectStatus } from '../types';
import {
  conditionToLang,
  dateToLang,
  formatNumberForLang,
  formatPhoneForLang,
  locToBn,
  locToEn,
  padNumberForLang,
  speciesToLang,
  stageToLang,
  textToLang,
} from '../lib/translations';

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (en: string, bn: string) => string;
  num: (value: number) => string;
  padNum: (value: number, digits?: number) => string;
  phoneText: (phone: string) => string;
  loc: (place: string) => string;
  speciesName: (species: string) => string;
  dateText: (date: string) => string;
  statusText: (status: ProjectStatus) => string;
  stageText: (stage: string) => string;
  conditionText: (condition: InspectionCondition) => string;
  txt: (text: string) => string;
}

const STORAGE_KEY = 'sobuj_lang';

function getInitialLang(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'bn' || stored === 'en') return stored;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(getInitialLang);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'bn' : 'en');
  }, [lang, setLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang,
      t: (en, bn) => (lang === 'bn' ? bn : en),
      num: (val) => formatNumberForLang(val, lang),
      padNum: (val, digits = 2) => padNumberForLang(val, digits, lang),
      phoneText: (phone) => formatPhoneForLang(phone, lang),
      loc: (place) => (lang === 'bn' ? locToBn(place) : locToEn(place)),
      speciesName: (species) => speciesToLang(species, lang),
      dateText: (date) => dateToLang(date, lang),
      statusText: (status) =>
        lang === 'bn'
          ? status === 'completed'
            ? 'সম্পন্ন'
            : status === 'ongoing'
            ? 'চলমান'
            : 'পরিকল্পিত'
          : status === 'completed'
          ? 'Completed'
          : status === 'ongoing'
          ? 'Ongoing'
          : 'Planned',
      stageText: (stage) => stageToLang(stage, lang),
      conditionText: (condition) => conditionToLang(condition, lang),
      txt: (text) => textToLang(text, lang),
    }),
    [lang, setLang, toggleLang]
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let isBn = false;
      try {
        isBn = localStorage.getItem(STORAGE_KEY) === 'bn';
      } catch {
        isBn = false;
      }
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 text-center text-foreground">
          <h1 className="font-display text-2xl font-bold text-foreground">
            {isBn ? 'কিছু ভুল হয়েছে' : 'Something went wrong'}
          </h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            {isBn
              ? 'দুঃখিত, পেজটি লোড করা যায়নি। অনুগ্রহ করে পুনরায় লোড করুন।'
              : "Sorry, we couldn't load this page. Please try reloading."}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 cursor-pointer"
          >
            {isBn ? 'পুনরায় লোড করুন' : 'Reload Page'}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
