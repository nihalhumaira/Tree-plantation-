import bangladeshDistrictsJson from './bangladeshDistricts.json';
import districtAreasJson from './districtAreas.json';
import extractedMapsJson from './extractedMaps.json';
import type {
  Company,
  DistrictData,
  DistrictOutline,
  LeadershipMessage,
  Sponsorship,
  UpazilaArea,
} from '../types';

export const FOUNDATION_INFO = {
  name: 'Sobuj Asha Foundation',
  tagline: 'Tree Plantation Records & Impact',
  reg: 'NGO Bureau Reg. No. 0000',
  email: 'info@sobujasha.org',
  phone: '+880 1700-000000',
  since: '2018',
};

export const SPECIES_LIST: string[] = [
  'Mango',
  'Jamun',
  'Litchi',
  'Jackfruit',
  'Guava',
  'Neem',
  'Arjun',
  'Mahogany',
  'Krishnachura',
  'Jarul',
  'Palm',
  'Coconut',
  'Betel Nut',
  'Sundari',
  'Hijol',
  'Koroch',
  'Koroi',
  'Bakul',
  'Amloki',
  'Haritaki',
  'Bahera',
  'Jhao',
  'Babla',
];

export const FEATURED_DISTRICTS: Record<string, string> = {
  Kurigram: 'কুড়িগ্রাম',
  Gaibandha: 'গাইবান্ধা',
  Sunamganj: 'সুনামগঞ্জ',
  Sylhet: 'সিলেট',
  Satkhira: 'সাতক্ষীরা',
  Khulna: 'খুলনা',
  Bhola: 'ভোলা',
  "Cox's Bazar": 'কক্সবাজার',
  Bandarban: 'বান্দরবান',
  Jamalpur: 'জামালপুর',
  Naogaon: 'নওগাঁ',
};

export const PLANTING_DATE_BY_DISTRICT: Record<string, string> = {
  Kurigram: '10 Nov 2026',
  "Cox's Bazar": '02 Nov 2026',
  Satkhira: '18 Oct 2026',
  Sylhet: '05 Oct 2026',
  Sunamganj: '25 Sep 2026',
  Naogaon: '20 Aug 2026',
  Patuakhali: '12 Mar 2026',
  Khulna: '28 Feb 2026',
  Bagerhat: '15 Jan 2026',
  Bandarban: '03 Dec 2025',
  Rangpur: '18 Jul 2025',
};

export const CITY_WARD_COUNTS: Record<string, number> = {
  'খুলনা সিটি কর্পোরেশন': 31,
  'সিলেট সিটি কর্পোরেশন': 42,
};

export const BANGLADESH_DISTRICTS: DistrictOutline[] =
  bangladeshDistrictsJson as DistrictOutline[];

export const DISTRICT_BN_MAP: Record<string, string> =
  extractedMapsJson.districtBn as Record<string, string>;

export const LOCATION_EN_MAP: Record<string, string> =
  extractedMapsJson.locationEn as Record<string, string>;

export const TEXT_BN_MAP: Record<string, string> =
  extractedMapsJson.textBn as Record<string, string>;

export const DEFAULT_COMPANIES: Company[] =
  extractedMapsJson.defaultCompanies as Company[];

export const DEFAULT_SPONSORSHIPS: Sponsorship[] =
  extractedMapsJson.defaultSponsorships as Sponsorship[];

export const LEADERSHIP_MESSAGES: LeadershipMessage[] =
  extractedMapsJson.leadershipMessages as LeadershipMessage[];

export const RAW_DISTRICT_AREAS: Record<string, DistrictData> =
  districtAreasJson as Record<string, DistrictData>;

export function hashString(str: string): number {
  let h = 7;
  for (const ch of str) {
    h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return h;
}

export function getStaticAreaTrees(area: UpazilaArea): number {
  if (!area.city) return area.trees;
  const wardCount = CITY_WARD_COUNTS[area.name] ?? 20;
  let sum = 0;
  for (let i = 0; i < wardCount; i++) {
    const h = hashString(area.name + i);
    sum += h % 3 === 0 ? 0 : 400 + (h % 18) * 100;
  }
  return sum;
}

export const DISTRICT_AREAS: Record<string, DistrictData> = Object.fromEntries(
  Object.entries(RAW_DISTRICT_AREAS).map(([key, dist]) => [
    key,
    {
      ...dist,
      upazilas: dist.upazilas.map((u) =>
        u.city ? { ...u, trees: getStaticAreaTrees(u) } : u
      ),
    },
  ])
);

export const BASE_STATIC_TREES = Object.values(DISTRICT_AREAS)
  .flatMap((d) => d.upazilas)
  .reduce((sum, u) => sum + u.trees, 0);
