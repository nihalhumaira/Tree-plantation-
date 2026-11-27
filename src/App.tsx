import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Calendar, MapPin, Search, Sprout, Trees, X } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { useLanguage } from './context/LanguageContext';
import {
  BANGLADESH_DISTRICTS,
  BASE_STATIC_TREES,
  DISTRICT_AREAS,
  DISTRICT_BN_MAP,
  FEATURED_DISTRICTS,
} from './data/seedData';
import { useFirestoreData } from './hooks/useFirestoreData';
import {
  getAvailableMapIsoDates,
  getDistrictUpazilaList,
  getGrams,
  getUnions,
  getWards,
  matchesLocation,
  mergeGrams,
  mergeUnions,
  mergeWards,
  searchMapByLocationAndDate,
} from './lib/geo';
import { formatIsoToDisplayDate } from './lib/translations';
import type {
  Crumb,
  PageId,
  SponsorFilterState,
  TrackerFilterState,
} from './types';

const DistrictView = lazy(() =>
  import('./components/MapViews').then((m) => ({ default: m.DistrictView }))
);
const AreaView = lazy(() =>
  import('./components/MapViews').then((m) => ({ default: m.AreaView }))
);
const RecordView = lazy(() =>
  import('./components/MapViews').then((m) => ({ default: m.RecordView }))
);
const MessagesView = lazy(() =>
  import('./components/MessagesView').then((m) => ({ default: m.MessagesView }))
);
const SponsorsView = lazy(() =>
  import('./components/SponsorsView').then((m) => ({ default: m.SponsorsView }))
);
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const TreeTrackerView = lazy(() =>
  import('./components/TreeTrackerView').then((m) => ({ default: m.TreeTrackerView }))
);

const FEATURED_DISTRICT_KEYS = Object.keys(FEATURED_DISTRICTS);
const VALID_PAGES = new Set<PageId>(['map', 'sponsors', 'messages', 'tracker', 'admin']);

interface NavSnapshot {
  appHistoryIdx: number;
  page: PageId;
  district: string | null;
  upazilaName: string | null;
  unionName: string | null;
  spotName: string | null;
  mapProjectId: string | null;
  sponsorCompanyId: string | null;
  sponsorProjectId: string | null;
  trackerTreeId: string | null;
}

interface MapSubmittedSearch {
  districtFilter: string;
  upazilaFilter: string;
  dateIso: string;
}

function makeBaseSnapshot(idx = 0): NavSnapshot {
  return {
    appHistoryIdx: idx,
    page: 'map',
    district: null,
    upazilaName: null,
    unionName: null,
    spotName: null,
    mapProjectId: null,
    sponsorCompanyId: null,
    sponsorProjectId: null,
    trackerTreeId: null,
  };
}

function isValidSnapshot(val: unknown): val is NavSnapshot {
  if (!val || typeof val !== 'object') return false;
  const s = val as Record<string, unknown>;
  return (
    typeof s.appHistoryIdx === 'number' &&
    typeof s.page === 'string' &&
    VALID_PAGES.has(s.page as PageId)
  );
}

function parseSnapshotFromUrl(): NavSnapshot {
  if (typeof window === 'undefined') return makeBaseSnapshot(0);
  const params = new URLSearchParams(window.location.search);
  const rawPage = params.get('page');
  const page: PageId =
    rawPage && VALID_PAGES.has(rawPage as PageId) ? (rawPage as PageId) : 'map';

  const snap = makeBaseSnapshot(0);
  snap.page = page;
  if (page === 'map') {
    snap.district = params.get('district') || null;
    snap.upazilaName = snap.district ? params.get('upazila') || null : null;
    snap.unionName = snap.upazilaName ? params.get('union') || null : null;
    snap.spotName = snap.upazilaName ? params.get('spot') || null : null;
    snap.mapProjectId = snap.spotName ? params.get('project') || null : null;
  } else if (page === 'sponsors') {
    snap.sponsorCompanyId = params.get('company') || null;
    snap.sponsorProjectId = snap.sponsorCompanyId ? params.get('sproject') || null : null;
  } else if (page === 'tracker') {
    snap.trackerTreeId = params.get('tree') || null;
  }
  return snap;
}

function buildUrlFromSnapshot(snap: NavSnapshot): string {
  if (typeof window === 'undefined') return '/';
  const params = new URLSearchParams();
  if (snap.page !== 'map') {
    params.set('page', snap.page);
  }
  if (snap.page === 'map') {
    if (snap.district) params.set('district', snap.district);
    if (snap.upazilaName) params.set('upazila', snap.upazilaName);
    if (snap.unionName) params.set('union', snap.unionName);
    if (snap.spotName) params.set('spot', snap.spotName);
    if (snap.mapProjectId) params.set('project', snap.mapProjectId);
  } else if (snap.page === 'sponsors') {
    if (snap.sponsorCompanyId) params.set('company', snap.sponsorCompanyId);
    if (snap.sponsorProjectId) params.set('sproject', snap.sponsorProjectId);
  } else if (snap.page === 'tracker') {
    if (snap.trackerTreeId) params.set('tree', snap.trackerTreeId);
  }
  const qs = params.toString();
  return `${window.location.pathname}${qs ? `?${qs}` : ''}`;
}

