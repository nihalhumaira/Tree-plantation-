import { LOCATION_EN_MAP, TEXT_BN_MAP } from '../data/seedData';
import type { InspectionCondition, Language } from '../types';

const LOC_BN_TO_EN = new Map<string, string>();
const LOC_EN_TO_BN = new Map<string, string>();

for (const [bn, en] of Object.entries(LOCATION_EN_MAP)) {
  const normBn = bn.normalize('NFC').trim();
  const normEn = en.trim();
  LOC_BN_TO_EN.set(normBn, normEn);
  const lowEn = normEn.toLowerCase();
  if (!LOC_EN_TO_BN.has(lowEn)) {
    LOC_EN_TO_BN.set(lowEn, normBn);
  }
}

export function toEnDigits(str: string): string {
  return str.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

export function toBnDigits(str: string): string {
  return str.replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)] ?? d);
}

export function formatNumberForLang(value: number, lang: Language): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = safe.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US');
  return lang === 'bn' ? toBnDigits(formatted) : toEnDigits(formatted);
}

export function padNumberForLang(
  value: number,
  digits: number,
  lang: Language
): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  const padded = String(safe).padStart(digits, '0');
  return lang === 'bn' ? toBnDigits(padded) : padded;
}

export function formatPhoneForLang(phone: string, lang: Language): string {
  const clean = (phone ?? '').trim();
  return lang === 'bn' ? toBnDigits(clean) : toEnDigits(clean);
}

const TRANSLITERATION: Record<string, string> = {
  অ: 'o',
  আ: 'a',
  ই: 'i',
  ঈ: 'i',
  উ: 'u',
  ঊ: 'u',
  ঋ: 'ri',
  এ: 'e',
  ঐ: 'oi',
  ও: 'o',
  ঔ: 'ou',
  'া': 'a',
  'ি': 'i',
  'ী': 'i',
  'ু': 'u',
  'ূ': 'u',
  'ৃ': 'ri',
  'ে': 'e',
  'ৈ': 'oi',
  'ো': 'o',
  'ৌ': 'ou',
  ক: 'k',
  খ: 'kh',
  গ: 'g',
  ঘ: 'gh',
  ঙ: 'ng',
  চ: 'ch',
  ছ: 'chh',
  জ: 'j',
  ঝ: 'jh',
  ঞ: 'n',
  ট: 't',
  ঠ: 'th',
  ড: 'd',
  ঢ: 'dh',
  ণ: 'n',
  ত: 't',
  থ: 'th',
  দ: 'd',
  ধ: 'dh',
  ন: 'n',
  প: 'p',
  ফ: 'f',
  ব: 'b',
  ভ: 'bh',
  ম: 'm',
  য: 'j',
  র: 'r',
  ল: 'l',
  শ: 'sh',
  ষ: 'sh',
  স: 's',
  হ: 'h',
  ড়: 'r',
  ঢ়: 'rh',
  য়: 'y',
  ৎ: 't',
  'ং': 'ng',
  'ঃ': 'h',
  'ঁ': '',
  '্': '',
};

export function hasBengali(str: string): boolean {
  return /[\u0980-\u09FF]/.test(str);
}

function transliterateBn(str: string): string {
  const clean = toEnDigits(str.normalize('NFC'));
  let out = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    out += ch in TRANSLITERATION ? TRANSLITERATION[ch] : ch;
  }
  return out
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function locToEn(input: string | undefined): string {
  const raw = (input ?? '').normalize('NFC').trim();
  if (!raw) return '';
  const mapped = LOC_BN_TO_EN.get(raw);
  if (mapped) return mapped;

  const wardMatch = toEnDigits(raw).match(
    /^(?:ওয়ার্ড|ওয়ার্ড|ward)(?:\s*নং\.?|\s*no\.?)?\s*(\d+)$/i
  );
  if (wardMatch) return `Ward ${Number(wardMatch[1])}`;

  if (raw.endsWith(' ইউনিয়ন')) {
    const base = raw.slice(0, -8).trim();
    return `${LOC_BN_TO_EN.get(base) ?? (hasBengali(base) ? transliterateBn(base) : base)} Union`;
  }
  if (raw.endsWith(' গ্রাম')) {
    const base = raw.slice(0, -6).trim();
    return `${LOC_BN_TO_EN.get(base) ?? (hasBengali(base) ? transliterateBn(base) : base)} Village`;
  }
  if (raw.endsWith(' সিটি কর্পোরেশন')) {
    const base = raw.slice(0, -15).trim();
    return `${LOC_BN_TO_EN.get(base) ?? (hasBengali(base) ? transliterateBn(base) : base)} City Corporation`;
  }
  if (raw.endsWith(' সদর')) {
    const base = raw.slice(0, -4).trim();
    return `${LOC_BN_TO_EN.get(base) ?? (hasBengali(base) ? transliterateBn(base) : base)} Sadar`;
  }
  return hasBengali(raw) ? transliterateBn(raw) : raw;
}

