import {
  BANGLADESH_DISTRICTS,
  CITY_WARD_COUNTS,
  DISTRICT_AREAS,
  DISTRICT_BN_MAP,
  FEATURED_DISTRICTS,
  PLANTING_DATE_BY_DISTRICT,
  SPECIES_LIST,
  hashString,
} from '../data/seedData';
import type {
  Company,
  GeoUnit,
  InspectionCondition,
  InspectionStage,
  MapSearchMatchArea,
  MapSearchResult,
  ProjectDetailData,
  SpeciesCount,
  Sponsorship,
  UpazilaArea,
} from '../types';
import { addDaysToDate, locToEn, toEnDigits, toIsoDate } from './translations';

const PLANTING_PRESETS: [string, string][] = [
  ['12 Mar 2026', '09:30 AM'],
  ['28 Feb 2026', '10:00 AM'],
  ['15 Jan 2026', '08:45 AM'],
  ['03 Dec 2025', '11:15 AM'],
  ['18 Jul 2025', '03:30 PM'],
  ['05 Jun 2025', '09:00 AM'],
];

const UNION_NAMES = [
  'সদর',
  'চরভাটা',
  'উত্তর',
  'দক্ষিণ',
  'পূর্ব',
  'পশ্চিম',
  'রায়পুর',
  'মধ্যনগর',
  'হাতিয়া',
  'বেতকান্দি',
  'কালিকাপুর',
  'সুলতানপুর',
  'নারায়ণপুর',
  'জয়নগর',
];

const GRAM_NAMES = [
  'চরপাড়া',
  'নয়াপাড়া',
  'বটতলা',
  'পূর্বপাড়া',
  'শিমুলতলী',
  'কাশিপুর',
  'রামনগর',
  'হরিপুর',
  'দক্ষিণপাড়া',
  'মধুপুর',
  'বকুলতলা',
  'নতুনহাট',
  'আমতলী',
  'কদমতলা',
  'তালতলা',
  'বাঁশবাড়িয়া',
];

const STATIC_SPECIES = [
  'Mango',
  'Jamun',
  'Jackfruit',
  'Neem',
  'Arjun',
  'Mahogany',
  'Palm',
  'Coconut',
  'Betel Nut',
  'Babla',
  'Koroi',
  'Guava',
];

const STATIC_PARTNERS = [
  'Local Union Parishad',
  'Upazila Forest Office',
  'Local Govt. Primary School',
  'Ward Councillor Office',
];

const STATIC_LEADS = [
  'Md. Rafiqul Islam',
  'Sumaiya Akter',
  'Abdul Karim',
  'Nasrin Sultana',
  'Tanvir Ahmed',
];

export const BRAND_PALETTE = [
  '#0F766E',
  '#0284C7',
  '#D97706',
  '#BE185D',
  '#7C3AED',
  '#15803D',
  '#EA580C',
];

export interface SvgBounds {
  ox: number;
  oy: number;
  side: number;
  minX: number;
  minY: number;
  w: number;
  h: number;
}

const boundsCache = new Map<string, SvgBounds>();
const unionCache = new Map<string, GeoUnit[]>();
const gramCache = new Map<string, GeoUnit[]>();
const wardCache = new Map<string, GeoUnit[]>();

function splitTrees(total: number, count: number, seed: number, zeroMod = 3): number[] {
  const weights = Array.from({ length: count }, (_, idx) =>
    (seed >> idx) % zeroMod === 0 && idx > 0 ? 0 : 2 + ((seed >> (idx + 2)) % 5)
  );
  if (total > 0 && !weights.some((v) => v > 0)) {
    weights[0] = 1;
  }
  const sumWeights = weights.reduce((a, b) => a + b, 0) || 1;
  const parts = weights.map((w) => Math.round((total * w) / sumWeights));
  const diff = total - parts.reduce((a, b) => a + b, 0);
  const firstPos = parts.findIndex((v) => v > 0);
  if (firstPos >= 0) {
    parts[firstPos] = (parts[firstPos] ?? 0) + diff;
  }
  return parts;
}

function parsePolygons(d: string): [number, number][][] {
  return d
    .split('Z')
    .filter((seg) => seg.trim())
    .map((seg) => {
      const nums = seg.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      const pts: [number, number][] = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        pts.push([nums[i] ?? 0, nums[i + 1] ?? 0]);
      }
      return pts;
    });
}

