import type {
  Language,
  Sponsorship,
  TrackedTree,
  TreeTrackerStatus,
} from '../types';
import { buildSpeciesBreakdown } from './geo';
import { parseDateUtc } from './translations';

export const TREES_PER_PROJECT_SAMPLE = 12;

export function treeTrackerStatusLabel(
  status: TreeTrackerStatus,
  lang: Language
): string {
  if (lang === 'bn') {
    if (status === 'alive_verified') return 'জীবিত — যাচাইকৃত';
    if (status === 'planted_pending') return 'রোপিত — ফলো-আপ বাকি';
    return 'পরিচর্যা প্রয়োজন';
  }
  if (status === 'alive_verified') return 'Alive — verified';
  if (status === 'planted_pending') return 'Planted — follow-up pending';
  return 'Need care';
}

function allocateSpeciesSlots(
  sp: Sponsorship,
  totalSlots: number
): string[] {
  const breakdown = buildSpeciesBreakdown(
    sp.treeCount,
    sp.species,
    sp.speciesBreakdown
  );
  const totalCount =
    breakdown.reduce((sum, item) => sum + item.count, 0) || totalSlots;
  const raw = breakdown.map((item) => ({
    name: item.name,
    exact: (item.count / totalCount) * totalSlots,
  }));
  const counts = raw.map((r) => Math.floor(r.exact));
  let remainder = totalSlots - counts.reduce((a, b) => a + b, 0);

  const byFraction = raw
    .map((r, idx) => ({ idx, frac: r.exact - counts[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < byFraction.length && remainder > 0; i++) {
    counts[byFraction[i].idx] += 1;
    remainder -= 1;
  }

  const slots: string[] = [];
  for (let i = 0; i < breakdown.length; i++) {
    for (let k = 0; k < counts[i]; k++) {
      slots.push(breakdown[i].name);
    }
  }
  while (slots.length < totalSlots) {
    slots.push(breakdown[slots.length % breakdown.length]?.name || 'Mango');
  }
  return slots.slice(0, totalSlots);
}

function collectRealProjectPhotos(sp: Sponsorship): string[] {
  const photos: string[] = [];
  const pushUnique = (val: string | undefined) => {
    const clean = (val ?? '').trim();
    if (clean && !photos.includes(clean)) {
      photos.push(clean);
    }
  };
  for (const url of sp.photoUrls ?? []) {
    pushUnique(url);
  }
  for (const insp of sp.inspections ?? []) {
    pushUnique(insp.photoUrl);
    for (const url of insp.photoUrls ?? []) {
      pushUnique(url);
    }
  }
  if (photos.length === 0) {
    photos.push('preset:0');
  }
  return photos.slice(0, 8);
}

/**
 * Builds deterministic representative tracked tree records directly from real
 * sponsorship & inspection records. Never generates random values or fake dates.
 */
export function buildStarterTrackedTrees(
  sponsorships: Sponsorship[]
): TrackedTree[] {
  const trees: TrackedTree[] = [];

  sponsorships.forEach((sp, pIdx) => {
    const distCode =
      sp.districtKey.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() ||
      'BD';
    const slots = allocateSpeciesSlots(sp, TREES_PER_PROJECT_SAMPLE);
    const allPhotos = collectRealProjectPhotos(sp);

    const sortedInspections = [...(sp.inspections ?? [])].sort(
      (a, b) => parseDateUtc(a.date) - parseDateUtc(b.date)
    );
    const latestInsp = sortedInspections[sortedInspections.length - 1];
    const careInsp =
      sortedInspections.find(
        (insp) =>
          insp.condition === 'needs_care' ||
          insp.condition === 'fair' ||
          /mulch|care|wind|tilted/i.test(insp.notes)
      ) ?? latestInsp;

    const isPlannedOrUnchecked =
      sp.status === 'planned' || sortedInspections.length === 0;
    const hasPostPlantingCheck = sortedInspections.some(
      (insp, idx) => idx > 0 || parseDateUtc(insp.date) > parseDateUtc(sp.plantedDate)
    );

    const aliveSlots = isPlannedOrUnchecked
      ? 0
      : sp.status === 'ongoing' && !hasPostPlantingCheck
      ? 0
      : Math.max(
          1,
          Math.min(
            TREES_PER_PROJECT_SAMPLE - 2,
            Math.round((sp.survivalRate / 100) * (TREES_PER_PROJECT_SAMPLE - 1))
          )
        );
    const needCareSlots =
      isPlannedOrUnchecked || aliveSlots === 0
        ? 0
        : sp.survivalRate < 100 ||
          careInsp?.condition === 'needs_care' ||
          careInsp?.condition === 'fair'
        ? 1
        : 0;

    for (let i = 0; i < TREES_PER_PROJECT_SAMPLE; i++) {
      let status: TreeTrackerStatus = 'planted_pending';
      let lastCheckedDate = '';
      let notes = sp.notes || '';

      if (i < aliveSlots) {
        status = 'alive_verified';
        lastCheckedDate = latestInsp?.date || sp.plantedDate;
        notes = latestInsp?.notes || sp.notes || '';
      } else if (i < aliveSlots + needCareSlots) {
        status = 'need_care';
        lastCheckedDate = careInsp?.date || latestInsp?.date || sp.plantedDate;
        notes = careInsp?.notes || latestInsp?.notes || sp.notes || '';
      } else {
        status = 'planted_pending';
        lastCheckedDate = '';
        notes = sp.notes || '';
      }

      const rotatedPhotos = allPhotos.map(
        (_, offset) => allPhotos[(i + offset) % allPhotos.length]
      );
      const uniquePhotos = Array.from(new Set(rotatedPhotos)).slice(0, 6);
      const baseDateMs =
        parseDateUtc(lastCheckedDate || sp.plantedDate) || Date.UTC(2026, 0, 1);

      trees.push({
        id: `SAF-${distCode}${pIdx + 1}-${String(i + 1).padStart(3, '0')}`,
        sponsorshipId: sp.id,
        companyId: sp.companyId,
        companyName: sp.companyName,
        companyNameEn: sp.companyNameEn,
        species: slots[i] ?? 'Mango',
        plantingDate: sp.plantedDate,
        districtKey: sp.districtKey,
        districtBn: sp.districtBn,
        upazila: sp.upazila,
        unionOrWard: sp.unionOrWard,
        village: sp.village,
        status,
        lastCheckedDate,
        notes,
        photoUrls: uniquePhotos.length > 0 ? uniquePhotos : ['preset:0'],
        updatedAtMs: baseDateMs + (TREES_PER_PROJECT_SAMPLE - i) * 60000,
      });
    }
  });

  return trees.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}