export function locToBn(input: string | undefined): string {
  const raw = (input ?? '').normalize('NFC').trim();
  if (!raw) return '';
  if (hasBengali(raw)) return raw;
  const mapped = LOC_EN_TO_BN.get(raw.toLowerCase());
  if (mapped) return mapped;

  const wardMatch = raw.match(/^ward(?:\s*no\.?)?\s*(\d+)$/i);
  if (wardMatch) return `ওয়ার্ড নং ${toBnDigits(String(Number(wardMatch[1])))}`;

  const lower = raw.toLowerCase();
  if (lower.endsWith(' union')) {
    const base = raw.slice(0, -6).trim();
    const bn = LOC_EN_TO_BN.get(base.toLowerCase());
    if (bn) return `${bn} ইউনিয়ন`;
  }
  if (lower.endsWith(' village')) {
    const base = raw.slice(0, -8).trim();
    const bn = LOC_EN_TO_BN.get(base.toLowerCase());
    if (bn) return `${bn} গ্রাম`;
  }
  if (lower.endsWith(' city corporation')) {
    const base = raw.slice(0, -17).trim();
    const bn = LOC_EN_TO_BN.get(base.toLowerCase());
    if (bn) return `${bn} সিটি কর্পোরেশন`;
  }
  if (lower.endsWith(' sadar')) {
    const base = raw.slice(0, -6).trim();
    const bn = LOC_EN_TO_BN.get(base.toLowerCase());
    if (bn) return `${bn} সদর`;
  }
  return raw;
}

const SPECIES_BN_MAP: Record<string, string> = {
  Mango: 'আম',
  Jamun: 'জাম',
  Litchi: 'লিচু',
  Jackfruit: 'কাঁঠাল',
  Neem: 'নিম',
  Arjun: 'অর্জুন',
  Mahogany: 'মেহগনি',
  Krishnachura: 'কৃষ্ণচূড়া',
  Jarul: 'জারুল',
  Palm: 'তাল',
  Coconut: 'নারকেল',
  'Betel Nut': 'সুপারি',
  Sundari: 'সুন্দরী',
  Hijol: 'হিজল',
  Koroch: 'করচ',
  Koroi: 'কড়ই',
  Bakul: 'বকুল',
  Amloki: 'আমলকি',
  Haritaki: 'হরিতকি',
  Bahera: 'বহেড়া',
  Jhao: 'ঝাউ',
  Guava: 'পেয়ারা',
  Babla: 'বাবলা',
  Shal: 'শাল',
  Teak: 'সেগুন',
  'Wood Apple': 'বেল',
  Olive: 'জলপাই',
  'Hog Plum': 'আমড়া',
};

const SPECIES_BN_TO_EN = new Map(
  Object.entries(SPECIES_BN_MAP).map(([en, bn]) => [bn.normalize('NFC'), en])
);
const SPECIES_EN_TO_BN = new Map(
  Object.entries(SPECIES_BN_MAP).map(([en, bn]) => [en.toLowerCase(), bn])
);

export function speciesToLang(input: string, lang: Language): string {
  const norm = (input ?? '').normalize('NFC').trim();
  if (!norm) return '';
  return lang === 'bn'
    ? SPECIES_EN_TO_BN.get(norm.toLowerCase()) ?? norm
    : SPECIES_BN_TO_EN.get(norm) ?? norm;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_BN_MAP: Record<string, string> = {
  jan: 'জানু',
  feb: 'ফেব্রু',
  mar: 'মার্চ',
  apr: 'এপ্রিল',
  may: 'মে',
  jun: 'জুন',
  jul: 'জুলাই',
  aug: 'আগস্ট',
  sep: 'সেপ্টে',
  oct: 'অক্টো',
  nov: 'নভে',
  dec: 'ডিসে',
};

const BN_TO_EN_MONTH: Record<string, string> = {
  জানুয়ারি: 'Jan',
  জানু: 'Jan',
  ফেব্রুয়ারি: 'Feb',
  ফেব্রু: 'Feb',
  মার্চ: 'Mar',
  এপ্রিল: 'Apr',
  মে: 'May',
  জুন: 'Jun',
  জুলাই: 'Jul',
  আগস্ট: 'Aug',
  সেপ্টেম্বর: 'Sep',
  সেপ্টে: 'Sep',
  অক্টোবর: 'Oct',
  অক্টো: 'Oct',
  নভেম্বর: 'Nov',
  নভে: 'Nov',
  ডিসেম্বর: 'Dec',
  ডিসে: 'Dec',
};

export function parseDateUtc(dateStr: string): number {
  let clean = toEnDigits(dateStr ?? '').trim();
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }
  for (const [bn, en] of Object.entries(BN_TO_EN_MONTH)) {
    if (clean.includes(bn)) clean = clean.replaceAll(bn, en);
  }
  const match = clean.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})$/);
  if (!match) return 0;
  const day = Number(match[1]);
  const month = MONTH_INDEX[match[2].toLowerCase()];
  const year = Number(match[3]);
  if (month === undefined) return 0;
  return Date.UTC(year, month, day);
}

