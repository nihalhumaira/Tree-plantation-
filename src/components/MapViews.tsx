import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { BANGLADESH_DISTRICTS, DISTRICT_AREAS } from '../data/seedData';
import { buildZoneProjects, getSvgBounds, matchesLocation } from '../lib/geo';
import { locToBn, toBnDigits, toEnDigits } from '../lib/translations';
import type {
  Company,
  Crumb,
  GeoUnit,
  PageId,
  ProjectDetailData,
  Sponsorship,
  UpazilaArea,
} from '../types';
import { AppShell } from './AppShell';
import { ProjectDetailsView } from './ProjectDetailsView';

function SummaryStats({ items }: { items: [string, string | number][] }) {
  return (
    <dl
      className={`grid grid-cols-2 divide-x divide-border/60 border-t border-border/60 pt-2.5 ${
        items.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
      }`}
    >
      {items.map(([label, val], idx) => (
        <div key={label} className={`min-w-0 ${idx === 0 ? 'pr-3 sm:pr-4' : 'pl-3 sm:pl-4'}`}>
          <dt className="truncate text-[11px] uppercase tracking-wider text-muted-foreground">
            {label}
          </dt>
          <dd className="whitespace-nowrap font-num text-sm font-bold leading-snug text-primary sm:text-lg">
            {val}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function MapLegend({ city }: { city?: boolean }) {
  const { t } = useLanguage();
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      <span className="flex items-center gap-1">
        <i className="h-2 w-2 rounded-sm bg-highlight" /> {t('Planted', 'রোপিত')}
      </span>
      {city && (
        <span className="flex items-center gap-1">
          <i className="h-2 w-2 rounded-sm bg-city" />{' '}
          {t('City Corp.', 'সিটি কর্পোরেশন')}
        </span>
      )}
    </div>
  );
}

interface DistrictViewProps {
  name: string;
  bn?: string;
  crumbs: Crumb[];
  sponsorships: Sponsorship[];
  companies: Company[];
  onSelect: (area: UpazilaArea) => void;
  onNavigate: (page: PageId) => void;
  onBack?: () => void;
}

export function DistrictView({
  name,
  crumbs,
  sponsorships,
  companies,
  onSelect,
  onNavigate,
  onBack,
}: DistrictViewProps) {
  const { t, num, loc, speciesName, dateText, statusText, txt } = useLanguage();
  const districtData = DISTRICT_AREAS[name];

  const [hoveredArea, setHoveredArea] = useState<string | null>(null);
  const districtSponsorships = useMemo(
    () => sponsorships.filter((s) => s.districtKey === name),
    [sponsorships, name]
  );
  const companyMap = useMemo(
    () => new Map(companies.map((c) => [c.id, c])),
    [companies]
  );

  const [selectedUpazila, setSelectedUpazila] = useState<string | null>(null);
  const [selectedUnion, setSelectedUnion] = useState<string | null>(null);
  const [selectedVillage, setSelectedVillage] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<Sponsorship | null>(null);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);

  if (!districtData) {
    const outline = BANGLADESH_DISTRICTS.find((d) => d.name === name);
    const bounds = outline
      ? getSvgBounds(outline.d)
      : { ox: 0, oy: 0, side: 100, minX: 0, minY: 0, w: 100, h: 100 };
    const scale = bounds.side / 100;
    const centerX = outline?.cx ?? bounds.ox + bounds.side / 2;
    const centerY = outline?.cy ?? bounds.oy + bounds.side / 2;

    const fullCrumbs: Crumb[] = [...crumbs];
    if (selectedUpazila) {
      fullCrumbs.push({
        label: loc(selectedUpazila),
        onClick: () => {
          setSelectedUnion(null);
          setSelectedVillage(null);
          setSelectedProject(null);
        },
      });
    }
    if (selectedUnion) {
      fullCrumbs.push({
        label: loc(selectedUnion),
        onClick: () => {
          setSelectedVillage(null);
          setSelectedProject(null);
        },
      });
    }
    if (selectedVillage) {
      fullCrumbs.push({
        label: loc(selectedVillage),
        onClick: () => setSelectedProject(null),
      });
    }

    if (selectedProject) {
      const comp = companyMap.get(selectedProject.companyId);
      const compLabel = txt(
        comp?.nameEn || selectedProject.companyNameEn || selectedProject.companyName
      );
      const villageLabel = loc(selectedProject.village);
      return (
        <AppShell
          crumbs={[...fullCrumbs, { label: compLabel }]}
          onNavigate={onNavigate}
          currentPage="map"
          fullScroll
        >
          <ProjectDetailsView
            project={{
              id: selectedProject.id,
              companyName:
                comp?.nameEn || selectedProject.companyNameEn || selectedProject.companyName,
              brandColor: comp?.brandColor || '#0F766E',
              sector: comp?.sector || 'Corporate Sponsor',
              website: comp?.website || '',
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
              `Back to ${villageLabel} projects`,
              `${villageLabel}-এর প্রজেক্ট তালিকায় ফিরুন`
            )}
            onBack={() => setSelectedProject(null)}
          />
        </AppShell>
      );
    }

    if (selectedUpazila && selectedUnion && selectedVillage) {
      const villageProjects = districtSponsorships.filter(
        (s) =>
          matchesLocation(s.upazila, selectedUpazila) &&
          matchesLocation(s.unionOrWard, selectedUnion) &&
          matchesLocation(s.village, selectedVillage)
      );
      const totalVillageTrees = villageProjects.reduce((sum, s) => sum + s.treeCount, 0);
      const activeProj = villageProjects.find((s) => s.id === hoveredItem);
      const unionLabel = loc(selectedUnion);
      const upazilaLabel = loc(selectedUpazila);
      const villageLabel = loc(selectedVillage);

      return (
        <AppShell crumbs={fullCrumbs} onNavigate={onNavigate} currentPage="map">
          <div className="mx-auto grid h-full max-w-7xl grid-rows-[auto_minmax(0,1fr)] gap-5 px-4 py-3 sm:px-8 lg:grid-cols-[1.28fr_0.92fr] lg:grid-rows-1 lg:gap-10 lg:py-2">
            <section className="flex h-[46vh] min-h-[320px] flex-col justify-between gap-2 sm:h-[52vh] sm:min-h-[420px] lg:h-full lg:min-h-0">
              <div>
                <button
                  onClick={() => setSelectedVillage(null)}
                  className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>
                    {t(
                      `Back to ${unionLabel} villages`,
                      `${unionLabel}-এর গ্রাম তালিকায় ফিরুন`
                    )}
                  </span>
                </button>
                <p className="text-[11px] text-muted-foreground">
                  {loc(name)} · {upazilaLabel} · {unionLabel}
                </p>
                <h1 className="font-display text-xl font-bold sm:text-3xl">
                  {villageLabel}
                </h1>
              </div>

              {outline && (
                <svg
                  viewBox={`${bounds.ox} ${bounds.oy} ${bounds.side} ${bounds.side}`}
                  className="min-h-0 w-full flex-1"
                  role="img"
                  aria-label={t(
                    `${villageLabel} sponsor zone map`,
                    `${villageLabel} স্পনসর জোন মানচিত্র`
                  )}
                >
                  <path
                    d={outline.d}
                    className="fill-map/85 stroke-background"
                    strokeWidth={bounds.side * 0.008}
                  />
                  <circle
                    cx={centerX}
                    cy={centerY}
                    r={22 * scale}
                    className="fill-secondary/50"
                  />
                  {villageProjects.map((proj, idx) => {
                    const comp = companyMap.get(proj.companyId);
                    const compTitle = txt(
                      comp?.nameEn || proj.companyNameEn || proj.companyName
                    );
                    const color = comp?.brandColor || '#0F766E';
                    const active = hoveredItem === proj.id;
                    const angle =
                      (idx * 2 * Math.PI) / Math.max(1, villageProjects.length) -
                      Math.PI / 4;
                    const dist = villageProjects.length > 1 ? 11 * scale : 0;
                    const zx = centerX + Math.cos(angle) * dist;
                    const zy = centerY + Math.sin(angle) * dist;

                    return (
                      <g
                        key={proj.id}
                        onMouseEnter={() => setHoveredItem(proj.id)}
                        onMouseLeave={() => setHoveredItem(null)}
                        onClick={() => setSelectedProject(proj)}
                        className="cursor-pointer"
                      >
                        <title>
                          {compTitle} · {num(proj.treeCount)} {t('trees', 'টি গাছ')}
                        </title>
                        <circle
                          cx={zx}
                          cy={zy}
                          r={(active ? 11 : 9) * scale}
                          fill={color}
                          fillOpacity={active ? 0.34 : 0.22}
                          stroke={color}
                          strokeWidth={(active ? 0.9 : 0.6) * scale}
                        />
                        <circle
                          cx={zx}
                          cy={zy}
                          r={(active ? 4.5 : 3.5) * scale}
                          fill={color}
                          stroke="#ffffff"
                          strokeWidth={0.7 * scale}
                        />
                        <text
                          x={zx}
                          y={zy + 7.5 * scale}
                          textAnchor="middle"
                          className="pointer-events-none fill-foreground stroke-background font-bold"
                          style={{
                            fontFamily: 'var(--font-num)',
                            fontSize: 2.9 * scale,
                            paintOrder: 'stroke',
                            strokeWidth: 0.9 * scale,
                            letterSpacing: '0.015em',
                          }}
                        >
                          {compTitle.split(' ')[0]} ({num(proj.treeCount)})
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}

              <div className="shrink-0">
                <div className="mb-1.5 text-center text-xs font-medium text-foreground">
                  {activeProj ? (
                    <span className="font-num">
                      {txt(
                        companyMap.get(activeProj.companyId)?.nameEn ||
                          activeProj.companyNameEn ||
                          activeProj.companyName
                      )}{' '}
                      ·{' '}
                      <strong className="text-primary">
                        {num(activeProj.treeCount)} {t('trees', 'টি গাছ')}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {t(
                        'Click a colored zone or project to view details',
                        'বিস্তারিত দেখতে রঙিন জোন বা প্রজেক্টে ক্লিক করুন'
                      )}
                    </span>
                  )}
                </div>
                <SummaryStats
                  items={[
                    [t('Sponsor Projects', 'স্পনসর প্রজেক্ট'), num(villageProjects.length)],
                    [t('Total Trees Planted', 'মোট রোপিত গাছ'), num(totalVillageTrees)],
                  ]}
                />
              </div>
            </section>

            <section className="flex min-h-[260px] flex-col lg:min-h-0 lg:border-l lg:border-border/60 lg:pl-8">
              <div className="flex shrink-0 items-center justify-between border-b border-border/70 pb-2.5 text-xs text-muted-foreground">
                <span className="font-semibold uppercase tracking-wider text-foreground">
                  {t(`Sponsors in ${villageLabel}`, `${villageLabel}-এ স্পনসরস`)}
                </span>
                <span className="font-num">
                  {num(villageProjects.length)} {t('projects', 'টি প্রজেক্ট')}
                </span>
              </div>
              <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
                {villageProjects.map((proj) => {
                  const comp = companyMap.get(proj.companyId);
                  const compLabel = txt(
                    comp?.nameEn || proj.companyNameEn || proj.companyName
                  );
                  const active = hoveredItem === proj.id;
                  return (
                    <li
                      key={proj.id}
                      onMouseEnter={() => setHoveredItem(proj.id)}
                      onMouseLeave={() => setHoveredItem(null)}
                      onClick={() => setSelectedProject(proj)}
                      className={`group flex items-center justify-between gap-3 px-2 py-3 transition-colors cursor-pointer ${
                        active ? 'bg-secondary/50' : 'hover:bg-secondary/30'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-background"
                          style={{ backgroundColor: comp?.brandColor || '#0F766E' }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-foreground">
                            {compLabel}
                          </div>
                          <div className="truncate text-[11px] text-muted-foreground">
                            <span className="font-num">{dateText(proj.plantedDate)}</span> ·{' '}
                            {statusText(proj.status)} ·{' '}
                            {proj.species.slice(0, 3).map(speciesName).join(', ')}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-num text-sm font-bold text-primary">
                          {num(proj.treeCount)} {t('trees', 'টি গাছ')}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </AppShell>
      );
    }

    const filtered = districtSponsorships.filter(
      (s) =>
        !(
          (selectedUpazila && !matchesLocation(s.upazila, selectedUpazila)) ||
          (selectedUnion && !matchesLocation(s.unionOrWard, selectedUnion))
        )
    );
    const listLabel = selectedUpazila
      ? selectedUnion
        ? t('Villages', 'গ্রাম সমূহ')
        : t('Unions & Wards', 'ইউনিয়ন ও ওয়ার্ড')
      : t('Upazilas & Areas', 'উপজেলা ও এলাকা');

    const grouped = new Map<string, number>();
    for (const s of filtered) {
      const key = selectedUpazila
        ? selectedUnion
          ? s.village
          : s.unionOrWard || s.village
        : s.upazila;
      grouped.set(key, (grouped.get(key) ?? 0) + s.treeCount);
    }

    const entries = Array.from(grouped.entries())
      .map(([label, trees]) => ({ label, trees }))
      .sort((a, b) => b.trees - a.trees);
    const totalTrees = entries.reduce((sum, entry) => sum + entry.trees, 0);

    const handleDrill = (label: string) => {
      if (selectedUpazila) {
        if (selectedUnion) {
          setSelectedVillage(label);
        } else {
          setSelectedUnion(label);
        }
      } else {
        setSelectedUpazila(label);
      }
      setHoveredItem(null);
    };

    return (
      <AppShell crumbs={fullCrumbs} onNavigate={onNavigate} currentPage="map">
        <div className="mx-auto grid h-full max-w-7xl grid-rows-[auto_minmax(0,1fr)] gap-5 px-4 py-3 sm:px-8 lg:grid-cols-[1.28fr_0.92fr] lg:grid-rows-1 lg:gap-10 lg:py-2">
          <section className="flex h-[46vh] min-h-[320px] flex-col justify-between gap-2 sm:h-[52vh] sm:min-h-[420px] lg:h-full lg:min-h-0">
            <div>
              <button
                type="button"
                onClick={() => {
                  if (selectedUnion) {
                    setSelectedUnion(null);
                  } else if (selectedUpazila) {
                    setSelectedUpazila(null);
                  } else if (onBack) {
                    onBack();
                  } else {
                    crumbs[0]?.onClick?.();
                  }
                  setHoveredItem(null);
                }}
                className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>
                  {selectedUpazila || selectedUnion
                    ? loc(selectedUnion ? selectedUpazila ?? '' : name)
                    : t('Back to Map', 'মানচিত্রে ফিরুন')}
                </span>
              </button>
              <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
                {loc(selectedUnion || selectedUpazila || name)}
              </h1>
            </div>

            {outline && (
              <svg
                viewBox={`${bounds.ox} ${bounds.oy} ${bounds.side} ${bounds.side}`}
                className="min-h-0 w-full flex-1"
                role="img"
                aria-label={t(`Map of ${loc(name)}`, `${loc(name)}-এর মানচিত্র`)}
              >
                <path
                  d={outline.d}
                  className="fill-highlight/70 stroke-background"
                  strokeWidth={bounds.side * 0.008}
                />
                {entries.map((entry, idx) => {
                  const angle = (idx * 2 * Math.PI) / Math.max(1, entries.length);
                  const radius = entries.length > 1 ? 10 * scale : 0;
                  const px = centerX + Math.cos(angle) * radius;
                  const py = centerY + Math.sin(angle) * radius;
                  const active = hoveredItem === entry.label;
                  const bnLabel = locToBn(entry.label);

                  return (
                    <g
                      key={entry.label}
                      onMouseEnter={() => setHoveredItem(entry.label)}
                      onMouseLeave={() => setHoveredItem(null)}
                      onClick={() => handleDrill(entry.label)}
                      className="cursor-pointer"
                    >
                      <title>
                        {bnLabel} · {num(entry.trees)} {t('trees', 'টি গাছ')}
                      </title>
                      <circle
                        cx={px}
                        cy={py}
                        r={(active ? 4.8 : 3.8) * scale}
                        className="fill-primary stroke-background transition-all"
                        strokeWidth={0.6 * scale}
                      />
                      <text
                        x={px + 5 * scale}
                        y={py + 1.2 * scale}
                        className="pointer-events-none fill-foreground stroke-background font-semibold"
                        style={{
                          fontSize: 3.1 * scale,
                          paintOrder: 'stroke',
                          strokeWidth: 0.8 * scale,
                        }}
                      >
                        {bnLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}

            <SummaryStats
              items={[
                [t(`Total ${listLabel}`, `মোট ${listLabel}`), num(entries.length)],
                [t('Total Trees Planted', 'মোট রোপিত গাছ'), num(totalTrees)],
              ]}
            />
          </section>

          <section className="flex min-h-[260px] flex-col lg:min-h-0 lg:border-l lg:border-border/60 lg:pl-8">
            <div className="flex shrink-0 items-center justify-between border-b border-border/70 pb-2.5 text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-foreground">
                {listLabel}
              </span>
              <span className="font-num">
                {num(entries.length)} {t('areas', 'টি এলাকা')}
              </span>
            </div>
            <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
              {entries.map((entry) => {
                const active = hoveredItem === entry.label;
                return (
                  <li key={entry.label}>
                    <button
                      onMouseEnter={() => setHoveredItem(entry.label)}
                      onMouseLeave={() => setHoveredItem(null)}
                      onClick={() => handleDrill(entry.label)}
                      className={`group flex w-full items-center justify-between gap-3 px-2 py-3 text-left transition-colors cursor-pointer ${
                        active ? 'bg-secondary/50' : 'hover:bg-secondary/30'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-highlight" />
                        <span className="truncate text-sm font-semibold text-foreground">
                          {loc(entry.label)}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-num text-sm font-bold text-primary">
                          {num(entry.trees)} {t('trees', 'টি গাছ')}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </AppShell>
    );
  }

  const areas = [...districtData.upazilas]
    .map((u) => {
      const extra = districtSponsorships
        .filter((s) => matchesLocation(s.upazila, u.name))
        .reduce((sum, s) => sum + s.treeCount, 0);
      return { ...u, trees: u.trees + extra };
    })
    .sort((a, b) => Number(!!b.city) - Number(!!a.city) || b.trees - a.trees);

  const totalTrees = areas.reduce((sum, u) => sum + u.trees, 0);
  const nonCity = areas.filter((u) => !u.city);
  const plantedUpazilas = nonCity.filter((u) => u.trees > 0).length;
  const hasCity = areas.some((u) => u.city);
  const activeUnit = areas.find((u) => u.name === hoveredArea);

  return (
    <AppShell crumbs={crumbs} onNavigate={onNavigate} currentPage="map">
      <div className="mx-auto grid h-full max-w-7xl grid-rows-[auto_minmax(0,1fr)] gap-5 px-4 py-3 sm:px-8 lg:grid-cols-[1.28fr_0.92fr] lg:grid-rows-1 lg:gap-10 lg:py-2">
        <section className="flex h-[46vh] min-h-[320px] flex-col justify-between gap-2 sm:h-[52vh] sm:min-h-[420px] lg:h-full lg:min-h-0">
          <div>
            <button
              type="button"
              onClick={onBack ?? crumbs[0]?.onClick}
              className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('Back', 'ফিরে যান')}</span>
            </button>
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="font-display text-xl font-bold sm:text-3xl">{loc(name)}</h1>
              <MapLegend city={hasCity} />
            </div>
          </div>

          <svg
            viewBox={`0 0 ${districtData.w} ${districtData.h}`}
            className="min-h-0 w-full flex-1"
            role="img"
            aria-label={t(`Map of ${loc(name)}`, `${loc(name)}-এর মানচিত্র`)}
          >
            {areas.map((u) => {
              const hasTrees = u.trees > 0;
              const isHovered = hoveredArea === u.name;
              const fillClass = u.city
                ? isHovered
                  ? 'fill-city-strong'
                  : 'fill-city'
                : hasTrees
                ? isHovered
                  ? 'fill-highlight-strong'
                  : 'fill-highlight'
                : isHovered
                ? 'fill-map-hover'
                : 'fill-map';

              return (
                <path
                  key={u.name}
                  d={u.d}
                  strokeWidth={1.5}
                  onMouseEnter={() => setHoveredArea(u.name)}
                  onMouseLeave={() => setHoveredArea(null)}
                  onClick={() => hasTrees && onSelect(u)}
                  className={`stroke-background transition-colors duration-200 ${
                    hasTrees ? 'cursor-pointer' : ''
                  } ${fillClass}`}
                >
                  <title>
                    {u.name} · {num(u.trees)} {t('trees', 'টি গাছ')}
                  </title>
                </path>
              );
            })}

            {areas.map((u) =>
              u.city ? (
                <g
                  key={u.name}
                  className={u.trees > 0 ? 'cursor-pointer' : 'pointer-events-none'}
                  onMouseEnter={() => setHoveredArea(u.name)}
                  onMouseLeave={() => setHoveredArea(null)}
                  onClick={() => u.trees > 0 && onSelect(u)}
                >
                  <circle
                    cx={u.cx}
                    cy={u.cy}
                    r={6}
                    className="fill-city stroke-background"
                    strokeWidth={1.5}
                  />
                  <text
                    x={u.cx + 9}
                    y={u.cy + 4}
                    className="fill-foreground stroke-background text-[11px] font-bold"
                    style={{ paintOrder: 'stroke', strokeWidth: 3 }}
                  >
                    {u.name.replace(' কর্পোরেশন', '')}
                  </text>
                </g>
              ) : (
                <text
                  key={u.name}
                  x={u.cx}
                  y={u.cy}
                  textAnchor="middle"
                  className={`pointer-events-none text-[11px] font-semibold ${
                    u.trees > 0 ? 'fill-primary-foreground' : 'fill-muted-foreground'
                  }`}
                >
                  {u.name}
                </text>
              )
            )}
          </svg>

          <div className="shrink-0">
            {activeUnit && (
              <div className="mb-1.5 text-center text-xs font-semibold text-foreground font-num">
                {loc(activeUnit.name)} ·{' '}
                <span className="text-primary">
                  {num(activeUnit.trees)} {t('trees', 'টি গাছ')}
                </span>
              </div>
            )}
            <SummaryStats
              items={[
                [
                  t('Planted Upazilas', 'রোপিত উপজেলা'),
                  `${num(plantedUpazilas)} / ${num(nonCity.length)}`,
                ],
                [t('Total Trees Planted', 'মোট রোপিত গাছ'), num(totalTrees)],
              ]}
            />
          </div>
        </section>

        <section className="flex min-h-[260px] flex-col lg:min-h-0 lg:border-l lg:border-border/60 lg:pl-8">
          <div className="flex shrink-0 items-center justify-between border-b border-border/70 pb-2.5 text-xs text-muted-foreground">
            <span className="font-semibold uppercase tracking-wider text-foreground">
              {t('Upazilas & City Areas', 'উপজেলা ও সিটি এলাকা')}
            </span>
            <span className="font-num">
              {num(areas.length)} {t('areas', 'টি এলাকা')}
            </span>
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
            {areas.map((u) => {
              const hasTrees = u.trees > 0;
              const isHovered = hoveredArea === u.name;
              return (
                <li
                  key={u.name}
                  onMouseEnter={() => setHoveredArea(u.name)}
                  onMouseLeave={() => setHoveredArea(null)}
                  onClick={() => hasTrees && onSelect(u)}
                  className={`group flex items-center justify-between gap-3 px-2 py-2.5 transition-colors ${
                    hasTrees ? 'cursor-pointer' : 'opacity-60'
                  } ${
                    isHovered
                      ? 'bg-secondary/50'
                      : hasTrees
                      ? 'hover:bg-secondary/30'
                      : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        hasTrees
                          ? u.city
                            ? 'bg-city'
                            : 'bg-highlight'
                          : 'bg-map-hover'
                      }`}
                    />
                    <span className="truncate text-sm font-semibold text-foreground">
                      {loc(u.name)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-num text-sm font-bold text-primary">
                      {num(u.trees)} {t('trees', 'টি গাছ')}
                    </span>
                    {hasTrees && (
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}

interface AreaViewProps {
  districtKey: string;
  upazilaName: string;
  title: string;
  subtitle: string;
  area: UpazilaArea;
  units: GeoUnit[];
  focus?: GeoUnit;
  childLabel: string;
  crumbs: Crumb[];
  sponsorships: Sponsorship[];
  companies: Company[];
  onSelect: (unit: GeoUnit) => void;
  onNavigate: (page: PageId) => void;
  onBack?: () => void;
}

export function AreaView({
  title,
  subtitle,
  area,
  units,
  focus,
  childLabel,
  crumbs,
  onSelect,
  onNavigate,
  onBack,
}: AreaViewProps) {
  const { lang, t, num, loc } = useLanguage();
  const [hoveredName, setHoveredName] = useState<string | null>(null);

  const bounds = getSvgBounds(area.d);
  const scale = bounds.side / 100;
  const totalTrees = units.reduce((sum, u) => sum + u.trees, 0);
  const plantedCount = units.filter((u) => u.trees > 0).length;
  const isWard = units[0]?.kind === 'ward';
  const activeUnit = units.find((u) => u.name === hoveredName);
  const sortedUnits = useMemo(
    () => [...units].sort((a, b) => b.trees - a.trees),
    [units]
  );

  return (
    <AppShell crumbs={crumbs} onNavigate={onNavigate} currentPage="map">
      <div className="mx-auto grid h-full max-w-7xl grid-rows-[auto_minmax(0,1fr)] gap-5 px-4 py-3 sm:px-8 lg:grid-cols-[1.28fr_0.92fr] lg:grid-rows-1 lg:gap-10 lg:py-2">
        <section className="flex h-[46vh] min-h-[320px] flex-col justify-between gap-2 sm:h-[52vh] sm:min-h-[420px] lg:h-full lg:min-h-0">
          <div>
            <button
              type="button"
              onClick={onBack ?? crumbs[crumbs.length - 2]?.onClick}
              className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('Back', 'ফিরে যান')}</span>
            </button>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">{subtitle}</p>
                <h1 className="truncate font-display text-xl font-bold sm:text-3xl">
                  {title}
                </h1>
              </div>
              <MapLegend />
            </div>
          </div>

          <svg
            viewBox={`${bounds.ox} ${bounds.oy} ${bounds.side} ${bounds.side}`}
            className="min-h-0 w-full flex-1"
            role="img"
            aria-label={t(`Map of ${title}`, `${title}-এর মানচিত্র`)}
          >
            <path
              d={area.d}
              strokeWidth={0.5 * scale}
              className={`${
                focus ? 'fill-map' : isWard ? 'fill-city/85' : 'fill-highlight/80'
              } stroke-background`}
            />
            {focus && (
              <circle
                cx={focus.x}
                cy={focus.y}
                r={18 * scale}
                className="fill-highlight/45"
              />
            )}
            {units.map((u, idx) => {
              const hasTrees = u.trees > 0;
              const active = hoveredName === u.name;
              const rawBadge = u.name.match(/[০-৯0-9]+/)?.[0] ?? String(idx + 1);
              const wardBadge =
                lang === 'bn' ? toBnDigits(rawBadge) : toEnDigits(rawBadge);

              return (
                <g
                  key={u.name}
                  className={hasTrees ? 'cursor-pointer' : ''}
                  onMouseEnter={() => setHoveredName(u.name)}
                  onMouseLeave={() => setHoveredName(null)}
                  onClick={() => hasTrees && onSelect(u)}
                >
                  <title>
                    {loc(u.name)} · {num(u.trees)} {t('trees', 'টি গাছ')}
                  </title>
                  <circle
                    cx={u.x}
                    cy={u.y}
                    r={(isWard ? (active ? 2.8 : 2.1) : active ? 2.6 : 1.8) * scale}
                    className={`${
                      hasTrees
                        ? isWard
                          ? 'fill-highlight'
                          : 'fill-primary'
                        : 'fill-map-hover'
                    } stroke-background transition-all`}
                    strokeWidth={0.45 * scale}
                  />
                  <text
                    x={isWard ? u.x : u.x + 3 * scale}
                    y={isWard ? u.y : u.y + 1.1 * scale}
                    textAnchor={isWard ? 'middle' : 'start'}
                    dominantBaseline={isWard ? 'central' : undefined}
                    className={`pointer-events-none font-semibold ${
                      isWard
                        ? hasTrees
                          ? 'fill-primary-foreground'
                          : 'fill-foreground'
                        : 'fill-foreground stroke-background'
                    }`}
                    style={
                      isWard
                        ? {
                            fontFamily: 'var(--font-num)',
                            fontSize: 2.0 * scale,
                            fontVariantNumeric: 'tabular-nums lining-nums',
                          }
                        : {
                            fontSize: 3.2 * scale,
                            paintOrder: 'stroke',
                            strokeWidth: 0.8 * scale,
                          }
                    }
                  >
                    {isWard ? wardBadge : locToBn(u.name)}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="shrink-0">
            {activeUnit && (
              <div className="mb-1.5 text-center text-xs font-semibold text-foreground font-num">
                {loc(activeUnit.name)} ·{' '}
                <span className="text-primary">
                  {num(activeUnit.trees)} {t('trees', 'টি গাছ')}
                </span>
              </div>
            )}
            <SummaryStats
              items={[
                [
                  t(`Planted ${childLabel}s`, `রোপিত ${childLabel}`),
                  `${num(plantedCount)} / ${num(units.length)}`,
                ],
                [t('Total Trees Planted', 'মোট রোপিত গাছ'), num(totalTrees)],
              ]}
            />
          </div>
        </section>

        <section className="flex min-h-[260px] flex-col lg:min-h-0 lg:border-l lg:border-border/60 lg:pl-8">
          <div className="flex shrink-0 items-center justify-between border-b border-border/70 pb-2.5 text-xs text-muted-foreground">
            <span className="font-semibold uppercase tracking-wider text-foreground">
              {t(`${childLabel} List`, `${childLabel} তালিকা`)}
            </span>
            <span className="font-num">
              {num(units.length)} {t('total', 'টি')}
            </span>
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
            {sortedUnits.map((u) => {
              const hasTrees = u.trees > 0;
              const active = hoveredName === u.name;
              return (
                <li
                  key={u.name}
                  onMouseEnter={() => setHoveredName(u.name)}
                  onMouseLeave={() => setHoveredName(null)}
                  onClick={() => hasTrees && onSelect(u)}
                  className={`group flex items-center justify-between gap-3 px-2 py-2.5 transition-colors ${
                    hasTrees ? 'cursor-pointer' : 'opacity-60'
                  } ${
                    active
                      ? 'bg-secondary/50'
                      : hasTrees
                      ? 'hover:bg-secondary/30'
                      : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        hasTrees ? 'bg-highlight' : 'bg-map-hover'
                      }`}
                    />
                    <span className="truncate text-sm font-semibold text-foreground">
                      {loc(u.name)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-num text-sm font-bold text-primary">
                      {num(u.trees)} {t('trees', 'টি গাছ')}
                    </span>
                    {hasTrees && (
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}

interface RecordViewProps {
  districtKey: string;
  upazilaName: string;
  unionOrWardName: string;
  unit: GeoUnit;
  place: string;
  area: UpazilaArea;
  crumbs: Crumb[];
  sponsorships: Sponsorship[];
  companies: Company[];
  selectedProjectId?: string | null;
  onSelectProjectId?: (id: string | null) => void;
  onNavigate: (page: PageId) => void;
  onBack?: () => void;
}

export function RecordView({
  districtKey,
  upazilaName,
  unionOrWardName,
  unit,
  place,
  area,
  crumbs,
  sponsorships,
  companies,
  selectedProjectId,
  onSelectProjectId,
  onNavigate,
  onBack,
}: RecordViewProps) {
  const { t, num, loc, speciesName, dateText, statusText, txt } = useLanguage();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [internalProject, setInternalProject] = useState<ProjectDetailData | null>(null);

  const projects = useMemo(
    () =>
      buildZoneProjects(
        districtKey,
        upazilaName,
        unionOrWardName,
        unit,
        sponsorships,
        companies
      ),
    [districtKey, upazilaName, unionOrWardName, unit, sponsorships, companies]
  );

  const isProjectControlled = onSelectProjectId !== undefined;
  const selectedProject = isProjectControlled
    ? projects.find((p) => p.id === selectedProjectId) ?? null
    : internalProject;

  const openProject = (proj: ProjectDetailData) => {
    if (isProjectControlled) {
      onSelectProjectId(proj.id);
    } else {
      setInternalProject(proj);
    }
  };

  const closeProject = () => {
    if (isProjectControlled) {
      onSelectProjectId(null);
    } else {
      setInternalProject(null);
    }
  };

  const bounds = getSvgBounds(area.d);
  const scale = bounds.side / 100;
  const center =
    unit.x && unit.y
      ? { x: unit.x, y: unit.y }
      : { x: bounds.ox + bounds.side / 2, y: bounds.oy + bounds.side / 2 };

  const zones = useMemo(() => {
    const count = projects.length;
    const dist = count === 1 ? 0 : 12 * scale;
    return projects.map((zone, idx) => {
      const angle = (idx * 2 * Math.PI) / Math.max(1, count) - Math.PI / 4;
      return {
        zone,
        zx: center.x + Math.cos(angle) * dist,
        zy: center.y + Math.sin(angle) * dist,
      };
    });
  }, [projects, center.x, center.y, scale]);

  const totalTrees = projects.reduce((sum, p) => sum + p.treeCount, 0);

  if (selectedProject) {
    const compName = txt(selectedProject.companyName);
    const updatedCrumbs: Crumb[] = [
      ...crumbs.map((c, idx) =>
        idx === crumbs.length - 1 ? { ...c, onClick: closeProject } : c
      ),
      { label: compName },
    ];
    return (
      <AppShell
        crumbs={updatedCrumbs}
        onNavigate={onNavigate}
        currentPage="map"
        fullScroll
      >
        <ProjectDetailsView
          project={{
            id: selectedProject.id,
            companyName: selectedProject.companyName,
            brandColor: selectedProject.brandColor,
            sector: selectedProject.sector,
            website: selectedProject.website,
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
            `Back to ${loc(unit.name)} zones`,
            `${loc(unit.name)}-এর জোন তালিকায় ফিরুন`
          )}
          onBack={onBack ?? closeProject}
        />
      </AppShell>
    );
  }

  const activeZone = projects.find((p) => p.id === hoveredId);

  return (
    <AppShell crumbs={crumbs} onNavigate={onNavigate} currentPage="map">
      <div className="mx-auto grid h-full max-w-7xl grid-rows-[auto_minmax(0,1fr)] gap-5 px-4 py-3 sm:px-8 lg:grid-cols-[1.28fr_0.92fr] lg:grid-rows-1 lg:gap-10 lg:py-2">
        <section className="flex h-[46vh] min-h-[320px] flex-col justify-between gap-2 sm:h-[52vh] sm:min-h-[420px] lg:h-full lg:min-h-0">
          <div>
            <button
              type="button"
              onClick={onBack ?? crumbs[crumbs.length - 2]?.onClick}
              className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('Back', 'ফিরে যান')}</span>
            </button>
            <p className="text-[11px] text-muted-foreground">{place}</p>
            <h1 className="font-display text-xl font-bold sm:text-3xl">
              {loc(unit.name)}
            </h1>
          </div>

          <svg
            viewBox={`${bounds.ox} ${bounds.oy} ${bounds.side} ${bounds.side}`}
            className="min-h-0 w-full flex-1"
            role="img"
            aria-label={t(
              `${loc(unit.name)} sponsor zones map`,
              `${loc(unit.name)} স্পনসর জোন মানচিত্র`
            )}
          >
            <path
              d={area.d}
              strokeWidth={0.6 * scale}
              className="fill-map/85 stroke-background"
            />
            <circle
              cx={center.x}
              cy={center.y}
              r={24 * scale}
              className="fill-secondary/50"
            />
            {zones.map(({ zone, zx, zy }) => {
              const active = hoveredId === zone.id;
              const compTitle = txt(zone.companyName);
              return (
                <g
                  key={zone.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(zone.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => openProject(zone)}
                >
                  <title>
                    {compTitle} · {num(zone.treeCount)} {t('trees', 'টি গাছ')}
                  </title>
                  <circle
                    cx={zx}
                    cy={zy}
                    r={(active ? 11.5 : 9.5) * scale}
                    fill={zone.brandColor}
                    fillOpacity={active ? 0.34 : 0.22}
                    stroke={zone.brandColor}
                    strokeWidth={(active ? 0.9 : 0.6) * scale}
                    className="transition-all duration-200"
                  />
                  <circle
                    cx={zx}
                    cy={zy}
                    r={(active ? 4.8 : 3.8) * scale}
                    fill={zone.brandColor}
                    stroke="#ffffff"
                    strokeWidth={0.7 * scale}
                    className="transition-all duration-200"
                  />
                  <text
                    x={zx}
                    y={zy + 7.5 * scale}
                    textAnchor="middle"
                    className="pointer-events-none fill-foreground stroke-background font-bold"
                    style={{
                      fontFamily: 'var(--font-num)',
                      fontSize: 2.9 * scale,
                      paintOrder: 'stroke',
                      strokeWidth: 0.9 * scale,
                      letterSpacing: '0.015em',
                    }}
                  >
                    {compTitle.split(' ')[0]} ({num(zone.treeCount)})
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="shrink-0">
            <div className="mb-1.5 text-center text-xs font-medium text-foreground">
              {activeZone ? (
                <span className="font-num">
                  {txt(activeZone.companyName)} ·{' '}
                  <strong className="text-primary">
                    {num(activeZone.treeCount)} {t('trees', 'টি গাছ')}
                  </strong>
                </span>
              ) : (
                <span className="text-muted-foreground">
                  {t(
                    'Click a colored zone or sponsor to view details',
                    'বিস্তারিত দেখতে রঙিন জোন বা স্পনসরে ক্লিক করুন'
                  )}
                </span>
              )}
            </div>
            <SummaryStats
              items={[
                [t('Sponsor Companies', 'স্পনসর কোম্পানি'), num(projects.length)],
                [t('Total Trees Planted', 'মোট রোপিত গাছ'), num(totalTrees)],
              ]}
            />
          </div>
        </section>

        <section className="flex min-h-[260px] flex-col lg:min-h-0 lg:border-l lg:border-border/60 lg:pl-8">
          <div className="flex shrink-0 items-center justify-between border-b border-border/70 pb-2.5 text-xs text-muted-foreground">
            <span className="font-semibold uppercase tracking-wider text-foreground">
              {t(`Sponsors in ${loc(unit.name)}`, `${loc(unit.name)}-এ স্পনসরস`)}
            </span>
            <span className="font-num">
              {num(projects.length)} {t('projects', 'টি প্রজেক্ট')}
            </span>
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
            {projects.map((proj) => {
              const active = hoveredId === proj.id;
              return (
                <li
                  key={proj.id}
                  onMouseEnter={() => setHoveredId(proj.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => openProject(proj)}
                  className={`group flex items-center justify-between gap-3 px-2 py-3 transition-colors cursor-pointer ${
                    active ? 'bg-secondary/50' : 'hover:bg-secondary/30'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-background"
                      style={{ backgroundColor: proj.brandColor }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">
                        {txt(proj.companyName)}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        <span className="font-num">{dateText(proj.plantedDate)}</span> ·{' '}
                        {statusText(proj.status)} ·{' '}
                        {proj.species.slice(0, 3).map(speciesName).join(', ')}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-num text-sm font-bold text-primary">
                      {num(proj.treeCount)} {t('trees', 'টি গাছ')}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