function snapshotsEqual(a: NavSnapshot, b: NavSnapshot): boolean {
  return (
    a.page === b.page &&
    a.district === b.district &&
    a.upazilaName === b.upazilaName &&
    a.unionName === b.unionName &&
    a.spotName === b.spotName &&
    a.mapProjectId === b.mapProjectId &&
    a.sponsorCompanyId === b.sponsorCompanyId &&
    a.sponsorProjectId === b.sponsorProjectId &&
    a.trackerTreeId === b.trackerTreeId
  );
}

function getParentFallbackSnapshot(curr: NavSnapshot): NavSnapshot {
  const next = { ...curr, appHistoryIdx: 0 };
  if (curr.page === 'tracker' && curr.trackerTreeId) {
    next.trackerTreeId = null;
    return next;
  }
  if (curr.page === 'sponsors') {
    if (curr.sponsorProjectId) {
      next.sponsorProjectId = null;
      return next;
    }
    if (curr.sponsorCompanyId) {
      next.sponsorCompanyId = null;
      return next;
    }
    return makeBaseSnapshot(0);
  }
  if (curr.page === 'map') {
    if (curr.mapProjectId) {
      next.mapProjectId = null;
      return next;
    }
    if (curr.spotName) {
      next.spotName = null;
      return next;
    }
    if (curr.unionName) {
      next.unionName = null;
      return next;
    }
    if (curr.upazilaName) {
      next.upazilaName = null;
      return next;
    }
    if (curr.district) {
      next.district = null;
      return next;
    }
    return makeBaseSnapshot(0);
  }
  return makeBaseSnapshot(0);
}

function LoadingFallback({ currentPage }: { currentPage: PageId }) {
  const { t } = useLanguage();
  return (
    <AppShell currentPage={currentPage}>
      <div className="grid h-full min-h-[50vh] place-items-center">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <Trees className="h-5 w-5 animate-pulse text-primary" />
          <span>{t('Loading...', 'লোড হচ্ছে...')}</span>
        </div>
      </div>
    </AppShell>
  );
}

