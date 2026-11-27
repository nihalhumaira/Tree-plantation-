import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Images,
  MapPin,
  RefreshCw,
  Search,
  Sprout,
  Trees,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  formatIsoToDisplayDate,
  locToBn,
  locToEn,
  speciesToLang,
  toEnDigits,
  toIsoDate,
} from '../lib/translations';
import { treeTrackerStatusLabel } from '../lib/treeTracker';
import type {
  PageId,
  TrackedTree,
  TrackerFilterState,
  TreeTrackerStatus,
} from '../types';
import { AppShell } from './AppShell';
import { Dialog, DialogContent, DialogTitle } from './Dialog';
import { resolvePhotoUrl } from './ProjectDetailsView';

const DEFAULT_RECORD_LIMIT = 60;

interface TreeTrackerViewProps {
  trees: TrackedTree[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNavigate: (page: PageId) => void;
  onBack?: () => void;
  filters?: TrackerFilterState;
  onFiltersChange?: (updater: (prev: TrackerFilterState) => TrackerFilterState) => void;
  selectedTreeId?: string | null;
  onSelectTreeId?: (id: string | null) => void;
}

function statusBadgeClass(status: TreeTrackerStatus): string {
  if (status === 'alive_verified') {
    return 'border-primary/30 bg-secondary text-primary';
  }
  if (status === 'need_care') {
    return 'border-amber-600/35 bg-amber-50 text-amber-800';
  }
  return 'border-border bg-muted text-foreground/80';
}

function normalizeSearchToken(val: string): string {
  return toEnDigits(val ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase();
}

export function TreeTrackerView({
  trees,
  loading,
  refreshing,
  error,
  onRefresh,
  onNavigate,
  onBack,
  filters: controlledFilters,
  onFiltersChange,
  selectedTreeId: controlledTreeId,
  onSelectTreeId,
}: TreeTrackerViewProps) {
  const { lang, t, num, loc, speciesName, dateText, txt } = useLanguage();

  const [internalFilters, setInternalFilters] = useState<TrackerFilterState>({
    searchQuery: '',
    dateInput: '',
    appliedDate: '',
    statusFilter: 'all',
    showAllMatches: false,
  });
  const [internalTreeId, setInternalTreeId] = useState<string | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  const filters = controlledFilters ?? internalFilters;
  const updateFilters = (patch: Partial<TrackerFilterState>) => {
    if (onFiltersChange) {
      onFiltersChange((prev) => ({ ...prev, ...patch }));
    } else {
      setInternalFilters((prev) => ({ ...prev, ...patch }));
    }
  };

  const searchQuery = filters.searchQuery;
  const dateInput = filters.dateInput;
  const appliedDate = filters.appliedDate;
  const statusFilter = filters.statusFilter;
  const showAllMatches = filters.showAllMatches;

  const setSearchQuery = (val: string) => updateFilters({ searchQuery: val });
  const setShowAllMatches = (val: boolean | ((prev: boolean) => boolean)) => {
    if (onFiltersChange) {
      onFiltersChange((prev) => ({
        ...prev,
        showAllMatches: typeof val === 'function' ? val(prev.showAllMatches) : val,
      }));
    } else {
      setInternalFilters((prev) => ({
        ...prev,
        showAllMatches: typeof val === 'function' ? val(prev.showAllMatches) : val,
      }));
    }
  };

  const isTreeControlled = onSelectTreeId !== undefined;
  const activeTreeId = isTreeControlled ? controlledTreeId ?? null : internalTreeId;
  const selectedTree = useMemo(
    () => (activeTreeId ? trees.find((tr) => tr.id === activeTreeId) ?? null : null),
    [activeTreeId, trees]
  );

  const setSelectedTreeId = (id: string | null) => {
    if (isTreeControlled) {
      onSelectTreeId(id);
    } else {
      setInternalTreeId(id);
    }
  };

  const availablePlantingIsoDates = useMemo(() => {
    const map = new Map<string, string>();
    for (const tr of trees) {
      const iso = toIsoDate(tr.plantingDate);
      if (iso && !map.has(iso)) {
        map.set(iso, tr.plantingDate);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [trees]);

  const filteredTrees = useMemo(() => {
    const q = normalizeSearchToken(searchQuery);
    const targetIso = appliedDate ? toIsoDate(appliedDate) || appliedDate.trim() : '';

    return trees.filter((tr) => {
      if (statusFilter !== 'all' && tr.status !== statusFilter) {
        return false;
      }

      if (targetIso) {
        const treeIso = toIsoDate(tr.plantingDate);
        const matchesExactIso = treeIso === targetIso;
        const matchesText =
          normalizeSearchToken(tr.plantingDate).includes(normalizeSearchToken(targetIso));
        if (!matchesExactIso && !matchesText) {
          return false;
        }
      }

      if (!q) return true;

      const searchableValues = [
        tr.id,
        tr.species,
        speciesToLang(tr.species, 'en'),
        speciesToLang(tr.species, 'bn'),
        tr.unionOrWard,
        locToEn(tr.unionOrWard),
        locToBn(tr.unionOrWard),
        tr.village,
        locToEn(tr.village),
        locToBn(tr.village),
        tr.upazila,
        locToEn(tr.upazila),
        locToBn(tr.upazila),
        tr.districtKey,
        tr.districtBn,
        locToEn(tr.districtKey),
        locToBn(tr.districtKey),
        tr.plantingDate,
        dateText(tr.plantingDate),
        toIsoDate(tr.plantingDate),
      ];

      return searchableValues.some((v) =>
        normalizeSearchToken(v).includes(q)
      );
    });
  }, [trees, searchQuery, appliedDate, statusFilter, dateText]);

  const stats = useMemo(() => {
    let aliveAtLastCheck = 0;
    let needCare = 0;
    for (const tr of filteredTrees) {
      if (tr.status === 'alive_verified') aliveAtLastCheck += 1;
      else if (tr.status === 'need_care') needCare += 1;
    }
    return {
      registered: filteredTrees.length,
      aliveAtLastCheck,
      needCare,
    };
  }, [filteredTrees]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || appliedDate || statusFilter !== 'all'
  );

  const visibleTrees = useMemo(() => {
    if (showAllMatches) return filteredTrees;
    return filteredTrees.slice(0, DEFAULT_RECORD_LIMIT);
  }, [filteredTrees, showAllMatches]);

  const handleSearchByDate = (e?: React.FormEvent) => {
    e?.preventDefault();
    updateFilters({
      appliedDate: dateInput.trim(),
      showAllMatches: false,
    });
  };

  const handleClearFilters = () => {
    updateFilters({
      searchQuery: '',
      dateInput: '',
      appliedDate: '',
      statusFilter: 'all',
      showAllMatches: false,
    });
  };

  const handleRefresh = async () => {
    try {
      await onRefresh();
    } catch {
      // error state is managed by useFirestoreData
    }
  };

  const openTreeDetails = (tree: TrackedTree) => {
    setSelectedTreeId(tree.id);
    setActivePhotoIndex(0);
  };

  const closeTreeDetails = () => {
    if (onBack && activeTreeId) {
      onBack();
    } else {
      setSelectedTreeId(null);
    }
  };

  const crumbs = [
    { label: t('Bangladesh', 'বাংলাদেশ'), onClick: () => onNavigate('map') },
    { label: t('Tree Tracker', 'গাছ ট্র্যাকার') },
  ];

  const selectedTreePhotos = useMemo(() => {
    if (!selectedTree) return [];
    const list =
      selectedTree.photoUrls && selectedTree.photoUrls.length > 0
        ? selectedTree.photoUrls
        : ['preset:0'];
    return list.map((p, idx) => resolvePhotoUrl(p, idx));
  }, [selectedTree]);

  return (
    <AppShell
      crumbs={crumbs}
      currentPage="tracker"
      onNavigate={onNavigate}
      onNavigateHome={() => onNavigate('map')}
      fullScroll
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-primary cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('Back', 'ফিরে যান')}</span>
          </button>
        )}
        <header className="flex flex-col justify-between gap-4 border-b border-border/80 pb-6 sm:flex-row sm:items-end">
          <div>
            <div className="text-[11px] font-semibold tracking-widest text-primary uppercase">
              {t('Individual Tree Registry', 'একক গাছ নিবন্ধন ও পর্যবেক্ষণ')}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              {t('Tree Tracker', 'গাছ ট্র্যাকার')}
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs text-muted-foreground sm:text-sm">
              {t(
                'Search registered trees by Tree ID, species, union/ward, area, or planting date and inspect verified field check records.',
                'গাছের আইডি, প্রজাতি, ইউনিয়ন/ওয়ার্ড, এলাকা বা রোপণের তারিখ দিয়ে নিবন্ধিত গাছ খুঁজুন এবং মাঠ পর্যায়ের যাচাই তথ্য দেখুন।'
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || loading}
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-60 sm:self-auto cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-primary ${refreshing ? 'animate-spin' : ''}`}
            />
            <span>
              {refreshing
                ? t('Refreshing...', 'রিফ্রেশ হচ্ছে...')
                : t('Refresh Data', 'তথ্য রিফ্রেশ করুন')}
            </span>
          </button>
        </header>

        <dl className="grid grid-cols-1 gap-y-4 border-b border-border/80 py-5 sm:grid-cols-3 sm:gap-y-0 sm:divide-x sm:divide-border/60">
          <div className="min-w-0 sm:pr-6">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              <Trees className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>{t('Registered Trees', 'নিবন্ধিত গাছ')}</span>
            </dt>
            <dd className="mt-1 whitespace-nowrap font-num text-2xl font-bold leading-tight text-foreground sm:text-3xl">
              {num(stats.registered)}
            </dd>
          </div>

          <div className="min-w-0 border-t border-border/50 pt-3 sm:border-t-0 sm:px-6 sm:pt-0">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>{t('Alive at Last Check', 'সর্বশেষ যাচাইয়ে জীবিত')}</span>
            </dt>
            <dd className="mt-1 whitespace-nowrap font-num text-2xl font-bold leading-tight text-primary sm:text-3xl">
              {num(stats.aliveAtLastCheck)}
            </dd>
          </div>

          <div className="min-w-0 border-t border-border/50 pt-3 sm:border-t-0 sm:pl-6 sm:pt-0">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>{t('Need Care', 'পরিচর্যা প্রয়োজন')}</span>
            </dt>
            <dd className="mt-1 whitespace-nowrap font-num text-2xl font-bold leading-tight text-amber-700 sm:text-3xl">
              {num(stats.needCare)}
            </dd>
          </div>
        </dl>

        <section
          aria-labelledby="find-a-tree-heading"
          className="border-b border-border/70 py-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="find-a-tree-heading"
              className="font-display text-lg font-bold text-foreground sm:text-xl"
            >
              {t('Find a Tree', 'গাছ খুঁজুন')}
            </h2>
            <span className="text-xs text-muted-foreground">
              {t(
                'Search by Tree ID, species, union/ward, general area, or planting date',
                'গাছের আইডি, প্রজাতি, ইউনিয়ন/ওয়ার্ড, এলাকা বা রোপণের তারিখ দিয়ে খুঁজুন'
              )}
            </span>
          </div>

          <form onSubmit={handleSearchByDate} className="mt-3.5 flex flex-col gap-3">
            <div className="relative flex items-center border border-border bg-card">
              <Search className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowAllMatches(false);
                }}
                aria-label={t('Find a tree search input', 'গাছ অনুসন্ধান বক্স')}
                placeholder={t(
                  'Search by Tree ID, species, union/ward, general area, or planting date...',
                  'গাছের আইডি, প্রজাতি, ইউনিয়ন/ওয়ার্ড, এলাকা বা রোপণের তারিখ লিখুন...'
                )}
                className="w-full bg-transparent px-3 py-2.5 pr-9 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('Clear search text', 'সার্চ মুছুন')}
                  className="mr-2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2 border border-border bg-card px-2.5 py-1.5">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <label
                    htmlFor="tree-planting-date-filter"
                    className="text-xs font-medium text-muted-foreground whitespace-nowrap"
                  >
                    {t('Planting Date:', 'রোপণের তারিখ:')}
                  </label>
                  <input
                    id="tree-planting-date-filter"
                    type="date"
                    list="tree-planting-dates-list"
                    value={dateInput}
                    onChange={(e) => {
                      const next = e.target.value;
                      updateFilters({
                        dateInput: next,
                        appliedDate: next,
                        showAllMatches: false,
                      });
                    }}
                    className="min-w-[136px] bg-transparent font-num text-xs font-medium text-foreground outline-none cursor-pointer"
                  />
                  <datalist id="tree-planting-dates-list">
                    {availablePlantingIsoDates.map(([iso]) => (
                      <option key={iso} value={iso} />
                    ))}
                  </datalist>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{t('Search by Date', 'তারিখ দিয়ে খুঁজুন')}</span>
                </button>

                <div className="flex items-center gap-2 border border-border bg-card px-2.5 py-1.5">
                  <Filter className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      updateFilters({
                        statusFilter: e.target.value as 'all' | TreeTrackerStatus,
                        showAllMatches: false,
                      });
                    }}
                    aria-label={t('Filter by tree status', 'গাছের অবস্থা অনুযায়ী ফিল্টার')}
                    className="bg-transparent text-xs font-medium text-foreground outline-none cursor-pointer"
                  >
                    <option value="all">{t('All Statuses', 'সব অবস্থা')}</option>
                    <option value="alive_verified">
                      {treeTrackerStatusLabel('alive_verified', lang)}
                    </option>
                    <option value="planted_pending">
                      {treeTrackerStatusLabel('planted_pending', lang)}
                    </option>
                    <option value="need_care">
                      {treeTrackerStatusLabel('need_care', lang)}
                    </option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  disabled={!hasActiveFilters && !dateInput}
                  className="inline-flex items-center gap-1.5 border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t('Clear Filters', 'ফিল্টার মুছুন')}</span>
                </button>
              </div>
            </div>

            {appliedDate && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{t('Filtered by planting date:', 'রোপণের তারিখ ফিল্টার:')}</span>
                <span className="font-num font-semibold text-primary">
                  {dateText(formatIsoToDisplayDate(appliedDate))}
                </span>
              </div>
            )}
          </form>
        </section>

        {error && (
          <div
            role="alert"
            className="mt-5 flex flex-col justify-between gap-3 border-l-2 border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  {t(
                    'Unable to load the latest tree records.',
                    'সর্বশেষ গাছের রেকর্ড লোড করা যায়নি।'
                  )}
                </p>
                <p className="mt-0.5 text-xs opacity-90">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="shrink-0 self-start border border-destructive/40 bg-background px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 sm:self-auto cursor-pointer"
            >
              {t('Try Again', 'আবার চেষ্টা করুন')}
            </button>
          </div>
        )}

        <section className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-semibold uppercase tracking-wider text-foreground">
              {t('Tree Records', 'গাছের রেকর্ডসমূহ')}
            </span>
            <span className="font-num">
              {t(
                `Showing ${num(visibleTrees.length)} of ${num(filteredTrees.length)} records`,
                `${num(filteredTrees.length)}টি রেকর্ডের মধ্যে ${num(visibleTrees.length)}টি প্রদর্শিত হচ্ছে`
              )}
            </span>
          </div>

          {loading && trees.length === 0 ? (
            <div className="flex flex-col items-center justify-center border-y border-border/60 py-16 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="mt-3 text-sm text-muted-foreground">
                {t('Loading tree records...', 'গাছের রেকর্ড লোড হচ্ছে...')}
              </p>
            </div>
          ) : visibleTrees.length === 0 ? (
            <div className="border-y border-border/60 py-14 text-center">
              <Sprout className="mx-auto h-7 w-7 text-muted-foreground/70" />
              <p className="mt-3 text-sm font-medium text-foreground">
                {t(
                  'No tree records match your search or selected filters.',
                  'আপনার সার্চ বা নির্বাচিত ফিল্টারের সাথে কোনো গাছের রেকর্ড পাওয়া যায়নি।'
                )}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  'Try clearing filters or searching by another Tree ID, species, area, or planting date.',
                  'ফিল্টার মুছে ফেলুন অথবা অন্য গাছের আইডি, প্রজাতি, এলাকা বা রোপণের তারিখ দিয়ে চেষ্টা করুন।'
                )}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-4 inline-flex items-center gap-1.5 border border-primary/40 bg-secondary px-4 py-2 text-xs font-semibold text-primary hover:bg-secondary/80 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t('Clear Filters', 'ফিল্টার মুছুন')}</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleTrees.map((tree, idx) => {
                  const photoSrc = resolvePhotoUrl(tree.photoUrls[0], idx);
                  const areaText = `${loc(tree.village)}, ${loc(tree.unionOrWard)} · ${loc(tree.upazila)}, ${loc(tree.districtKey)}`;
                  const checkedText =
                    tree.status !== 'planted_pending' && tree.lastCheckedDate
                      ? dateText(tree.lastCheckedDate)
                      : t('Follow-up pending', 'ফলো-আপ বাকি');

                  return (
                    <article
                      key={tree.id}
                      className="flex flex-col justify-between overflow-hidden rounded-lg border border-border/80 bg-card transition-colors hover:border-primary/45"
                    >
                      <div>
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
                          <img
                            src={photoSrc}
                            alt={`${speciesName(tree.species)} — ${tree.id}`}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="p-4">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                                tree.status
                              )}`}
                            >
                              {treeTrackerStatusLabel(tree.status, lang)}
                            </span>
                            <span className="shrink-0 font-num text-[11px] text-muted-foreground">
                              {dateText(tree.plantingDate)}
                            </span>
                          </div>

                          <h3 className="mt-2.5 font-display text-lg font-bold text-foreground">
                            {speciesName(tree.species)}
                          </h3>

                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <span>{t('Tree ID:', 'গাছ আইডি:')}</span>{' '}
                            <span className="font-mono font-medium text-foreground/85 break-all">
                              {tree.id}
                            </span>
                          </p>

                          <div className="mt-3 flex items-start gap-1.5 text-xs text-foreground/85">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                            <span className="leading-snug">{areaText}</span>
                          </div>

                          <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                            <span>
                              {t('Last checked:', 'সর্বশেষ যাচাই:')}{' '}
                              <strong className="font-num font-medium text-foreground">
                                {checkedText}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openTreeDetails(tree)}
                        className="w-full border-t border-border/70 bg-secondary/45 px-4 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground cursor-pointer"
                      >
                        {t('View Tree Record', 'গাছের বিবরণ দেখুন')}
                      </button>
                    </article>
                  );
                })}
              </div>

              {filteredTrees.length > DEFAULT_RECORD_LIMIT && (
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAllMatches((v) => !v)}
                    className="border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                  >
                    {showAllMatches
                      ? t(
                          `Show Latest ${num(DEFAULT_RECORD_LIMIT)} Records`,
                          `সর্বশেষ ${num(DEFAULT_RECORD_LIMIT)}টি রেকর্ড দেখুন`
                        )
                      : t(
                          `Show All ${num(filteredTrees.length)} Matching Records`,
                          `মিল থাকা সব ${num(filteredTrees.length)}টি রেকর্ড দেখুন`
                        )}
                  </button>
                </div>
              )}
            </>
          )}

          <p className="mt-6 border-t border-border/70 pt-4 text-xs leading-relaxed text-muted-foreground">
            {t(
              `Note: Showing the latest ${num(DEFAULT_RECORD_LIMIT)} updated tree records by default (${num(trees.length)} registered records in total). Use the planting date filter, status dropdown, or search box above to look up earlier plantings or specific trees.`,
              `বিঃদ্রঃ ডিফল্টভাবে সর্বশেষ আপডেট হওয়া ${num(DEFAULT_RECORD_LIMIT)}টি গাছের রেকর্ড প্রদর্শিত হচ্ছে (মোট নিবন্ধিত রেকর্ড ${num(trees.length)}টি)। পূর্বের রোপণ বা নির্দিষ্ট গাছের তথ্য খুঁজতে উপরের তারিখ ফিল্টার, অবস্থা ড্রপডাউন বা সার্চ বক্স ব্যবহার করুন।`
            )}
          </p>
        </section>
      </div>

      <Dialog
        open={selectedTree !== null}
        onOpenChange={(open) => !open && closeTreeDetails()}
      >
        <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
          {selectedTree && (
            <div>
              <button
                type="button"
                onClick={closeTreeDetails}
                className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-primary cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t('Back to Search Results', 'অনুসন্ধানের ফলাফলে ফিরুন')}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2 pr-8">
                <span
                  className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                    selectedTree.status
                  )}`}
                >
                  {treeTrackerStatusLabel(selectedTree.status, lang)}
                </span>
                <span className="font-mono text-xs text-muted-foreground break-all">
                  {selectedTree.id}
                </span>
              </div>

              <DialogTitle className="mt-2 font-display text-2xl font-bold text-foreground">
                {speciesName(selectedTree.species)}
              </DialogTitle>

              {selectedTreePhotos.length > 0 && (
                <div className="mt-4">
                  <div className="flex items-center gap-1.5 pb-2 text-xs font-semibold text-foreground">
                    <Images className="h-3.5 w-3.5 text-primary" />
                    <span>
                      {t('Available Photographs', 'সংরক্ষিত আলোকচিত্র')}{' '}
                      <span className="font-num">({num(selectedTreePhotos.length)})</span>
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-muted">
                    <img
                      src={
                        selectedTreePhotos[
                          Math.min(activePhotoIndex, selectedTreePhotos.length - 1)
                        ]
                      }
                      alt={`${speciesName(selectedTree.species)} — ${selectedTree.id}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {selectedTreePhotos.length > 1 && (
                    <div className="mt-2 flex items-center gap-2 overflow-x-auto py-1">
                      {selectedTreePhotos.map((src, idx) => (
                        <button
                          key={`${src}-${idx}`}
                          type="button"
                          onClick={() => setActivePhotoIndex(idx)}
                          aria-label={`${t('Photo', 'ছবি')} ${num(idx + 1)}`}
                          className={`h-12 w-16 shrink-0 overflow-hidden rounded border-2 cursor-pointer ${
                            idx === activePhotoIndex
                              ? 'border-primary opacity-100'
                              : 'border-transparent opacity-60 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={src}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <dl className="mt-5 divide-y divide-border/60 border-y border-border/70 text-sm">
                <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {t('Tree ID', 'গাছের আইডি')}
                  </dt>
                  <dd className="font-mono text-xs font-semibold text-foreground break-all sm:col-span-2">
                    {selectedTree.id}
                  </dd>
                </div>

                <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {t('Species', 'প্রজাতি')}
                  </dt>
                  <dd className="font-semibold text-foreground sm:col-span-2">
                    {speciesName(selectedTree.species)}
                  </dd>
                </div>

                <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {t('Planting Date', 'রোপণের তারিখ')}
                  </dt>
                  <dd className="font-num font-medium text-foreground sm:col-span-2">
                    {dateText(selectedTree.plantingDate)}
                  </dd>
                </div>

                <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {t('Location', 'অবস্থান')}
                  </dt>
                  <dd className="font-medium text-foreground sm:col-span-2">
                    {loc(selectedTree.upazila)}, {loc(selectedTree.districtKey)}
                  </dd>
                </div>

                <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {t('Area', 'এলাকা')}
                  </dt>
                  <dd className="font-medium text-foreground sm:col-span-2">
                    {loc(selectedTree.village)}, {loc(selectedTree.unionOrWard)}
                  </dd>
                </div>

                <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {t('Current Status', 'বর্তমান অবস্থা')}
                  </dt>
                  <dd className="font-semibold text-foreground sm:col-span-2">
                    {treeTrackerStatusLabel(selectedTree.status, lang)}
                  </dd>
                </div>

                {selectedTree.status !== 'planted_pending' &&
                  selectedTree.lastCheckedDate && (
                    <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                      <dt className="text-xs font-medium text-muted-foreground">
                        {t('Last Verification Date', 'সর্বশেষ যাচাইয়ের তারিখ')}
                      </dt>
                      <dd className="font-num font-medium text-foreground sm:col-span-2">
                        {dateText(selectedTree.lastCheckedDate)}
                      </dd>
                    </div>
                  )}

                {(selectedTree.companyNameEn || selectedTree.companyName) && (
                  <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                    <dt className="text-xs font-medium text-muted-foreground">
                      {t('Sponsor Organization', 'স্পনসর কোম্পানি')}
                    </dt>
                    <dd className="font-semibold text-primary sm:col-span-2">
                      {txt(selectedTree.companyNameEn || selectedTree.companyName)}
                    </dd>
                  </div>
                )}

                {selectedTree.notes && (
                  <div className="grid gap-1 py-2.5 sm:grid-cols-3 sm:gap-4">
                    <dt className="text-xs font-medium text-muted-foreground">
                      {t('Field Notes', 'মাঠ পর্যায়ের নোট')}
                    </dt>
                    <dd className="text-xs leading-relaxed text-foreground/90 sm:col-span-2">
                      {txt(selectedTree.notes)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
