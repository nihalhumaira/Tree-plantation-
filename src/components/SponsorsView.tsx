import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { parseDateUtc } from '../lib/translations';
import type { Company, PageId, SponsorFilterState, SponsorSortOrder, Sponsorship } from '../types';
import { AppShell } from './AppShell';
import { ProjectDetailsView } from './ProjectDetailsView';

type SponsorSort = SponsorSortOrder;

function sanitizeExternalUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

interface SponsorsViewProps {
  companies: Company[];
  sponsorships: Sponsorship[];
  initialSearch?: string;
  initialCompanyId?: string | null;
  selectedCompanyId?: string | null;
  onSelectCompanyId?: (id: string | null) => void;
  selectedProjectId?: string | null;
  onSelectProjectId?: (id: string | null) => void;
  filters?: SponsorFilterState;
  onFiltersChange?: (updater: (prev: SponsorFilterState) => SponsorFilterState) => void;
  onBack?: () => void;
  onNavigate: (page: PageId) => void;
}

export function SponsorsView({
  companies,
  sponsorships,
  initialSearch = '',
  initialCompanyId = null,
  selectedCompanyId: controlledCompanyId,
  onSelectCompanyId,
  selectedProjectId: controlledProjectId,
  onSelectProjectId,
  filters: controlledFilters,
  onFiltersChange,
  onBack,
  onNavigate,
}: SponsorsViewProps) {
  const { t, num, padNum, loc, speciesName, dateText, statusText, txt } = useLanguage();

  const [internalCompanyId, setInternalCompanyId] = useState<string | null>(
    initialCompanyId
  );
  const [internalProject, setInternalProject] = useState<Sponsorship | null>(null);
  const [internalFilters, setInternalFilters] = useState<SponsorFilterState>({
    companySearch: initialSearch,
    companyDateFilter: 'all',
    companySort: 'trees-desc',
    projectSearch: '',
    projectDateFilter: 'all',
    projectSort: 'date-desc',
  });

  const filters = controlledFilters ?? internalFilters;
  const updateFilters = (patch: Partial<SponsorFilterState>) => {
    if (onFiltersChange) {
      onFiltersChange((prev) => ({ ...prev, ...patch }));
    } else {
      setInternalFilters((prev) => ({ ...prev, ...patch }));
    }
  };

  const companySearch = filters.companySearch;
  const companyDateFilter = filters.companyDateFilter;
  const companySort = filters.companySort;
  const projectSearch = filters.projectSearch;
  const projectDateFilter = filters.projectDateFilter;
  const projectSort = filters.projectSort;

  const setCompanySearch = (val: string) => updateFilters({ companySearch: val });
  const setCompanyDateFilter = (val: string) => updateFilters({ companyDateFilter: val });
  const setCompanySort = (val: SponsorSort) => updateFilters({ companySort: val });
  const setProjectSearch = (val: string) => updateFilters({ projectSearch: val });
  const setProjectDateFilter = (val: string) => updateFilters({ projectDateFilter: val });
  const setProjectSort = (val: SponsorSort) => updateFilters({ projectSort: val });

  const isCompanyControlled = onSelectCompanyId !== undefined;
  const selectedCompanyId = isCompanyControlled
    ? controlledCompanyId ?? null
    : internalCompanyId;
  const selectCompany = (id: string | null) => {
    if (isCompanyControlled) {
      onSelectCompanyId(id);
    } else {
      setInternalCompanyId(id);
      if (!id) setInternalProject(null);
    }
  };

  const isProjectControlled = onSelectProjectId !== undefined;
  const selectedProject = isProjectControlled
    ? sponsorships.find((s) => s.id === controlledProjectId) ?? null
    : internalProject;
  const selectProject = (rec: Sponsorship | null) => {
    if (isProjectControlled) {
      onSelectProjectId(rec ? rec.id : null);
    } else {
      setInternalProject(rec);
    }
  };

  const companyGroups = useMemo(
    () =>
      companies.map((company) => {
        const records = sponsorships.filter((s) => s.companyId === company.id);
        const totalTrees = records.reduce((sum, s) => sum + s.treeCount, 0);
        const latestDate =
          records
            .map((r) => r.plantedDate)
            .sort((a, b) => parseDateUtc(b) - parseDateUtc(a))[0] ?? '';
        return { company, records, totalTrees, latestDate };
      }),
    [companies, sponsorships]
  );

  const allDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of sponsorships) {
      const d = s.plantedDate.trim();
      if (d) set.add(d);
    }
    return Array.from(set).sort((a, b) => parseDateUtc(b) - parseDateUtc(a));
  }, [sponsorships]);

  const filteredCompanies = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    return companyGroups
      .filter(({ company, records }) => {
        if (
          companyDateFilter !== 'all' &&
          !records.some((r) => r.plantedDate.trim() === companyDateFilter)
        ) {
          return false;
        }
        if (!q) return true;
        return (
          company.name.toLowerCase().includes(q) ||
          company.nameEn.toLowerCase().includes(q) ||
          txt(company.nameEn || company.name).toLowerCase().includes(q) ||
          company.sector.toLowerCase().includes(q) ||
          txt(company.sector).toLowerCase().includes(q) ||
          records.some(
            (r) =>
              loc(r.districtKey).toLowerCase().includes(q) ||
              loc(r.upazila).toLowerCase().includes(q) ||
              loc(r.village).toLowerCase().includes(q) ||
              r.species.some(
                (sp) =>
                  sp.toLowerCase().includes(q) ||
                  speciesName(sp).toLowerCase().includes(q)
              )
          )
        );
      })
      .sort((a, b) => {
        if (companySort === 'trees-desc') return b.totalTrees - a.totalTrees;
        if (companySort === 'trees-asc') return a.totalTrees - b.totalTrees;
        if (companySort === 'name-asc') {
          return txt(a.company.nameEn || a.company.name).localeCompare(
            txt(b.company.nameEn || b.company.name)
          );
        }
        return parseDateUtc(b.latestDate) - parseDateUtc(a.latestDate);
      });
  }, [
    companyGroups,
    companySearch,
    companyDateFilter,
    companySort,
    txt,
    loc,
    speciesName,
  ]);

  const activeGroup = selectedCompanyId
    ? companyGroups.find((g) => g.company.id === selectedCompanyId) ?? null
    : null;
  const activeCompanyTitle = activeGroup
    ? txt(activeGroup.company.nameEn || activeGroup.company.name)
    : '';

  const crumbs = [
    { label: t('Bangladesh', 'বাংলাদেশ'), onClick: () => onNavigate('map') },
    {
      label: t('Sponsors', 'স্পনসরস'),
      onClick: activeGroup
        ? () => {
            selectCompany(null);
            updateFilters({ projectSearch: '', projectDateFilter: 'all' });
          }
        : undefined,
    },
    ...(activeGroup
      ? [
          {
            label: activeCompanyTitle,
            onClick: selectedProject ? () => selectProject(null) : undefined,
          },
        ]
      : []),
    ...(selectedProject ? [{ label: loc(selectedProject.village) }] : []),
  ];

  if (activeGroup && selectedProject) {
    return (
      <AppShell
        crumbs={crumbs}
        currentPage="sponsors"
        onNavigate={onNavigate}
        onNavigateHome={() => onNavigate('map')}
        fullScroll
      >
        <ProjectDetailsView
          project={{
            id: selectedProject.id,
            companyName:
              activeGroup.company.nameEn ||
              selectedProject.companyNameEn ||
              selectedProject.companyName,
            brandColor: activeGroup.company.brandColor || '#0F766E',
            sector: activeGroup.company.sector,
            website: activeGroup.company.website,
            districtKey: selectedProject.districtKey,
            districtBn: selectedProject.districtBn,
            upazila: selectedProject.upazila,
            unionOrWard: selectedProject.unionOrWard,
            village: selectedProject.village,
            treeCount: selectedProject.treeCount,
            species: selectedProject.species,
            speciesBreakdown: selectedProject.speciesBreakdown,
            plantedDate: selectedProject.plantedDate,
            plantedTime: selectedProject.plantedTime,
            coordinator: selectedProject.coordinator,
            localPartner: selectedProject.localPartner,
            attendees: selectedProject.attendees,
            survivalRate: selectedProject.survivalRate,
            status: selectedProject.status,
            notes: selectedProject.notes,
            videoUrl: selectedProject.videoUrl,
            photoUrls: selectedProject.photoUrls,
            inspections: selectedProject.inspections,
          }}
          backLabel={t(
            `${activeCompanyTitle} Projects`,
            `${activeCompanyTitle}-এর প্রজেক্টসমূহ`
          )}
          onBack={onBack ?? (() => selectProject(null))}
        />
      </AppShell>
    );
  }

  if (activeGroup) {
    const extUrl = sanitizeExternalUrl(activeGroup.company.website);
    const groupDates = Array.from(
      new Set(activeGroup.records.map((r) => r.plantedDate.trim()).filter(Boolean))
    ).sort((a, b) => parseDateUtc(b) - parseDateUtc(a));

    const q = projectSearch.trim().toLowerCase();
    const visibleProjects = activeGroup.records
      .filter((rec) => {
        if (
          projectDateFilter !== 'all' &&
          rec.plantedDate.trim() !== projectDateFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          loc(rec.village).toLowerCase().includes(q) ||
          loc(rec.unionOrWard).toLowerCase().includes(q) ||
          loc(rec.upazila).toLowerCase().includes(q) ||
          loc(rec.districtKey).toLowerCase().includes(q) ||
          dateText(rec.plantedDate).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (projectSort === 'trees-desc') return b.treeCount - a.treeCount;
        if (projectSort === 'trees-asc') return a.treeCount - b.treeCount;
        if (projectSort === 'name-asc') {
          return loc(a.village).localeCompare(loc(b.village));
        }
        return parseDateUtc(b.plantedDate) - parseDateUtc(a.plantedDate);
      });

    return (
      <AppShell
        crumbs={crumbs}
        currentPage="sponsors"
        onNavigate={onNavigate}
        onNavigateHome={() => onNavigate('map')}
        fullScroll
      >
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
          <button
            type="button"
            onClick={
              onBack ??
              (() => {
                selectCompany(null);
                updateFilters({ projectSearch: '', projectDateFilter: 'all' });
              })
            }
            className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-primary cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('All Sponsors', 'সব স্পনসর কোম্পানি')}</span>
          </button>

          <header className="mt-4 flex flex-col justify-between gap-4 border-b border-border/80 pb-6 sm:flex-row sm:items-end">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: activeGroup.company.brandColor || '#0F766E',
                  }}
                />
                {activeGroup.company.sector && (
                  <span className="font-medium text-foreground/80">
                    {txt(activeGroup.company.sector)}
                  </span>
                )}
                {extUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={extUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      {t('Official Website', 'অফিসিয়াল ওয়েবসাইট')}{' '}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </>
                )}
              </div>
              <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
                {activeCompanyTitle}
              </h1>
              {activeGroup.company.description && (
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {txt(activeGroup.company.description)}
                </p>
              )}
            </div>

            <div className="flex items-baseline gap-6 border-t border-border/50 pt-3 sm:border-t-0 sm:pt-0 sm:text-right">
              <div>
                <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
                  {t('Sponsored Trees', 'মোট রোপিত গাছ')}
                </div>
                <div className="font-num text-2xl font-bold text-primary sm:text-3xl">
                  {num(activeGroup.totalTrees)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
                  {t('Projects', 'প্রজেক্ট')}
                </div>
                <div className="font-num text-2xl font-bold text-foreground sm:text-3xl">
                  {num(activeGroup.records.length)}
                </div>
              </div>
            </div>
          </header>

          <div className="flex flex-col gap-3 border-b border-border/70 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder={t(
                  'Search village, union, upazila, or date...',
                  'গ্রাম, ইউনিয়ন, উপজেলা বা তারিখ খুঁজুন...'
                )}
                className="w-full bg-transparent py-1 pr-7 pl-6 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
              {projectSearch && (
                <button
                  onClick={() => setProjectSearch('')}
                  className="absolute top-1/2 right-0 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 border-t border-border/40 pt-2.5 sm:border-t-0 sm:pt-0">
              <div className="flex items-center gap-1.5 text-xs">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
                <select
                  value={projectDateFilter}
                  onChange={(e) => setProjectDateFilter(e.target.value)}
                  aria-label={t('Filter by date', 'তারিখ অনুযায়ী ফিল্টার')}
                  className="bg-transparent font-num font-medium text-foreground outline-none cursor-pointer"
                >
                  <option value="all">{t('All Dates', 'সব তারিখ')}</option>
                  {groupDates.map((d) => (
                    <option key={d} value={d}>
                      {dateText(d)}
                    </option>
                  ))}
                </select>
              </div>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <div className="flex items-center gap-1.5 text-xs">
                <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-primary" />
                <select
                  value={projectSort}
                  onChange={(e) => setProjectSort(e.target.value as SponsorSort)}
                  aria-label={t('Sort projects', 'প্রজেক্ট সাজান')}
                  className="bg-transparent font-medium text-foreground outline-none cursor-pointer"
                >
                  <option value="date-desc">
                    {t('Sort: Latest Date', 'সাজান: সর্বশেষ তারিখ')}
                  </option>
                  <option value="trees-desc">
                    {t('Sort: Most Trees', 'সাজান: সর্বোচ্চ গাছ')}
                  </option>
                  <option value="trees-asc">
                    {t('Sort: Fewest Trees', 'সাজান: সর্বনিম্ন গাছ')}
                  </option>
                  <option value="name-asc">
                    {t('Sort: Spot Name', 'সাজান: স্থানের নাম')}
                  </option>
                </select>
              </div>
            </div>
          </div>

          {visibleProjects.length === 0 ? (
            <div className="border-b border-border/60 py-14 text-center text-sm text-muted-foreground">
              {t(
                'No plantation project matches your search or date filter.',
                'আপনার সার্চ বা তারিখের সাথে কোনো প্রজেক্ট পাওয়া যায়নি।'
              )}
            </div>
          ) : (
            <ul className="divide-y divide-border/60 border-b border-border/60">
              {visibleProjects.map((rec, idx) => (
                <li key={rec.id}>
                  <button
                    onClick={() => selectProject(rec)}
                    className="group flex w-full flex-col justify-between gap-2.5 py-4 text-left transition-colors hover:bg-secondary/20 sm:flex-row sm:items-center sm:gap-4 sm:px-2 cursor-pointer"
                  >
                    <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                      <span className="mt-1 w-6 shrink-0 font-num text-xs font-semibold text-muted-foreground/70 sm:mt-0">
                        {padNum(idx + 1, 2)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-base font-bold text-foreground group-hover:text-primary transition-colors">
                          {loc(rec.village)}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                          <span>
                            {loc(rec.unionOrWard)}, {loc(rec.upazila)},{' '}
                            {loc(rec.districtKey)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-num font-medium text-foreground/80">
                            {dateText(rec.plantedDate)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-primary font-medium">
                            {statusText(rec.status)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-4 pl-7 sm:justify-end sm:pl-0">
                      <div className="sm:text-right">
                        <span className="font-num text-base font-bold text-primary sm:text-lg">
                          {num(rec.treeCount)}
                        </span>{' '}
                        <span className="text-xs text-muted-foreground">
                          {t('trees', 'টি গাছ')}
                        </span>
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </AppShell>
    );
  }

  const totalAllTrees = sponsorships.reduce((sum, s) => sum + s.treeCount, 0);
  const hasFilters = Boolean(companySearch || companyDateFilter !== 'all');
  const resetFilters = () => {
    setCompanySearch('');
    setCompanyDateFilter('all');
    setCompanySort('trees-desc');
  };

  return (
    <AppShell
      crumbs={crumbs}
      currentPage="sponsors"
      onNavigate={onNavigate}
      onNavigateHome={() => onNavigate('map')}
      fullScroll
    >
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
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
        <div className="flex flex-col justify-between gap-4 border-b border-border/80 pb-6 sm:flex-row sm:items-end">
          <div>
            <div className="text-[11px] font-semibold tracking-widest text-primary uppercase">
              {t('Corporate Impact Directory', 'কর্পোরেট স্পনসর ডিরেক্টরি')}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              {t('Sponsor Companies', 'স্পনসর কোম্পানি')}
            </h1>
            <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
              {t(
                'Select any partner organization to inspect its planted locations, dates, and tree growth reports.',
                'যেকোনো স্পনসর কোম্পানির ওপর ক্লিক করে তাদের রোপিত এলাকা, তারিখ ও গাছের গ্রোথ রিপোর্ট দেখুন।'
              )}
            </p>
          </div>

          <div className="flex items-baseline gap-6 border-t border-border/50 pt-3 sm:border-t-0 sm:pt-0 sm:text-right">
            <div>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
                {t('Companies', 'কোম্পানি')}
              </div>
              <div className="font-num text-xl font-bold text-foreground sm:text-2xl">
                {num(companies.length)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wider">
                {t('Sponsored Trees', 'মোট রোপিত গাছ')}
              </div>
              <div className="font-num text-xl font-bold text-primary sm:text-2xl">
                {num(totalAllTrees)}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-b border-border/70 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={companySearch}
              onChange={(e) => setCompanySearch(e.target.value)}
              placeholder={t(
                'Search sponsor company, sector, district, or tree species...',
                'স্পনসর কোম্পানি, খাত, জেলা বা গাছের জাত খুঁজুন...'
              )}
              className="w-full bg-transparent py-1 pr-7 pl-6 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
            />
            {companySearch && (
              <button
                onClick={() => setCompanySearch('')}
                className="absolute top-1/2 right-0 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-border/40 pt-2.5 sm:border-t-0 sm:pt-0">
            <div className="flex items-center gap-1.5 text-xs">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
              <select
                value={companyDateFilter}
                onChange={(e) => setCompanyDateFilter(e.target.value)}
                aria-label={t('Filter by Date', 'তারিখ অনুযায়ী ফিল্টার')}
                className="bg-transparent font-num font-medium text-foreground outline-none cursor-pointer"
              >
                <option value="all">{t('All Dates', 'সব তারিখ')}</option>
                {allDates.map((d) => (
                  <option key={d} value={d}>
                    {dateText(d)}
                  </option>
                ))}
              </select>
            </div>
            <span className="h-3.5 w-px bg-border" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-xs">
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-primary" />
              <select
                value={companySort}
                onChange={(e) => setCompanySort(e.target.value as SponsorSort)}
                aria-label={t('Sort sponsors', 'স্পনসর সাজান')}
                className="bg-transparent font-medium text-foreground outline-none cursor-pointer"
              >
                <option value="trees-desc">
                  {t('Sort: Most Trees', 'সাজান: সর্বোচ্চ গাছ')}
                </option>
                <option value="trees-asc">
                  {t('Sort: Fewest Trees', 'সাজান: সর্বনিম্ন গাছ')}
                </option>
                <option value="name-asc">
                  {t('Sort: Name (A–Z)', 'সাজান: নাম (A–Z)')}
                </option>
                <option value="date-desc">
                  {t('Sort: Latest Date', 'সাজান: সর্বশেষ তারিখ')}
                </option>
              </select>
            </div>
            {hasFilters && (
              <>
                <span className="h-3.5 w-px bg-border" aria-hidden="true" />
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  <span>{t('Reset', 'রিসেট')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div>
          {filteredCompanies.length === 0 ? (
            <div className="border-b border-border/60 py-14 text-center text-sm text-muted-foreground">
              {t(
                'No sponsor company found matching your search or date filter.',
                'আপনার সার্চ বা তারিখের সাথে কোনো স্পনসর কোম্পানি পাওয়া যায়নি।'
              )}
            </div>
          ) : (
            <ul className="divide-y divide-border/60 border-b border-border/60">
              {filteredCompanies.map(
                ({ company, totalTrees, latestDate, records }, idx) => (
                  <li key={company.id}>
                    <button
                      onClick={() => selectCompany(company.id)}
                      className="group flex w-full flex-col justify-between gap-2.5 py-4 text-left transition-colors hover:bg-secondary/20 sm:flex-row sm:items-center sm:gap-4 sm:px-2 cursor-pointer"
                    >
                      <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                        <span className="mt-1 w-6 shrink-0 font-num text-xs font-semibold text-muted-foreground/70 sm:mt-0">
                          {padNum(idx + 1, 2)}
                        </span>
                        <span
                          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full sm:mt-0"
                          style={{
                            backgroundColor: company.brandColor || '#0F766E',
                          }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-base font-bold text-foreground group-hover:text-primary transition-colors sm:text-lg">
                            {txt(company.nameEn || company.name)}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                            <span className="truncate">{txt(company.sector)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-num font-medium text-foreground/80">
                              {num(records.length)}{' '}
                              {records.length === 1
                                ? t('project', 'প্রজেক্ট')
                                : t('projects', 'প্রজেক্ট')}
                            </span>
                            {latestDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-num">
                                  {dateText(latestDate)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-3 pl-9 sm:justify-end sm:pl-0">
                        <div className="sm:text-right">
                          <span className="font-num text-base font-bold text-primary sm:text-xl">
                            {num(totalTrees)}
                          </span>{' '}
                          <span className="text-xs text-muted-foreground">
                            {t('trees', 'টি গাছ')}
                          </span>
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                      </div>
                    </button>
                  </li>
                )
              )}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}