export function App() {
  const { lang, t, num, loc, dateText } = useLanguage();
  const data = useFirestoreData();

  const [nav, setNav] = useState<NavSnapshot>(() => {
    if (typeof window !== 'undefined' && isValidSnapshot(window.history.state)) {
      return window.history.state;
    }
    return parseSnapshotFromUrl();
  });
  const navRef = useRef(nav);
  navRef.current = nav;

  // Map District -> Upazila + Compulsory Date Search state (preserved across Back/Forward)
  const [mapDistrictFilter, setMapDistrictFilter] = useState<string>('all');
  const [mapUpazilaFilter, setMapUpazilaFilter] = useState<string>('all');
  const [mapDateInput, setMapDateInput] = useState<string>('');
  const [mapDateError, setMapDateError] = useState<string | null>(null);
  const [mapSubmittedSearch, setMapSubmittedSearch] = useState<MapSubmittedSearch | null>(
    null
  );
  const [hoveredDistrict, setHoveredDistrict] = useState<string | null>(null);
  const datePickerRef = useRef<HTMLInputElement | null>(null);

  // Persistent filter states for Tree Tracker and Sponsors across navigation
  const [trackerFilters, setTrackerFilters] = useState<TrackerFilterState>({
    searchQuery: '',
    dateInput: '',
    appliedDate: '',
    statusFilter: 'all',
    showAllMatches: false,
  });

  const [sponsorFilters, setSponsorFilters] = useState<SponsorFilterState>({
    companySearch: '',
    companyDateFilter: 'all',
    companySort: 'trees-desc',
    projectSearch: '',
    projectDateFilter: 'all',
    projectSort: 'date-desc',
  });

  useEffect(() => {
    const initial = navRef.current;
    window.history.replaceState(initial, '', buildUrlFromSnapshot(initial));

    const handlePopState = (event: PopStateEvent) => {
      const next = isValidSnapshot(event.state)
        ? event.state
        : parseSnapshotFromUrl();
      navRef.current = next;
      setNav(next);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const pushNav = useCallback(
    (updater: (prev: NavSnapshot) => NavSnapshot) => {
      const prev = navRef.current;
      const draft = updater(prev);
      if (snapshotsEqual(prev, draft)) return;
      const next: NavSnapshot = {
        ...draft,
        appHistoryIdx: prev.appHistoryIdx + 1,
      };
      navRef.current = next;
      setNav(next);
      window.history.pushState(next, '', buildUrlFromSnapshot(next));
      if (next.page !== prev.page || next.mapProjectId || next.sponsorProjectId) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    []
  );

  const goBack = useCallback(() => {
    const curr = navRef.current;
    if (curr.appHistoryIdx > 0) {
      window.history.back();
      return;
    }
    const fallback = getParentFallbackSnapshot(curr);
    if (!snapshotsEqual(curr, fallback)) {
      navRef.current = fallback;
      setNav(fallback);
      window.history.replaceState(fallback, '', buildUrlFromSnapshot(fallback));
    }
  }, []);

  const navigateTo = useCallback(
    (nextPage: PageId) => {
      pushNav((prev) => {
        if (nextPage === 'map') {
          return makeBaseSnapshot(prev.appHistoryIdx);
        }
        return {
          ...makeBaseSnapshot(prev.appHistoryIdx),
          page: nextPage,
        };
      });
    },
    [pushNav]
  );

  const resetToLevel = useCallback(
    (level: number) => () => {
      pushNav((prev) => ({
        ...makeBaseSnapshot(prev.appHistoryIdx),
        page: 'map',
        district: level >= 1 ? prev.district : null,
        upazilaName: level >= 2 ? prev.upazilaName : null,
        unionName: level >= 3 ? prev.unionName : null,
        spotName: level >= 4 ? prev.spotName : null,
        mapProjectId: level >= 5 ? prev.mapProjectId : null,
      }));
    },
    [pushNav]
  );

  const districtTreeTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const [key, dist] of Object.entries(DISTRICT_AREAS)) {
      const staticSum = dist.upazilas.reduce((sum, u) => sum + u.trees, 0);
      if (staticSum > 0) map.set(key, staticSum);
    }
    for (const sp of data.sponsorships) {
      if (sp.districtKey) {
        map.set(sp.districtKey, (map.get(sp.districtKey) ?? 0) + sp.treeCount);
      }
    }
    return map;
  }, [data.sponsorships]);

  const activeDistricts = useMemo(() => {
    const set = new Set(FEATURED_DISTRICT_KEYS);
    for (const key of districtTreeTotals.keys()) set.add(key);
    return set;
  }, [districtTreeTotals]);

  const districtUpazilaOptions = useMemo(
    () => getDistrictUpazilaList(mapDistrictFilter, data.sponsorships),
    [mapDistrictFilter, data.sponsorships]
  );

  const availableMapIsoDates = useMemo(
    () =>
      getAvailableMapIsoDates(
        data.sponsorships,
        mapDistrictFilter,
        mapUpazilaFilter
      ),
    [data.sponsorships, mapDistrictFilter, mapUpazilaFilter]
  );

  const mapSearchResult = useMemo(() => {
    if (!mapSubmittedSearch) return null;
    return searchMapByLocationAndDate({
      districtFilter: mapSubmittedSearch.districtFilter,
      upazilaFilter: mapSubmittedSearch.upazilaFilter,
      dateInput: mapSubmittedSearch.dateIso,
      sponsorships: data.sponsorships,
    });
  }, [mapSubmittedSearch, data.sponsorships]);

  const filteredDistrictMap = mapSearchResult ? mapSearchResult.districtTrees : null;

  const totalSponsoredTrees = useMemo(
    () => data.sponsorships.reduce((sum, s) => sum + s.treeCount, 0),
    [data.sponsorships]
  );

  const totalAreasCount = useMemo(() => {
    const baseCount = Object.values(DISTRICT_AREAS).reduce(
      (sum, d) => sum + d.upazilas.length,
      0
    );
    const extraAreas = new Set<string>();
    for (const sp of data.sponsorships) {
      if (sp.districtKey && sp.upazila) {
        const exists = DISTRICT_AREAS[sp.districtKey]?.upazilas.some(
          (u) => u.name === sp.upazila
        );
        if (!exists) {
          extraAreas.add(`${sp.districtKey}::${sp.upazila}`);
        }
      }
    }
    return baseCount + extraAreas.size;
  }, [data.sponsorships]);

  const handleDistrictChange = (nextDistrict: string) => {
    setMapDistrictFilter(nextDistrict);
    setMapUpazilaFilter('all');
    if (mapDateError) setMapDateError(null);
  };

  const handleMapSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDate = mapDateInput.trim();
    if (!cleanDate) {
      setMapDateError(
        t(
          'Please select a planting date to search.',
          'খুঁজতে অনুগ্রহ করে একটি রোপণের তারিখ নির্বাচন করুন।'
        )
      );
      datePickerRef.current?.focus();
      return;
    }
    setMapDateError(null);
    setMapSubmittedSearch({
      districtFilter: mapDistrictFilter,
      upazilaFilter: mapUpazilaFilter,
      dateIso: cleanDate,
    });
  };

  const handleResetMapSearch = () => {
    setMapDistrictFilter('all');
    setMapUpazilaFilter('all');
    setMapDateInput('');
    setMapDateError(null);
    setMapSubmittedSearch(null);
  };

  // Resolve current map drill-down entities cleanly from NavSnapshot + live data
  const selectedDistrict = nav.page === 'map' ? nav.district : null;
  const selectedUpazila = useMemo(() => {
    if (!selectedDistrict || !nav.upazilaName) return null;
    const list = getDistrictUpazilaList(selectedDistrict, data.sponsorships);
    return (
      list.find(
        (u) => u.name === nav.upazilaName || matchesLocation(u.name, nav.upazilaName!)
      ) ?? null
    );
  }, [selectedDistrict, nav.upazilaName, data.sponsorships]);

  const resolvedUnionsOrWards = useMemo(() => {
    if (!selectedDistrict || !selectedUpazila) return [];
    if (selectedUpazila.city) {
      return mergeWards(
        selectedDistrict,
        selectedUpazila.name,
        getWards(selectedUpazila),
        data.sponsorships,
        { x: selectedUpazila.cx, y: selectedUpazila.cy }
      );
    }
    return mergeUnions(
      selectedDistrict,
      selectedUpazila.name,
      getUnions(selectedUpazila),
      data.sponsorships,
      { x: selectedUpazila.cx, y: selectedUpazila.cy }
    );
  }, [selectedDistrict, selectedUpazila, data.sponsorships]);

  const selectedUnion = useMemo(() => {
    if (!selectedUpazila || selectedUpazila.city || !nav.unionName) return null;
    return (
      resolvedUnionsOrWards.find(
        (u) => u.name === nav.unionName || matchesLocation(u.name, nav.unionName!)
      ) ?? null
    );
  }, [selectedUpazila, resolvedUnionsOrWards, nav.unionName]);

  const resolvedGrams = useMemo(() => {
    if (!selectedDistrict || !selectedUpazila || !selectedUnion) return [];
    return mergeGrams(
      selectedDistrict,
      selectedUpazila.name,
      selectedUnion.name,
      getGrams(selectedUpazila, selectedUnion),
      data.sponsorships,
      { x: selectedUnion.x, y: selectedUnion.y }
    );
  }, [selectedDistrict, selectedUpazila, selectedUnion, data.sponsorships]);

  const selectedSpot = useMemo(() => {
    if (!selectedUpazila || !nav.spotName) return null;
    const pool = selectedUpazila.city ? resolvedUnionsOrWards : resolvedGrams;
    return (
      pool.find(
        (u) => u.name === nav.spotName || matchesLocation(u.name, nav.spotName!)
      ) ?? null
    );
  }, [selectedUpazila, nav.spotName, resolvedUnionsOrWards, resolvedGrams]);

  if (nav.page === 'sponsors') {
    return (
      <Suspense fallback={<LoadingFallback currentPage="sponsors" />}>
        <SponsorsView
          companies={data.companies}
          sponsorships={data.sponsorships}
          selectedCompanyId={nav.sponsorCompanyId}
          onSelectCompanyId={(id) =>
            pushNav((prev) => ({
              ...prev,
              page: 'sponsors',
              sponsorCompanyId: id,
              sponsorProjectId: null,
            }))
          }
          selectedProjectId={nav.sponsorProjectId}
          onSelectProjectId={(id) =>
            pushNav((prev) => ({
              ...prev,
              page: 'sponsors',
              sponsorProjectId: id,
            }))
          }
          filters={sponsorFilters}
          onFiltersChange={setSponsorFilters}
          onBack={goBack}
          onNavigate={navigateTo}
        />
      </Suspense>
    );
  }

  if (nav.page === 'messages') {
    return (
      <Suspense fallback={<LoadingFallback currentPage="messages" />}>
        <MessagesView onBack={goBack} onNavigate={navigateTo} />
      </Suspense>
    );
  }

  if (nav.page === 'tracker') {
    return (
      <Suspense fallback={<LoadingFallback currentPage="tracker" />}>
        <TreeTrackerView
          trees={data.trees}
          loading={data.treesLoading}
          refreshing={data.treesRefreshing}
          error={data.treesError}
          onRefresh={data.refreshTrees}
          onNavigate={navigateTo}
          onBack={goBack}
          filters={trackerFilters}
          onFiltersChange={setTrackerFilters}
          selectedTreeId={nav.trackerTreeId}
          onSelectTreeId={(id) =>
            pushNav((prev) => ({
              ...prev,
              page: 'tracker',
              trackerTreeId: id,
            }))
          }
        />
      </Suspense>
    );
  }

  if (nav.page === 'admin') {
    return (
      <Suspense fallback={<LoadingFallback currentPage="admin" />}>
        <AdminPanel
          user={data.user}
          authLoading={data.authLoading}
          isAdmin={data.isAdmin}
          companies={data.companies}
          sponsorships={data.sponsorships}
          trees={data.trees}
          hasFirestoreTrees={data.hasFirestoreTrees}
          adminUsers={data.adminUsers}
          isSeeded={data.isSeeded}
          seeding={data.seeding}
          onLogin={data.loginWithGoogle}
          onLogout={data.logout}
          onSeedData={data.seedInitialData}
          onSeedTrees={data.seedStarterTreesOnly}
          onAddCompany={data.addCompany}
          onUpdateCompany={data.updateCompany}
          onDeleteCompany={data.deleteCompany}
          onAddSponsorship={data.addSponsorship}
          onUpdateSponsorship={data.updateSponsorship}
          onDeleteSponsorship={data.deleteSponsorship}
          onAddTrackedTree={data.addTrackedTree}
          onUpdateTrackedTree={data.updateTrackedTree}
          onDeleteTrackedTree={data.deleteTrackedTree}
          onAddAdminUser={data.addAdminUser}
          onRemoveAdminUser={data.removeAdminUser}
          onNavigate={navigateTo}
          onBack={goBack}
        />
      </Suspense>
    );
  }

  if (selectedDistrict) {
    const distBn =
      DISTRICT_BN_MAP[selectedDistrict] ??
      FEATURED_DISTRICTS[selectedDistrict] ??
      selectedDistrict;
    const distLabel = loc(selectedDistrict);
    const crumbs: Crumb[] = [
      { label: t('Bangladesh', 'বাংলাদেশ'), onClick: resetToLevel(0) },
      { label: distLabel, onClick: resetToLevel(1) },
    ];

    if (!selectedUpazila) {
      return (
        <Suspense fallback={<LoadingFallback currentPage="map" />}>
          <DistrictView
            name={selectedDistrict}
            bn={distBn}
            crumbs={crumbs}
            sponsorships={data.sponsorships}
            companies={data.companies}
            onSelect={(area) =>
              pushNav((prev) => ({
                ...prev,
                page: 'map',
                district: selectedDistrict,
                upazilaName: area.name,
                unionName: null,
                spotName: null,
                mapProjectId: null,
              }))
            }
            onNavigate={navigateTo}
            onBack={goBack}
          />
        </Suspense>
      );
    }

    const upazilaLabel = loc(selectedUpazila.name);
    crumbs.push({ label: upazilaLabel, onClick: resetToLevel(2) });

    if (selectedUpazila.city) {
      return selectedSpot ? (
        <Suspense fallback={<LoadingFallback currentPage="map" />}>
          <RecordView
            districtKey={selectedDistrict}
            upazilaName={selectedUpazila.name}
            unionOrWardName={selectedSpot.name}
            unit={selectedSpot}
            place={`${distLabel} · ${upazilaLabel}`}
            area={selectedUpazila}
            crumbs={[...crumbs, { label: loc(selectedSpot.name) }]}
            sponsorships={data.sponsorships}
            companies={data.companies}
            selectedProjectId={nav.mapProjectId}
            onSelectProjectId={(id) =>
              pushNav((prev) => ({
                ...prev,
                page: 'map',
                mapProjectId: id,
              }))
            }
            onNavigate={navigateTo}
            onBack={goBack}
          />
        </Suspense>
      ) : (
        <Suspense fallback={<LoadingFallback currentPage="map" />}>
          <AreaView
            districtKey={selectedDistrict}
            upazilaName={selectedUpazila.name}
            title={upazilaLabel}
            subtitle={distLabel}
            area={selectedUpazila}
            units={resolvedUnionsOrWards}
            childLabel={t('Ward', 'ওয়ার্ড')}
            crumbs={crumbs}
            sponsorships={data.sponsorships}
            companies={data.companies}
            onSelect={(unit) =>
              pushNav((prev) => ({
                ...prev,
                page: 'map',
                spotName: unit.name,
                mapProjectId: null,
              }))
            }
            onNavigate={navigateTo}
            onBack={goBack}
          />
        </Suspense>
      );
    }

    if (!selectedUnion) {
      return (
        <Suspense fallback={<LoadingFallback currentPage="map" />}>
          <AreaView
            districtKey={selectedDistrict}
            upazilaName={selectedUpazila.name}
            title={upazilaLabel}
            subtitle={distLabel}
            area={selectedUpazila}
            units={resolvedUnionsOrWards}
            childLabel={t('Union', 'ইউনিয়ন')}
            crumbs={crumbs}
            sponsorships={data.sponsorships}
            companies={data.companies}
            onSelect={(unit) =>
              pushNav((prev) => ({
                ...prev,
                page: 'map',
                unionName: unit.name,
                spotName: null,
                mapProjectId: null,
              }))
            }
            onNavigate={navigateTo}
            onBack={goBack}
          />
        </Suspense>
      );
    }

    const unionLabel = loc(selectedUnion.name);
    crumbs.push({ label: unionLabel, onClick: resetToLevel(3) });

    if (selectedSpot) {
      return (
        <Suspense fallback={<LoadingFallback currentPage="map" />}>
          <RecordView
            districtKey={selectedDistrict}
            upazilaName={selectedUpazila.name}
            unionOrWardName={selectedUnion.name}
            unit={selectedSpot}
            area={selectedUpazila}
            place={`${distLabel} · ${upazilaLabel} · ${unionLabel}`}
            crumbs={[...crumbs, { label: loc(selectedSpot.name) }]}
            sponsorships={data.sponsorships}
            companies={data.companies}
            selectedProjectId={nav.mapProjectId}
            onSelectProjectId={(id) =>
              pushNav((prev) => ({
                ...prev,
                page: 'map',
                mapProjectId: id,
              }))
            }
            onNavigate={navigateTo}
            onBack={goBack}
          />
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<LoadingFallback currentPage="map" />}>
        <AreaView
          districtKey={selectedDistrict}
          upazilaName={selectedUpazila.name}
          title={unionLabel}
          subtitle={`${distLabel} · ${upazilaLabel}`}
          area={selectedUpazila}
          focus={selectedUnion}
          units={resolvedGrams}
          childLabel={t('Village', 'গ্রাম')}
          crumbs={crumbs}
          sponsorships={data.sponsorships}
          companies={data.companies}
          onSelect={(unit) =>
            pushNav((prev) => ({
              ...prev,
              page: 'map',
              spotName: unit.name,
              mapProjectId: null,
            }))
          }
          onNavigate={navigateTo}
          onBack={goBack}
        />
      </Suspense>
    );
  }

  const hoveredLabel = hoveredDistrict
    ? DISTRICT_BN_MAP[hoveredDistrict] ??
      FEATURED_DISTRICTS[hoveredDistrict] ??
      hoveredDistrict
    : null;
  const hoveredCount = hoveredDistrict
    ? filteredDistrictMap?.get(hoveredDistrict) ??
      districtTreeTotals.get(hoveredDistrict) ??
      0
    : 0;

  return (
    <AppShell
      currentPage="map"
      onNavigate={navigateTo}
      onNavigateHome={resetToLevel(0)}
    >
      <div className="mx-auto grid h-full max-w-7xl grid-rows-[auto_minmax(0,1fr)] gap-5 px-4 py-3 sm:px-8 lg:grid-cols-[0.85fr_1.35fr] lg:grid-rows-1 lg:items-stretch lg:gap-10 lg:py-2">
        <section className="flex flex-col justify-center py-1 lg:min-h-0 lg:overflow-y-auto lg:py-2">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            <span>
              {t('National Afforestation Ledger', 'জাতীয় বৃক্ষরোপণ খতিয়ান')}
            </span>
          </div>

          <h1 className="mt-2 font-display text-2xl font-bold leading-tight text-balance sm:text-4xl lg:text-5xl">
            {lang === 'bn' ? (
              <>
                সবুজ <span className="text-primary">বাংলাদেশের</span> পথে একসাথে।
              </>
            ) : (
              <>
                Growing a greener <span className="text-primary">Bangladesh.</span>
              </>
            )}
          </h1>

          <p className="mt-2 max-w-md text-xs leading-relaxed text-muted-foreground sm:mt-2.5 sm:text-sm">
            {t(
              'Click any green district on the map or search by district, upazila, and planting date.',
              'মানচিত্রের যেকোনো সবুজ জেলায় ক্লিক করুন অথবা জেলা, উপজেলা ও রোপণের তারিখ দিয়ে খুঁজুন।'
            )}
          </p>

          <form
            onSubmit={handleMapSearchSubmit}
            noValidate
            className="mt-4 max-w-md border-y border-border/70 py-3 sm:mt-5"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex min-w-0 items-center gap-1.5 border border-border bg-card px-2.5 py-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                <label htmlFor="map-district-select" className="sr-only">
                  {t('District', 'জেলা')}
                </label>
                <select
                  id="map-district-select"
                  value={mapDistrictFilter}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  aria-label={t('Select District', 'জেলা নির্বাচন করুন')}
                  className="min-w-0 flex-1 truncate bg-transparent text-xs font-semibold text-foreground outline-none cursor-pointer"
                >
                  <option value="all">
                    {t('All 11 Districts', 'সব ১১টি জেলা')}
                  </option>
                  {FEATURED_DISTRICT_KEYS.map((dKey) => (
                    <option key={dKey} value={dKey}>
                      {loc(dKey)}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className={`flex min-w-0 items-center gap-1.5 border border-border px-2.5 py-1.5 ${
                  mapDistrictFilter === 'all' ? 'bg-muted/50 opacity-70' : 'bg-card'
                }`}
              >
                <Sprout className="h-3.5 w-3.5 shrink-0 text-primary" />
                <label htmlFor="map-upazila-select" className="sr-only">
                  {t('Upazila', 'উপজেলা')}
                </label>
                <select
                  id="map-upazila-select"
                  value={mapUpazilaFilter}
                  disabled={mapDistrictFilter === 'all'}
                  onChange={(e) => setMapUpazilaFilter(e.target.value)}
                  aria-label={t('Select Upazila', 'উপজেলা নির্বাচন করুন')}
                  className="min-w-0 flex-1 truncate bg-transparent text-xs font-semibold text-foreground outline-none disabled:cursor-not-allowed cursor-pointer"
                >
                  {mapDistrictFilter === 'all' ? (
                    <option value="all">
                      {t('Select District first', 'আগে জেলা নির্বাচন করুন')}
                    </option>
                  ) : (
                    <>
                      <option value="all">
                        {t(
                          `All Upazilas (${num(districtUpazilaOptions.length)})`,
                          `সব উপজেলা (${num(districtUpazilaOptions.length)})`
                        )}
                      </option>
                      {districtUpazilaOptions.map((u) => (
                        <option key={u.name} value={u.name}>
                          {loc(u.name)}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div
                className={`flex min-w-0 flex-1 items-center gap-1.5 border bg-card px-2.5 py-1.5 ${
                  mapDateError ? 'border-destructive' : 'border-border'
                }`}
              >
                <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
                <label
                  htmlFor="map-date-filter"
                  className="shrink-0 text-[11px] font-medium text-muted-foreground whitespace-nowrap"
                >
                  {t('Date', 'তারিখ')}
                  <span className="ml-0.5 text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  ref={datePickerRef}
                  id="map-date-filter"
                  type="date"
                  required
                  list="map-available-dates"
                  value={mapDateInput}
                  aria-invalid={Boolean(mapDateError)}
                  aria-describedby={mapDateError ? 'map-date-error' : undefined}
                  onChange={(e) => {
                    setMapDateInput(e.target.value);
                    if (e.target.value.trim() && mapDateError) {
                      setMapDateError(null);
                    }
                  }}
                  className="min-w-[136px] flex-1 bg-transparent font-num text-xs font-semibold text-foreground outline-none cursor-pointer"
                />
                <datalist id="map-available-dates">
                  {availableMapIsoDates.map((iso) => (
                    <option key={iso} value={iso} />
                  ))}
                </datalist>
              </div>

              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                <span>{t('Search', 'খুঁজুন')}</span>
              </button>

              {(mapDistrictFilter !== 'all' ||
                mapDateInput !== '' ||
                mapSubmittedSearch !== null) && (
                <button
                  type="button"
                  onClick={handleResetMapSearch}
                  title={t('Reset search filters', 'সার্চ ফিল্টার মুছুন')}
                  className="inline-flex shrink-0 items-center gap-1 border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t('Reset', 'সব')}</span>
                </button>
              )}
            </div>

            {mapDateError && (
              <p
                id="map-date-error"
                role="alert"
                className="mt-2 flex items-center gap-1.5 text-xs font-medium text-destructive"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{mapDateError}</span>
              </p>
            )}

            {mapSearchResult && (
              <div className="mt-2.5 border-t border-border/50 pt-2.5 text-xs">
                {mapSearchResult.areas.length === 0 ? (
                  <div className="border-l-2 border-amber-600/60 bg-secondary/40 px-3 py-2 text-foreground/90">
                    <p className="font-semibold">
                      {t(
                        'No plantation records found for this selection.',
                        'নির্বাচিত স্থান ও তারিখে কোনো বৃক্ষরোপণ রেকর্ড পাওয়া যায়নি।'
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {mapSearchResult.districtFilter !== 'all'
                        ? `${
                            mapSearchResult.upazilaFilter !== 'all'
                              ? `${loc(mapSearchResult.upazilaFilter)}, `
                              : ''
                          }${loc(mapSearchResult.districtFilter)}`
                        : t('All Districts', 'সব জেলা')}{' '}
                      · {dateText(formatIsoToDisplayDate(mapSearchResult.dateIso))}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-primary animate-pulse" />
                        <span className="font-num font-semibold text-foreground">
                          {num(mapSearchResult.areas.length)}{' '}
                          {t('matching areas', 'টি এলাকায় মিল পাওয়া গেছে')} ·{' '}
                          {dateText(formatIsoToDisplayDate(mapSearchResult.dateIso))}
                        </span>
                      </div>
                      <span className="font-num font-bold text-primary whitespace-nowrap">
                        {num(mapSearchResult.totalTrees)} {t('trees', 'টি গাছ')}
                      </span>
                    </div>

                    <ul className="max-h-28 divide-y divide-border/50 overflow-y-auto border border-border/60 bg-card/80">
                      {mapSearchResult.areas.map((item) => (
                        <li key={`${item.districtKey}::${item.upazila.name}`}>
                          <button
                            type="button"
                            onClick={() =>
                              pushNav((prev) => ({
                                ...prev,
                                page: 'map',
                                district: item.districtKey,
                                upazilaName: item.upazila.name,
                                unionName: null,
                                spotName: null,
                                mapProjectId: null,
                              }))
                            }
                            className="group flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-secondary/50 cursor-pointer"
                          >
                            <span className="min-w-0 truncate font-medium text-foreground group-hover:text-primary">
                              {loc(item.upazila.name)}, {loc(item.districtKey)}
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5 font-num font-bold text-primary">
                              {num(item.trees)}
                              <ArrowRight className="h-3 w-3 opacity-70 transition-transform group-hover:translate-x-0.5" />
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </form>

          <dl className="mt-4 grid grid-cols-3 divide-x divide-border/60 sm:mt-6">
            <div className="min-w-0 pr-2 sm:pr-5">
              <dt className="flex items-center gap-1 truncate text-[11px] text-muted-foreground sm:text-xs">
                <Trees className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate">{t('Total Trees', 'মোট গাছ')}</span>
              </dt>
              <dd className="mt-0.5 whitespace-nowrap font-num text-sm font-bold leading-snug text-primary sm:text-xl lg:text-2xl">
                {num(BASE_STATIC_TREES + totalSponsoredTrees)}
              </dd>
            </div>
            <div className="min-w-0 px-2 sm:px-5">
              <dt className="truncate text-[11px] text-muted-foreground sm:text-xs">
                {t('Planted Areas', 'রোপিত এলাকা')}
              </dt>
              <dd className="mt-0.5 whitespace-nowrap font-num text-sm font-bold leading-snug text-foreground sm:text-xl lg:text-2xl">
                {t(`${num(activeDistricts.size)} Districts`, `${num(activeDistricts.size)} জেলা`)}
              </dd>
            </div>
            <div className="min-w-0 pl-2 sm:pl-5">
              <dt className="truncate text-[11px] text-muted-foreground sm:text-xs">
                {t('Upazilas & Cities', 'উপজেলা ও সিটি')}
              </dt>
              <dd className="mt-0.5 whitespace-nowrap font-num text-sm font-bold leading-snug text-foreground sm:text-xl lg:text-2xl">
                {num(totalAreasCount)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="flex h-[54vh] min-h-[360px] flex-col sm:h-[62vh] sm:min-h-[480px] lg:h-full lg:min-h-0 lg:py-1">
          <svg
            viewBox="0 0 575 760"
            className="h-full min-h-0 w-full flex-1 drop-shadow-sm"
            role="img"
            aria-label={t('Map of Bangladesh', 'বাংলাদেশের মানচিত্র')}
          >
            {BANGLADESH_DISTRICTS.map((dist) => {
              const isPlanted = activeDistricts.has(dist.name);
              const isFiltering = filteredDistrictMap !== null;
              const isDateMatch = filteredDistrictMap
                ? filteredDistrictMap.has(dist.name)
                : false;
              const bnName =
                DISTRICT_BN_MAP[dist.name] ??
                FEATURED_DISTRICTS[dist.name] ??
                dist.name;
              const treeCount = isDateMatch
                ? filteredDistrictMap?.get(dist.name) ?? 0
                : districtTreeTotals.get(dist.name) ?? 0;

              let pathClass = 'fill-map hover:fill-map-hover';
              if (isFiltering) {
                pathClass = isDateMatch
                  ? 'cursor-pointer fill-primary hover:fill-primary/90'
                  : isPlanted
                  ? 'cursor-pointer fill-highlight/30 opacity-65 hover:fill-highlight/60 hover:opacity-100'
                  : 'fill-map/60 opacity-60';
              } else if (isPlanted) {
                pathClass = 'cursor-pointer fill-highlight hover:fill-highlight-strong';
              }

              return (
                <path
                  key={dist.name}
                  d={dist.d}
                  strokeWidth={isDateMatch ? 2.2 : 1}
                  onMouseEnter={() => setHoveredDistrict(dist.name)}
                  onMouseLeave={() => setHoveredDistrict(null)}
                  onClick={
                    isPlanted
                      ? () =>
                          pushNav((prev) => ({
                            ...prev,
                            page: 'map',
                            district: dist.name,
                            upazilaName: null,
                            unionName: null,
                            spotName: null,
                            mapProjectId: null,
                          }))
                      : undefined
                  }
                  className={`stroke-background transition-all duration-300 ${pathClass}`}
                >
                  <title>
                    {bnName} · {num(treeCount)} {t('trees', 'গাছ')}
                  </title>
                </path>
              );
            })}

            {BANGLADESH_DISTRICTS.filter((d) => activeDistricts.has(d.name)).map(
              (dist) => {
                const isFiltering = filteredDistrictMap !== null;
                const isDateMatch = filteredDistrictMap
                  ? filteredDistrictMap.has(dist.name)
                  : false;
                const bnName =
                  DISTRICT_BN_MAP[dist.name] ??
                  FEATURED_DISTRICTS[dist.name] ??
                  dist.name;
                const dateCount = filteredDistrictMap?.get(dist.name) ?? 0;

                if (isFiltering && !isDateMatch) {
                  return (
                    <g key={dist.name} className="pointer-events-none opacity-45">
                      <circle cx={dist.cx} cy={dist.cy} r={3} className="fill-background" />
                      <text
                        x={dist.cx + 6}
                        y={dist.cy + 4}
                        className="fill-foreground stroke-background text-[12px] font-medium"
                        style={{ paintOrder: 'stroke', strokeWidth: 2.5 }}
                      >
                        {bnName}
                      </text>
                    </g>
                  );
                }

                if (isDateMatch) {
                  return (
                    <g key={dist.name} className="pointer-events-none">
                      <circle
                        cx={dist.cx}
                        cy={dist.cy}
                        r={16}
                        className="fill-primary/25 animate-ping"
                        style={{ transformOrigin: `${dist.cx}px ${dist.cy}px` }}
                      />
                      <circle
                        cx={dist.cx}
                        cy={dist.cy}
                        r={10}
                        className="fill-primary/25 stroke-background"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={dist.cx}
                        cy={dist.cy}
                        r={5}
                        className="fill-background stroke-primary"
                        strokeWidth={2.5}
                      />
                      <text
                        x={dist.cx + 12}
                        y={dist.cy - 2}
                        className="fill-primary stroke-background text-[16px] font-bold"
                        style={{ paintOrder: 'stroke', strokeWidth: 4 }}
                      >
                        {bnName}
                      </text>
                      <text
                        x={dist.cx + 12}
                        y={dist.cy + 14}
                        className="fill-foreground stroke-background font-num text-[12px] font-bold"
                        style={{
                          paintOrder: 'stroke',
                          strokeWidth: 3,
                          letterSpacing: '0.02em',
                        }}
                      >
                        {num(dateCount)} {t('trees', 'গাছ')}
                      </text>
                    </g>
                  );
                }

                return (
                  <g key={dist.name} className="pointer-events-none">
                    <circle cx={dist.cx} cy={dist.cy} r={4} className="fill-background" />
                    <text
                      x={dist.cx + 7}
                      y={dist.cy + 5}
                      className="fill-foreground stroke-background text-[14px] font-semibold"
                      style={{ paintOrder: 'stroke', strokeWidth: 3 }}
                    >
                      {bnName}
                    </text>
                  </g>
                );
              }
            )}
          </svg>

          <div className="shrink-0 py-1.5">
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
              {!mapSubmittedSearch ? (
                <span className="flex items-center gap-1.5">
                  <i className="inline-block h-2.5 w-2.5 rounded-sm bg-highlight" />{' '}
                  {t('Planted', 'রোপিত')}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 font-semibold text-primary">
                  <i className="inline-block h-2.5 w-2.5 rounded-full bg-primary" />{' '}
                  {dateText(formatIsoToDisplayDate(mapSubmittedSearch.dateIso))}
                </span>
              )}
              <span className="font-num font-semibold text-foreground">
                {hoveredLabel
                  ? `${hoveredLabel} · ${num(hoveredCount)} ${t('trees', 'গাছ')}`
                  : t(
                      'Click a green district to explore',
                      'বিস্তারিত দেখতে সবুজ জেলায় ক্লিক করুন'
                    )}
              </span>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default App;