function pointInPolygons(x: number, y: number, polys: [number, number][][]): boolean {
  let inside = false;
  for (const poly of polys) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i] ?? [0, 0];
      const [xj, yj] = poly[j] ?? [0, 0];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

export function getSvgBounds(d: string): SvgBounds {
  const cached = boundsCache.get(d);
  if (cached) return cached;

  const pts = parsePolygons(d).flat();
  let bounds: SvgBounds;
  if (!pts.length) {
    bounds = { ox: 0, oy: 0, side: 100, minX: 0, minY: 0, w: 100, h: 100 };
  } else {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const w = maxX - minX || 1;
    const h = maxY - minY || 1;
    const side = Math.max(w, h) * 1.16;
    bounds = {
      ox: minX - (side - w) / 2,
      oy: minY - (side - h) / 2,
      side,
      minX,
      minY,
      w,
      h,
    };
  }
  boundsCache.set(d, bounds);
  return bounds;
}

function scatterPoints(
  d: string,
  count: number,
  seed: number,
  circle?: { x: number; y: number; r: number }
): [number, number][] {
  const polys = parsePolygons(d);
  const b = getSvgBounds(d);
  const grid = count > 16 ? 22 : 14;
  const candidates: [number, number][] = [];

  for (let gx = 0; gx < grid; gx++) {
    for (let gy = 0; gy < grid; gy++) {
      const px = b.minX + ((gx + 0.5) / grid) * b.w;
      const py = b.minY + ((gy + 0.5) / grid) * b.h;
      if (pointInPolygons(px, py, polys)) {
        if (!circle || Math.hypot(px - circle.x, py - circle.y) <= circle.r) {
          candidates.push([px, py]);
        }
      }
    }
  }

  if (!candidates.length) {
    candidates.push([b.minX + b.w / 2, b.minY + b.h / 2]);
  }

  const chosen: [number, number][] = [];
  let next = candidates[seed % candidates.length] ?? candidates[0];
  while (chosen.length < count) {
    chosen.push(next);
    let best = candidates[0];
    let bestDist = -1;
    for (const c of candidates) {
      const dist = Math.min(...chosen.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
      if (dist > bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    next = best;
  }
  return chosen;
}

function makeGeoUnit(
  name: string,
  kind: 'union' | 'gram' | 'ward',
  trees: number,
  idx: number,
  x: number,
  y: number
): GeoUnit {
  const [date, time] = PLANTING_PRESETS[idx % PLANTING_PRESETS.length] ?? ['', ''];
  return {
    name,
    kind,
    trees,
    date: trees ? date : 'Planned',
    time: trees ? time : '—',
    x,
    y,
  };
}

export function getUnions(area: UpazilaArea): GeoUnit[] {
  const key = `${area.name}::${area.trees}`;
  const cached = unionCache.get(key);
  if (cached) return cached;

  const h = hashString(area.name);
  const count = 5 + (h % 3);
  const parts = splitTrees(area.trees, count, h);
  const units = scatterPoints(area.d, count, h).map(([x, y], idx) =>
    makeGeoUnit(
      `${UNION_NAMES[(h + idx * 3) % UNION_NAMES.length]} ইউনিয়ন`,
      'union',
      parts[idx] ?? 0,
      idx,
      x,
      y
    )
  );
  unionCache.set(key, units);
  return units;
}

export function getGrams(area: UpazilaArea, union: GeoUnit): GeoUnit[] {
  const key = `${area.name}::${union.name}::${union.trees}`;
  const cached = gramCache.get(key);
  if (cached) return cached;

  const h = hashString(area.name + union.name);
  const count = 3 + (h % 2);
  const parts = splitTrees(union.trees, count, h, 4);
  const radius = getSvgBounds(area.d).side * 0.18;
  const units = scatterPoints(area.d, count, h, {
    x: union.x,
    y: union.y,
    r: radius,
  }).map(([x, y], idx) =>
    makeGeoUnit(GRAM_NAMES[(h + idx * 5) % GRAM_NAMES.length] ?? 'গ্রাম', 'gram', parts[idx] ?? 0, idx + 1, x, y)
  );
  gramCache.set(key, units);
  return units;
}

export function getWards(area: UpazilaArea): GeoUnit[] {
  const cached = wardCache.get(area.name);
  if (cached) return cached;

  const count = CITY_WARD_COUNTS[area.name] ?? 20;
  const pts = scatterPoints(area.d, count, hashString(area.name));
  const units = Array.from({ length: count }, (_, idx) => {
    const h = hashString(area.name + idx);
    const trees = h % 3 === 0 ? 0 : 400 + (h % 18) * 100;
    const [x, y] = pts[idx] ?? [area.cx, area.cy];
    return makeGeoUnit(
      `ওয়ার্ড নং ${(idx + 1).toLocaleString('bn-BD')}`,
      'ward',
      trees,
      idx,
      x,
      y
    );
  });
  wardCache.set(area.name, units);
  return units;
}

function normLower(str: string): string {
  return str.normalize('NFC').trim().toLowerCase();
}

function extractWardNumber(str: string): string | null {
  const clean = toEnDigits(normLower(str));
  if (!/(ward|ওয়ার্ড|ওয়ার্ড)/.test(clean)) return null;
  const m = clean.match(/\d+/);
  return m ? String(Number(m[0])) : null;
}

export function matchesLocation(a: string, b: string): boolean {
  const na = normLower(a);
  const nb = normLower(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;

  const wa = extractWardNumber(na);
  const wb = extractWardNumber(nb);
  if (wa !== null && wb !== null && wa === wb) return true;

  const ea = normLower(locToEn(a));
  const eb = normLower(locToEn(b));
  return Boolean(ea && eb && (ea === eb || ea.includes(eb) || eb.includes(ea)));
}

export function buildSpeciesBreakdown(
  totalTrees: number,
  species: string[],
  existing?: SpeciesCount[]
): SpeciesCount[] {
  const cleanExisting = (existing ?? [])
    .map((item) => ({
      name: String(item.name ?? '').trim().slice(0, 60),
      count: Math.round(Number(item.count) || 0),
    }))
    .filter((item) => item.name.length > 0 && item.count > 0)
    .slice(0, 20);

  if (cleanExisting.length > 0) return cleanExisting;

  const cleanSpecies = species
    .map((s) => s.trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 20);
  const list = cleanSpecies.length > 0 ? cleanSpecies : ['Mango', 'Jamun', 'Litchi'];
  const total = Math.max(list.length, Math.round(Number(totalTrees) || list.length));
  const base = Math.floor(total / list.length);
  const rem = total % list.length;

  return list.map((name, idx) => ({
    name,
    count: base + (idx < rem ? 1 : 0),
  }));
}

function normalizePhotoUrls(
  photoUrl: string | undefined,
  photoUrls: string[] | undefined,
  idx = 0
): string[] {
  const clean = (photoUrls ?? [])
    .map((u) => String(u ?? '').trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 8);
  if (clean.length > 0) return clean;
  const p0 = String(photoUrl || `preset:${(idx * 2) % 6}`).trim().slice(0, 300);
  const p1 = `preset:${(idx * 2 + 1) % 6}`;
  const p2 = `preset:${(idx * 2 + 2) % 6}`;
  return Array.from(new Set([p0, p1, p2]));
}

export function buildDefaultInspections(
  treeCount: number,
  plantedDate: string,
  survivalRate: number,
  existing?: InspectionStage[]
): InspectionStage[] {
  const clean = (existing ?? [])
    .map((item, idx) => {
      const cond = String(item.condition ?? 'good');
      const condition: InspectionCondition =
        cond === 'excellent' || cond === 'good' || cond === 'fair' || cond === 'needs_care'
          ? cond
          : 'good';
      const photoUrls = normalizePhotoUrls(item.photoUrl, item.photoUrls, idx);
      return {
        id: String(item.id || `insp-${idx + 1}`).trim().slice(0, 60),
        stage: String(item.stage || `Inspection ${idx + 1}`).trim().slice(0, 80),
        date: String(item.date || plantedDate || '10 Nov 2026').trim().slice(0, 40),
        survivingTrees: Math.max(
          0,
          Math.min(1000000, Math.round(Number(item.survivingTrees ?? treeCount)))
        ),
        condition,
        notes: String(item.notes ?? '').trim().slice(0, 500),
        photoUrl: photoUrls[0] ?? `preset:${idx % 6}`,
        photoUrls,
      };
    })
    .filter((item) => item.stage.length > 0)
    .slice(0, 12);

  if (clean.length > 0) return clean;

  const total = Math.max(1, Math.round(Number(treeCount) || 100));
  const rate = Math.max(0, Math.min(100, Number(survivalRate) || 92));
  const midTrees = Math.max(1, Math.round((total * ((100 + rate) / 2)) / 100));
  const endTrees = Math.max(1, Math.round((total * rate) / 100));
  const startDate =
    plantedDate && plantedDate !== 'Planned' && plantedDate !== 'পরিকল্পিত'
      ? plantedDate
      : '10 Nov 2026';

  return [
    {
      id: 'day-1',
      stage: 'Day 1 — Planting Day',
      date: startDate,
      survivingTrees: total,
      condition: 'excellent',
      notes:
        'All saplings planted with organic compost, protective bamboo fencing, and first round of watering completed in presence of guests and volunteers.',
      photoUrl: 'preset:0',
      photoUrls: ['preset:0', 'preset:1', 'preset:2'],
    },
    {
      id: 'day-15',
      stage: 'After 15 Days',
      date: addDaysToDate(startDate, 15),
      survivingTrees: midTrees,
      condition: 'good',
      notes:
        '15-day field check: Saplings have rooted firmly in the soil; fresh green shoots and new leaves sprouted. Weeding and regular watering completed.',
      photoUrl: 'preset:2',
      photoUrls: ['preset:2', 'preset:3', 'preset:4'],
    },
    {
      id: 'day-30',
      stage: 'After 30 Days',
      date: addDaysToDate(startDate, 30),
      survivingTrees: endTrees,
      condition: rate >= 90 ? 'excellent' : 'good',
      notes:
        '30-day growth inspection: Surviving saplings show 6–10 inches of healthy stem growth, strong foliage, and intact bamboo guards.',
      photoUrl: 'preset:4',
      photoUrls: ['preset:4', 'preset:5', 'preset:0'],
    },
  ];
}

function hashZone(str: string): number {
  let h = 17;
  for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

function getUnitMeta(unit: GeoUnit) {
  const h = hashString(unit.name + unit.trees);
  return {
    species: [0, 1, 2, 3].map((i) => STATIC_SPECIES[(h + i * 5) % STATIC_SPECIES.length] ?? ''),
    volunteers: Math.max(8, Math.round(unit.trees / 40)),
    survival: 86 + (h % 11),
    co2: Math.round(unit.trees * 0.022),
    lead: STATIC_LEADS[h % STATIC_LEADS.length] ?? '',
    partner: unit.kind === 'ward' ? STATIC_PARTNERS[3] : STATIC_PARTNERS[h % 3],
  };
}

export function buildZoneProjects(
  districtKey: string,
  upazilaName: string,
  unionOrWardName: string,
  unit: GeoUnit,
  sponsorships: Sponsorship[],
  companies: Company[]
): ProjectDetailData[] {
  const districtBn = DISTRICT_BN_MAP[districtKey] ?? districtKey;
  const matched = sponsorships.filter((s) => {
    if (s.districtKey !== districtKey || !matchesLocation(s.upazila, upazilaName)) {
      return false;
    }
    if (unit.kind === 'ward') {
      return matchesLocation(s.unionOrWard, unit.name) || matchesLocation(s.village, unit.name);
    }
    return (
      matchesLocation(s.unionOrWard, unionOrWardName) && matchesLocation(s.village, unit.name)
    );
  });

  if (matched.length > 0) {
    return matched.map((s, idx) => {
      const company = companies.find((c) => c.id === s.companyId);
      const breakdown = buildSpeciesBreakdown(s.treeCount, s.species, s.speciesBreakdown);
      const companyName = company?.nameEn || s.companyNameEn || s.companyName;
      return {
        id: s.id,
        companyId: s.companyId,
        companyName,
        companyNameEn: s.companyNameEn || companyName,
        brandColor: company?.brandColor || BRAND_PALETTE[idx % BRAND_PALETTE.length],
        sector: company?.sector || 'Corporate Sponsor',
        website: company?.website || '',
        districtKey: s.districtKey,
        districtBn: s.districtBn,
        upazila: s.upazila,
        unionOrWard: s.unionOrWard,
        village: s.village,
        treeCount: s.treeCount,
        species: s.species,
        speciesBreakdown: breakdown,
        plantedDate: s.plantedDate,
        plantedTime: s.plantedTime || '10:30 AM',
        coordinator: s.coordinator,
        localPartner: s.localPartner,
        attendees:
          s.attendees ||
          `${s.coordinator}, ${s.localPartner}, ${companyName} CSR Representatives & Community Volunteers`,
        survivalRate: s.survivalRate,
        status: s.status,
        notes: s.notes,
        videoUrl: s.videoUrl || '',
        photoUrls: s.photoUrls ?? [],
        inspections: buildDefaultInspections(
          s.treeCount,
          s.plantedDate,
          s.survivalRate,
          s.inspections
        ),
      };
    });
  }

  if (unit.trees <= 0 || companies.length === 0) return [];

  const h = hashZone(districtKey + upazilaName + unionOrWardName + unit.name);
  const count = Math.min(companies.length, unit.trees >= 400 ? 2 + (h % 2) : 1 + (h % 2));
  const meta = getUnitMeta(unit);
  const weights = Array.from({ length: count }, (_, idx) => 2 + ((h >> (idx + 1)) % 4));
  const sumW = weights.reduce((a, b) => a + b, 0);
  const counts = weights.map((w) => Math.max(20, Math.round((unit.trees * w) / sumW)));
  const diff = unit.trees - counts.reduce((a, b) => a + b, 0);
  if (counts[0] !== undefined) counts[0] = Math.max(10, counts[0] + diff);

  const usedColors = new Set<string>();
  return Array.from({ length: count }, (_, idx) => {
    const company = companies[(h + idx) % companies.length];
    let color = company.brandColor || BRAND_PALETTE[idx % BRAND_PALETTE.length];
    if (usedColors.has(color)) {
      color = BRAND_PALETTE.find((c) => !usedColors.has(c)) ?? BRAND_PALETTE[idx % BRAND_PALETTE.length];
    }
    usedColors.add(color);

    const trees = counts[idx] ?? Math.round(unit.trees / count);
    const sp = Array.from(
      new Set(['Mango', 'Jamun', 'Litchi', SPECIES_LIST[(h + idx * 3 + 2) % SPECIES_LIST.length]])
    );
    const breakdown = buildSpeciesBreakdown(trees, sp);
    const compName = company.nameEn || company.name;
    const time = unit.time && unit.time !== '—' ? unit.time : '10:30 AM';

    return {
      id: `${unit.name}-${company.id}-${idx}`,
      companyId: company.id,
      companyName: compName,
      companyNameEn: company.nameEn || compName,
      brandColor: color,
      sector: company.sector,
      website: company.website,
      districtKey,
      districtBn,
      upazila: upazilaName,
      unionOrWard: unionOrWardName,
      village: unit.name,
      treeCount: trees,
      species: sp,
      speciesBreakdown: breakdown,
      plantedDate: unit.date,
      plantedTime: time,
      coordinator: meta.lead,
      localPartner: meta.partner,
      attendees: `${meta.lead}, ${meta.partner}, ${compName} CSR Representatives & Community Volunteers`,
      survivalRate: meta.survival,
      status: 'completed',
      notes: `Sponsored by ${compName}: ${trees.toLocaleString('en-US')} native and fruit saplings planted in ${locToEn(unit.name)} with 3-year maintenance care.`,
      videoUrl: '',
      photoUrls: [],
      inspections: buildDefaultInspections(trees, unit.date, meta.survival),
    };
  });
}

export function mergeWards(
  districtKey: string,
  upazilaName: string,
  baseWards: GeoUnit[],
  sponsorships: Sponsorship[],
  fallbackCenter: { x: number; y: number }
): GeoUnit[] {
  const matched = sponsorships.filter(
    (s) => s.districtKey === districtKey && matchesLocation(s.upazila, upazilaName)
  );
  if (matched.length === 0) return baseWards;

  const list = baseWards.map((w) => ({ ...w }));
  for (const s of matched) {
    const existing = list.find(
      (w) => matchesLocation(s.unionOrWard, w.name) || matchesLocation(s.village, w.name)
    );
    if (existing) {
      existing.trees += s.treeCount;
      if (existing.date === 'Planned' || existing.date === 'পরিকল্পিত') {
        existing.date = s.plantedDate;
      }
    } else {
      list.push({
        name: s.unionOrWard || s.village,
        kind: 'ward',
        trees: s.treeCount,
        date: s.plantedDate,
        time: '—',
        x: fallbackCenter.x,
        y: fallbackCenter.y,
      });
    }
  }
  return list;
}

export function mergeUnions(
  districtKey: string,
  upazilaName: string,
  baseUnions: GeoUnit[],
  sponsorships: Sponsorship[],
  fallbackCenter: { x: number; y: number }
): GeoUnit[] {
  const matched = sponsorships.filter(
    (s) => s.districtKey === districtKey && matchesLocation(s.upazila, upazilaName)
  );
  if (matched.length === 0) return baseUnions;

  const list = baseUnions.map((u) => ({ ...u }));
  for (const s of matched) {
    const existing = list.find((u) => matchesLocation(s.unionOrWard, u.name));
    if (existing) {
      existing.trees += s.treeCount;
      if (existing.date === 'Planned' || existing.date === 'পরিকল্পিত') {
        existing.date = s.plantedDate;
      }
    } else {
      list.push({
        name: s.unionOrWard,
        kind: 'union',
        trees: s.treeCount,
        date: s.plantedDate,
        time: '—',
        x: fallbackCenter.x,
        y: fallbackCenter.y,
      });
    }
  }
  return list;
}

export function mergeGrams(
  districtKey: string,
  upazilaName: string,
  unionName: string,
  baseGrams: GeoUnit[],
  sponsorships: Sponsorship[],
  fallbackCenter: { x: number; y: number }
): GeoUnit[] {
  const matched = sponsorships.filter(
    (s) =>
      s.districtKey === districtKey &&
      matchesLocation(s.upazila, upazilaName) &&
      matchesLocation(s.unionOrWard, unionName)
  );
  if (matched.length === 0) return baseGrams;

  const list = baseGrams.map((g) => ({ ...g }));
  for (const s of matched) {
    const existing = list.find((g) => matchesLocation(s.village, g.name));
    if (existing) {
      existing.trees += s.treeCount;
      if (existing.date === 'Planned' || existing.date === 'পরিকল্পিত') {
        existing.date = s.plantedDate;
      }
    } else {
      list.push({
        name: s.village,
        kind: 'gram',
        trees: s.treeCount,
        date: s.plantedDate,
        time: '—',
        x: fallbackCenter.x,
        y: fallbackCenter.y,
      });
    }
  }
  return list;
}

export function getDistrictUpazilaList(
  districtKey: string,
  sponsorships: Sponsorship[]
): UpazilaArea[] {
  if (!districtKey || districtKey === 'all') return [];
  const base = DISTRICT_AREAS[districtKey]?.upazilas ?? [];
  const result: UpazilaArea[] = base.map((u) => ({ ...u }));

  for (const sp of sponsorships) {
    if (sp.districtKey !== districtKey || !sp.upazila) continue;
    const existing = result.find((u) => matchesLocation(u.name, sp.upazila));
    if (existing) {
      existing.trees += sp.treeCount;
    } else {
      const outline = BANGLADESH_DISTRICTS.find((d) => d.name === districtKey);
      result.push({
        name: sp.upazila,
        d: outline?.d ?? '',
        cx: outline?.cx ?? 0,
        cy: outline?.cy ?? 0,
        trees: sp.treeCount,
      });
    }
  }

  return result.sort(
    (a, b) => Number(Boolean(b.city)) - Number(Boolean(a.city)) || locToEn(a.name).localeCompare(locToEn(b.name), 'en')
  );
}

export function getAvailableMapIsoDates(
  sponsorships: Sponsorship[],
  districtKey?: string,
  upazilaName?: string
): string[] {
  const isoSet = new Set<string>();
  const filterDist = districtKey && districtKey !== 'all' ? districtKey : null;
  const filterUpa = upazilaName && upazilaName !== 'all' ? upazilaName : null;

  for (const sp of sponsorships) {
    if (filterDist && sp.districtKey !== filterDist) continue;
    if (filterUpa && !matchesLocation(sp.upazila, filterUpa)) continue;
    const iso = toIsoDate(sp.plantedDate);
    if (iso) isoSet.add(iso);
  }

  const distKeys = filterDist ? [filterDist] : Object.keys(FEATURED_DISTRICTS);
  for (const dKey of distKeys) {
    const campaignDate = PLANTING_DATE_BY_DISTRICT[dKey];
    const areas = DISTRICT_AREAS[dKey]?.upazilas ?? [];
    const matchedAreas = filterUpa
      ? areas.filter((u) => matchesLocation(u.name, filterUpa))
      : areas;

    if (campaignDate && matchedAreas.some((u) => u.trees > 0)) {
      const iso = toIsoDate(campaignDate);
      if (iso) isoSet.add(iso);
    }

    for (const area of matchedAreas) {
      if (area.trees <= 0) continue;
      const units = area.city ? getWards(area) : getUnions(area);
      for (const unit of units) {
        if (unit.trees <= 0) continue;
        const iso = toIsoDate(unit.date);
        if (iso) isoSet.add(iso);
      }
    }
  }

  return Array.from(isoSet).sort((a, b) => b.localeCompare(a));
}

export function searchMapByLocationAndDate({
  districtFilter,
  upazilaFilter,
  dateInput,
  sponsorships,
}: {
  districtFilter: string;
  upazilaFilter: string;
  dateInput: string;
  sponsorships: Sponsorship[];
}): MapSearchResult {
  const targetIso = toIsoDate(dateInput) || dateInput.trim();
  const districtTrees = new Map<string, number>();
  const areas: MapSearchMatchArea[] = [];

  if (!targetIso) {
    return {
      districtFilter,
      upazilaFilter,
      dateIso: '',
      districtTrees,
      areas,
      totalTrees: 0,
    };
  }

  const allDistrictKeys = Array.from(
    new Set([
      ...Object.keys(FEATURED_DISTRICTS),
      ...sponsorships.map((s) => s.districtKey).filter(Boolean),
    ])
  );
  const targetDistricts =
    districtFilter && districtFilter !== 'all' ? [districtFilter] : allDistrictKeys;

  for (const distKey of targetDistricts) {
    const upazilas = getDistrictUpazilaList(distKey, sponsorships);
    const filteredUpazilas =
      upazilaFilter && upazilaFilter !== 'all'
        ? upazilas.filter((u) => matchesLocation(u.name, upazilaFilter))
        : upazilas;

    const baseUpazilaLookup = DISTRICT_AREAS[distKey]?.upazilas ?? [];
    const distCampaignIso = PLANTING_DATE_BY_DISTRICT[distKey]
      ? toIsoDate(PLANTING_DATE_BY_DISTRICT[distKey])
      : '';

    for (const upa of filteredUpazilas) {
      const matchedSponsorships = sponsorships.filter(
        (sp) =>
          sp.districtKey === distKey &&
          matchesLocation(sp.upazila, upa.name) &&
          toIsoDate(sp.plantedDate) === targetIso
      );
      const spTrees = matchedSponsorships.reduce((sum, sp) => sum + sp.treeCount, 0);

      const staticBase = baseUpazilaLookup.find((b) => matchesLocation(b.name, upa.name));
      const staticUnits =
        staticBase && staticBase.trees > 0
          ? staticBase.city
            ? getWards(staticBase)
            : getUnions(staticBase)
          : [];
      const matchedUnits = staticUnits.filter(
        (unit) => unit.trees > 0 && toIsoDate(unit.date) === targetIso
      );
      const unitTrees = matchedUnits.reduce((sum, unit) => sum + unit.trees, 0);

      const matchesDistrictCampaign =
        Boolean(distCampaignIso && distCampaignIso === targetIso) &&
        Boolean(staticBase && staticBase.trees > 0);
      const staticMatchedTrees = matchesDistrictCampaign
        ? Math.max(staticBase?.trees ?? 0, unitTrees)
        : unitTrees;

      const totalAreaTrees = spTrees + staticMatchedTrees;
      if (totalAreaTrees > 0 || matchedSponsorships.length > 0 || matchedUnits.length > 0) {
        const matchedDates = Array.from(
          new Set([
            ...matchedSponsorships.map((s) => s.plantedDate),
            ...matchedUnits.map((u) => u.date),
            ...(matchesDistrictCampaign && PLANTING_DATE_BY_DISTRICT[distKey]
              ? [PLANTING_DATE_BY_DISTRICT[distKey]]
              : []),
          ])
        );
        areas.push({
          districtKey: distKey,
          upazila: {
            ...(staticBase ?? upa),
            trees: upa.trees,
          },
          trees: totalAreaTrees,
          matchedDates,
          matchedSponsorships,
          matchedUnits,
        });
        districtTrees.set(distKey, (districtTrees.get(distKey) ?? 0) + totalAreaTrees);
      }
    }
  }

  areas.sort((a, b) => b.trees - a.trees);
  const totalTrees = areas.reduce((sum, a) => sum + a.trees, 0);

  return {
    districtFilter,
    upazilaFilter,
    dateIso: targetIso,
    districtTrees,
    areas,
    totalTrees,
  };
}