export function toIsoDate(dateStr: string): string {
  const ts = parseDateUtc(dateStr);
  if (!ts) return '';
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatIsoToDisplayDate(isoStr: string): string {
  const ts = parseDateUtc(isoStr);
  if (!ts) return isoStr;
  const d = new Date(ts);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTH_NAMES[d.getUTCMonth()] ?? 'Jan'} ${d.getUTCFullYear()}`;
}

export function addDaysToDate(dateStr: string, days: number): string {
  const ts = parseDateUtc(dateStr);
  if (!ts) return `${days} Days Later`;
  const d = new Date(ts + days * 86400000);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTH_NAMES[d.getUTCMonth()] ?? 'Jan'} ${d.getUTCFullYear()}`;
}

export function dateToLang(input: string, lang: Language): string {
  let norm = (input ?? '').normalize('NFC').trim();
  if (!norm) return '';
  if (norm === 'Planned' || norm === 'পরিকল্পিত') {
    return lang === 'bn' ? 'পরিকল্পিত' : 'Planned';
  }
  const isoMatch = toEnDigits(norm).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    norm = formatIsoToDisplayDate(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`);
  }
  if (lang === 'bn') {
    let out = toBnDigits(norm);
    out = out.replace(
      /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/gi,
      (m) => MONTH_BN_MAP[m.toLowerCase()] ?? m
    );
    out = out.replace(/\bAM\b/gi, 'সকাল').replace(/\bPM\b/gi, 'বিকাল');
    return out;
  }
  let out = toEnDigits(norm);
  for (const [bn, en] of Object.entries(BN_TO_EN_MONTH)) {
    if (out.includes(bn)) out = out.replaceAll(bn, en);
  }
  out = out.replace(/সকাল/g, 'AM').replace(/বিকাল/g, 'PM');
  return out;
}

const STAGE_BN_MAP: Record<string, string> = {
  'Day 1 — Planting Day': '১ম দিন — রোপণের দিন',
  'Day 1 (Planting Day)': '১ম দিন (রোপণের দিন)',
  'Day 1': '১ম দিন',
  'After 15 Days': '১৫ দিন পর',
  'Day 15': '১৫তম দিন',
  'After 30 Days': '৩০ দিন পর',
  'Day 30': '৩০তম দিন',
  'After 60 Days': '৬০ দিন পর',
  'After 90 Days': '৯০ দিন পর',
  'After 6 Months': '৬ মাস পর',
  'After 1 Year': '১ বছর পর',
};

const STAGE_BN_TO_EN = new Map(
  Object.entries(STAGE_BN_MAP).map(([en, bn]) => [bn.normalize('NFC'), en])
);

export function stageToLang(input: string, lang: Language): string {
  const norm = (input ?? '').normalize('NFC').trim();
  if (!norm) return '';
  if (lang === 'bn') {
    if (STAGE_BN_MAP[norm]) return STAGE_BN_MAP[norm];
    const afterMatch = norm.match(/^after\s+(\d+)\s+days?$/i);
    if (afterMatch) return `${toBnDigits(afterMatch[1])} দিন পর`;
    const dayMatch = norm.match(/^day\s+(\d+)$/i);
    return dayMatch ? `${toBnDigits(dayMatch[1])}তম দিন` : norm;
  }
  return STAGE_BN_TO_EN.get(norm) ?? norm;
}

export function conditionToLang(
  condition: InspectionCondition,
  lang: Language
): string {
  if (lang === 'bn') {
    if (condition === 'excellent') return 'চমৎকার গ্রোথ';
    if (condition === 'good') return 'ভালো ও সতেজ';
    if (condition === 'fair') return 'মাঝারি অবস্থা';
    return 'পরিচর্যা প্রয়োজন';
  }
  if (condition === 'excellent') return 'Excellent Growth';
  if (condition === 'good') return 'Healthy & Growing';
  if (condition === 'fair') return 'Moderate';
  return 'Needs Care';
}

const TEXT_BN_TO_EN = new Map(
  Object.entries(TEXT_BN_MAP).map(([en, bn]) => [bn.normalize('NFC'), en])
);

export function textToLang(input: string, lang: Language): string {
  const norm = (input ?? '').normalize('NFC').trim();
  if (!norm) return '';
  return lang === 'bn'
    ? TEXT_BN_MAP[norm] ?? norm
    : TEXT_BN_TO_EN.get(norm) ?? norm;
}
