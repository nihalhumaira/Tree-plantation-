import { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Images,
  MapPin,
  Sprout,
  Trees,
  Users,
} from 'lucide-react';
import plantation1 from '../assets/images/plantation-1.jpg';
import plantation2 from '../assets/images/plantation-2.jpg';
import plantation3 from '../assets/images/plantation-3.jpg';
import plantation4 from '../assets/images/plantation-4.jpg';
import plantation5 from '../assets/images/plantation-5.jpg';
import plantation6 from '../assets/images/plantation-6.jpg';
import { useLanguage } from '../context/LanguageContext';
import { BANGLADESH_DISTRICTS } from '../data/seedData';
import {
  buildDefaultInspections,
  buildSpeciesBreakdown,
  getSvgBounds,
} from '../lib/geo';
import type { InspectionCondition, ProjectDetailData } from '../types';
import { Dialog, DialogContent, DialogTitle } from './Dialog';

export const PRESET_PHOTOS = [
  plantation1,
  plantation2,
  plantation3,
  plantation4,
  plantation5,
  plantation6,
];

const FALLBACK_VIDEO_URL =
  '/__l5e/assets-v1/d2bc1b59-d3ae-47d9-95cd-f45c92d20c13/plantation-video.mp4';

export function resolvePhotoUrl(ref: string | undefined, fallbackIdx = 0): string {
  if (!ref) return PRESET_PHOTOS[fallbackIdx % PRESET_PHOTOS.length];
  const trimmed = ref.trim();
  const match = trimmed.match(/^preset:([0-5])$/);
  if (match) {
    return PRESET_PHOTOS[Number(match[1])] ?? PRESET_PHOTOS[0];
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return PRESET_PHOTOS[fallbackIdx % PRESET_PHOTOS.length];
}

function sanitizeUrl(raw: string | undefined): string | null {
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

function conditionColorClass(condition: InspectionCondition): string {
  if (condition === 'excellent') return 'text-primary';
  if (condition === 'good') return 'text-primary/90';
  if (condition === 'fair') return 'text-amber-700';
  return 'text-destructive';
}

interface LightboxState {
  photos: { src: string; caption: string }[];
  index: number;
}

interface ProjectDetailsViewProps {
  project: ProjectDetailData;
  backLabel: string;
  onBack: () => void;
}

export function ProjectDetailsView({
  project,
  backLabel,
  onBack,
}: ProjectDetailsViewProps) {
  const {
    t,
    num,
    padNum,
    loc,
    speciesName,
    dateText,
    statusText,
    stageText,
    conditionText,
    txt,
  } = useLanguage();

  const [selectedThumbs, setSelectedThumbs] = useState<Record<number, number>>({});
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const districtOutline = BANGLADESH_DISTRICTS.find(
    (d) => d.name === project.districtKey
  );
  const bounds = districtOutline
    ? getSvgBounds(districtOutline.d)
    : { ox: 0, oy: 0, side: 100 };
  const unit = bounds.side / 100;

  const websiteUrl = sanitizeUrl(project.website);
  const videoUrl = sanitizeUrl(project.videoUrl) || FALLBACK_VIDEO_URL;
  const companyTitle = txt(project.companyName);
  const villageTitle = loc(project.village);
  const unionTitle = loc(project.unionOrWard);
  const upazilaTitle = loc(project.upazila);
  const districtTitle = loc(project.districtKey);

  const breakdown = buildSpeciesBreakdown(
    project.treeCount,
    project.species,
    project.speciesBreakdown
  );
  const inspections = buildDefaultInspections(
    project.treeCount,
    project.plantedDate,
    project.survivalRate,
    project.inspections
  );
  const latestInspection = inspections[inspections.length - 1];
  const survivingTrees = latestInspection
    ? Math.min(project.treeCount, Math.max(0, latestInspection.survivingTrees))
    : Math.round((project.treeCount * project.survivalRate) / 100);
  const survivalPct =
    project.treeCount > 0
      ? Math.round((survivingTrees / project.treeCount) * 100)
      : project.survivalRate;
  const plantedTime = project.plantedTime?.trim() || '10:30 AM';
  const attendeesText =
    project.attendees?.trim() ||
    `${project.coordinator}, ${project.localPartner}, ${project.companyName} CSR Team & Local Volunteers`;
  const galleryPhotos =
    project.photoUrls && project.photoUrls.length > 0
      ? project.photoUrls.map((p, idx) => resolvePhotoUrl(p, idx))
      : PRESET_PHOTOS;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-primary cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{backLabel}</span>
      </button>

      <header className="mt-4 flex flex-col justify-between gap-5 border-b border-border/80 pb-6 sm:flex-row sm:items-end">
        <div className="flex items-start gap-4 min-w-0">
          {districtOutline && (
            <div className="hidden h-16 w-16 shrink-0 sm:block">
              <svg
                viewBox={`${bounds.ox} ${bounds.oy} ${bounds.side} ${bounds.side}`}
                className="h-full w-full"
                role="img"
                aria-label={districtTitle}
              >
                <path
                  d={districtOutline.d}
                  className="fill-highlight stroke-background"
                  strokeWidth={1.5 * unit}
                />
                <circle
                  cx={districtOutline.cx}
                  cy={districtOutline.cy}
                  r={3.8 * unit}
                  className="fill-primary stroke-background"
                  strokeWidth={unit}
                />
              </svg>
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>
                {villageTitle}, {unionTitle} · {upazilaTitle}, {districtTitle}
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              {villageTitle} — {companyTitle}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: project.brandColor }}
                />
                {txt(project.sector)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-primary">
                {statusText(project.status)}
              </span>
              {websiteUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    {t('Sponsor Website', 'স্পনসর ওয়েবসাইট')}{' '}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-y-4 border-b border-border/80 py-5 sm:grid-cols-4 sm:gap-y-0 sm:divide-x sm:divide-border/60">
        <div className="min-w-0 pr-4 sm:pr-6">
          <dt className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            {t('Total Trees Planted', 'মোট রোপিত গাছ')}
          </dt>
          <dd className="mt-1 font-num text-xl font-bold text-primary sm:text-2xl">
            {num(project.treeCount)}{' '}
            <span className="text-xs font-normal text-muted-foreground">
              {t('trees', 'টি গাছ')}
            </span>
          </dd>
        </div>

        <div className="min-w-0 pl-4 sm:px-6">
          <dt className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            {t('Surviving Trees', 'বর্তমানে জীবিত গাছ')}
          </dt>
          <dd className="mt-1 font-num text-xl font-bold text-primary sm:text-2xl">
            {num(survivingTrees)}{' '}
            <span className="text-xs font-normal text-muted-foreground">
              {t('trees', 'টি গাছ')}
            </span>
          </dd>
        </div>

        <div className="min-w-0 pr-4 pt-3 border-t border-border/50 sm:border-t-0 sm:pt-0 sm:px-6">
          <dt className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            {t('Survival Rate', 'টিকে থাকার হার')}
          </dt>
          <dd className="mt-1 font-num text-xl font-bold text-foreground sm:text-2xl">
            {num(survivalPct)}%
          </dd>
        </div>

        <div className="min-w-0 pl-4 pt-3 border-t border-border/50 sm:border-t-0 sm:pt-0 sm:pl-6">
          <dt className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            {t('Planting Date & Time', 'রোপণের তারিখ ও সময়')}
          </dt>
          <dd className="mt-1 font-num text-sm font-bold text-foreground sm:text-base">
            {dateText(project.plantedDate)}
            <span className="block text-xs font-normal text-muted-foreground">
              {dateText(plantedTime)}
            </span>
          </dd>
        </div>
      </dl>

      <div className="grid gap-8 border-b border-border/80 py-8 lg:grid-cols-12 lg:gap-10">
        <section className="flex flex-col justify-between lg:col-span-5 lg:border-r lg:border-border/60 lg:pr-10">
          <div>
            <div className="flex items-baseline justify-between border-b border-border/70 pb-3">
              <div className="flex items-center gap-2">
                <Trees className="h-4 w-4 text-primary" />
                <h2 className="font-display text-lg font-bold text-foreground">
                  {t('Planted Tree Species & Count', 'রোপিত গাছের জাত ও সংখ্যা')}
                </h2>
              </div>
              <span className="font-num text-xs font-semibold text-muted-foreground">
                {num(breakdown.length)} {t('species', 'প্রজাতি')}
              </span>
            </div>

            <ul className="divide-y divide-border/50">
              {breakdown.map((sp) => {
                const pct =
                  project.treeCount > 0
                    ? Math.min(100, Math.round((sp.count / project.treeCount) * 100))
                    : 0;
                return (
                  <li key={sp.name} className="py-3">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-semibold text-foreground">
                        {speciesName(sp.name)}
                      </span>
                      <span className="font-num font-bold text-primary">
                        {num(sp.count)} {t('trees', 'টি গাছ')}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 w-full overflow-hidden bg-border/50">
                      <div
                        className="h-full bg-primary/80"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-4 flex items-center justify-between border-t-2 border-foreground/15 pt-3 text-sm font-bold">
            <span className="text-foreground">
              {t('Total Sponsored Trees', 'মোট রোপিত গাছ')}
            </span>
            <span className="font-num text-base text-primary">
              {num(project.treeCount)} {t('trees', 'টি গাছ')}
            </span>
          </div>
        </section>

        <section className="lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-border/70 pb-3">
            <Users className="h-4 w-4 text-primary" />
            <h2 className="font-display text-lg font-bold text-foreground">
              {t(
                'Basic Project Information & Attendees',
                'প্রজেক্টের মৌলিক তথ্য ও উপস্থিত ব্যক্তিবর্গ'
              )}
            </h2>
          </div>

          <dl className="divide-y divide-border/50 text-sm">
            <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-medium text-muted-foreground">
                {t('Planting Location', 'রোপণের স্থান')}
              </dt>
              <dd className="font-medium text-foreground sm:col-span-2">
                {villageTitle}, {unionTitle}, {upazilaTitle}, {districtTitle}
              </dd>
            </div>

            <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-medium text-muted-foreground">
                {t('Date & Time', 'তারিখ ও সময়')}
              </dt>
              <dd className="flex flex-wrap items-center gap-x-3 gap-y-1 font-num font-medium text-foreground sm:col-span-2">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  {dateText(project.plantedDate)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  {dateText(plantedTime)}
                </span>
              </dd>
            </div>

            <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-medium text-muted-foreground">
                {t('Sponsor Organization', 'স্পনসর কোম্পানি')}
              </dt>
              <dd className="font-semibold text-primary sm:col-span-2">
                {companyTitle}
              </dd>
            </div>

            <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-medium text-muted-foreground">
                {t('Field Coordinator & Partner', 'সমন্বয়কারী ও স্থানীয় অংশীদার')}
              </dt>
              <dd className="font-medium text-foreground sm:col-span-2">
                <span className="font-semibold">{txt(project.coordinator)}</span> ·{' '}
                <span className="text-muted-foreground">
                  {txt(project.localPartner)}
                </span>
              </dd>
            </div>

            <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-xs font-medium text-muted-foreground">
                {t('Present Attendees', 'কে কে উপস্থিত ছিলেন')}
              </dt>
              <dd className="leading-relaxed text-foreground sm:col-span-2">
                {txt(attendeesText)}
              </dd>
            </div>

            {project.notes && (
              <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                <dt className="text-xs font-medium text-muted-foreground">
                  {t('Project Summary', 'প্রজেক্ট সারসংক্ষেপ')}
                </dt>
                <dd className="leading-relaxed text-foreground/90 sm:col-span-2">
                  {txt(project.notes)}
                </dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      <section className="border-b border-border/80 py-8">
        <div className="flex flex-col justify-between gap-2 pb-6 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2">
              <Sprout className="h-4 w-4 text-primary" />
              <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">
                {t(
                  'Tree Growth & Field Inspection Reports',
                  'গাছের গ্রোথ ও মাঠ পরিদর্শন রিপোর্ট (১ম দিন, ১৫ দিন পর, ৩০ দিন পর)'
                )}
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              {t(
                'Chronological survival tracking, growth condition, field notes, and multi-angle inspection photos.',
                'রোপণের ১ম দিন থেকে শুরু করে ১৫ দিন ও ৩০ দিন পর গাছের গ্রোথ, জীবিত গাছের সংখ্যা ও একাধিক ছবির ধারাবাহিক রিপোর্ট।'
              )}
            </p>
          </div>
          <span className="font-num text-xs font-semibold tracking-wider text-primary uppercase">
            {num(inspections.length)} {t('Inspection Stages', 'টি পরিদর্শন ধাপ')}
          </span>
        </div>

        <div className="grid divide-y divide-border/70 border-t border-border/70 md:grid-cols-3 md:divide-y-0 md:divide-x">
          {inspections.map((stage, stageIdx) => {
            const stageLabel = stageText(stage.stage);
            const rawPhotos =
              stage.photoUrls && stage.photoUrls.length > 0
                ? stage.photoUrls
                : [
                    stage.photoUrl,
                    `preset:${(stageIdx * 2 + 1) % 6}`,
                    `preset:${(stageIdx * 2 + 2) % 6}`,
                  ];
            const photos = rawPhotos.map((p, idx) => ({
              src: resolvePhotoUrl(p, stageIdx * 2 + idx),
              caption: `${stageLabel} (${dateText(stage.date)}) — ${t(
                'Photo',
                'ছবি'
              )} ${num(idx + 1)} / ${num(rawPhotos.length)}`,
            }));
            const activeIdx = Math.min(
              photos.length - 1,
              selectedThumbs[stageIdx] ?? 0
            );
            const activePhoto = photos[activeIdx] ?? photos[0];
            const pct =
              project.treeCount > 0
                ? Math.min(100, Math.round((stage.survivingTrees / project.treeCount) * 100))
                : 100;

            return (
              <article
                key={stage.id || stageIdx}
                className={`flex flex-col justify-between py-6 md:py-5 ${
                  stageIdx === 0
                    ? 'md:pr-6'
                    : stageIdx === inspections.length - 1
                    ? 'md:pl-6'
                    : 'md:px-6'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="font-num text-xs font-bold text-primary">
                        {padNum(stageIdx + 1, 2)}
                      </span>
                      <h3 className="font-display text-base font-bold text-foreground sm:text-lg">
                        {stageLabel}
                      </h3>
                    </div>
                    <span className="font-num text-xs font-medium text-muted-foreground">
                      {dateText(stage.date)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLightbox({ photos, index: activeIdx })}
                    className="group relative mt-3 aspect-[16/10] w-full overflow-hidden rounded-lg bg-muted text-left cursor-pointer"
                  >
                    <img
                      src={activePhoto.src}
                      alt={`${stageLabel} - ${villageTitle}`}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute right-2 bottom-2 rounded bg-black/65 px-2 py-0.5 font-num text-[11px] font-medium text-white backdrop-blur-sm">
                      {num(activeIdx + 1)} / {num(photos.length)}
                    </div>
                  </button>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
                      {photos.map((ph, phIdx) => {
                        const isActive = phIdx === activeIdx;
                        return (
                          <button
                            key={phIdx}
                            type="button"
                            onClick={() =>
                              setSelectedThumbs((prev) => ({
                                ...prev,
                                [stageIdx]: phIdx,
                              }))
                            }
                            aria-label={`${stageLabel} ${t('Photo', 'ছবি')} ${num(
                              phIdx + 1
                            )}`}
                            className={`relative h-11 w-15 shrink-0 overflow-hidden rounded border-2 transition-all cursor-pointer ${
                              isActive
                                ? 'border-primary opacity-100'
                                : 'border-transparent opacity-60 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={ph.src}
                              alt=""
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => setLightbox({ photos, index: activeIdx })}
                      className="shrink-0 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      {t('Enlarge', 'বড় করে দেখুন')}
                    </button>
                  </div>

                  <div className="mt-3.5 border-y border-border/50 py-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${conditionColorClass(
                          stage.condition
                        )}`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {conditionText(stage.condition)}
                      </span>
                      <span className="whitespace-nowrap font-num font-bold text-foreground">
                        {num(stage.survivingTrees)} / {num(project.treeCount)}{' '}
                        <span className="font-normal text-muted-foreground">
                          ({num(pct)}%)
                        </span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 w-full overflow-hidden bg-border/60">
                      <div
                        className="h-full bg-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {stage.notes && (
                    <p className="mt-3 text-xs leading-relaxed text-foreground/85">
                      {txt(stage.notes)}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="pt-8 pb-4">
        <div className="flex items-center gap-2 pb-4">
          <Images className="h-4 w-4 text-primary" />
          <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">
            {t('Project Video & Photo Archive', 'প্রজেক্টের ভিডিও ও ছবি আর্কাইভ')}
          </h2>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <video
              src={videoUrl}
              controls
              muted
              playsInline
              preload="metadata"
              poster={galleryPhotos[0] ?? PRESET_PHOTOS[0]}
              className="aspect-video w-full rounded-lg border border-border/60 bg-muted object-cover"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:col-span-5">
            {galleryPhotos.map((src, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  setLightbox({
                    photos: galleryPhotos.map((s, i) => ({
                      src: s,
                      caption: `${villageTitle} — ${t('Photo', 'ছবি')} ${num(i + 1)}`,
                    })),
                    index: idx,
                  })
                }
                className="group overflow-hidden rounded-lg bg-muted cursor-pointer"
              >
                <img
                  src={src}
                  alt={t(
                    `Tree plantation at ${villageTitle}, photo ${num(idx + 1)}`,
                    `${villageTitle}-এ বৃক্ষরোপণ, ছবি ${num(idx + 1)}`
                  )}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        </div>
      </section>

      <Dialog open={lightbox !== null} onOpenChange={(open) => !open && setLightbox(null)}>
        <DialogContent className="max-w-3xl border border-border bg-background p-3">
          <DialogTitle className="sr-only">
            {lightbox?.photos[lightbox.index]?.caption ??
              t('Project Photo', 'প্রজেক্টের ছবি')}
          </DialogTitle>
          {lightbox && lightbox.photos[lightbox.index] && (
            <div>
              <div className="relative overflow-hidden rounded-lg bg-muted">
                <img
                  src={lightbox.photos[lightbox.index].src}
                  alt={lightbox.photos[lightbox.index].caption}
                  className="max-h-[72dvh] w-full object-contain"
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                <p className="text-xs font-medium text-foreground">
                  {lightbox.photos[lightbox.index].caption}
                </p>
                {lightbox.photos.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox((prev) =>
                          prev
                            ? {
                                ...prev,
                                index:
                                  (prev.index - 1 + prev.photos.length) %
                                  prev.photos.length,
                              }
                            : null
                        )
                      }
                      className="rounded border border-border bg-secondary/60 px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                    >
                      {t('Prev', 'আগের ছবি')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox((prev) =>
                          prev
                            ? { ...prev, index: (prev.index + 1) % prev.photos.length }
                            : null
                        )
                      }
                      className="rounded border border-border bg-secondary/60 px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                    >
                      {t('Next', 'পরের ছবি')}
                    </button>
                  </div>
                )}
              </div>

              {lightbox.photos.length > 1 && (
                <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pt-1">
                  {lightbox.photos.map((ph, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setLightbox((prev) => (prev ? { ...prev, index: idx } : null))
                      }
                      className={`h-12 w-16 shrink-0 overflow-hidden rounded border-2 cursor-pointer ${
                        idx === lightbox.index
                          ? 'border-primary'
                          : 'border-transparent opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img src={ph.src} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
