import React, { useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Image as ImageIcon,
  LogIn,
  LogOut,
  MapPin,
  PenLine,
  Plus,
  Search,
  Shield,
  Sprout,
  Trash2,
  Trees,
  UserPlus,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DISTRICT_BN_MAP, DISTRICT_AREAS, SPECIES_LIST } from '../data/seedData';
import { PRIMARY_ADMIN_EMAIL, type CompanyInput, type SponsorshipInput, type TrackedTreeInput } from '../hooks/useFirestoreData';
import { buildDefaultInspections, buildSpeciesBreakdown } from '../lib/geo';
import { locToEn } from '../lib/translations';
import { treeTrackerStatusLabel } from '../lib/treeTracker';
import type {
  AdminUser,
  Company,
  InspectionCondition,
  InspectionStage,
  PageId,
  ProjectStatus,
  SpeciesCount,
  Sponsorship,
  TrackedTree,
  TreeTrackerStatus,
} from '../types';
import { AppShell } from './AppShell';
import { Dialog, DialogContent, DialogTitle } from './Dialog';
import { PRESET_PHOTOS, resolvePhotoUrl } from './ProjectDetailsView';

const SORTED_DISTRICTS = Object.entries(DISTRICT_BN_MAP).sort((a, b) =>
  a[0].localeCompare(b[0], 'en')
);

const COLOR_PALETTE = [
  '#0F766E',
  '#0369A1',
  '#15803D',
  '#BE185D',
  '#B45309',
  '#4338CA',
];

const EXTRA_UPAZILAS: Record<string, string[]> = {
  Dhaka: [
    'Dhaka North City Corporation',
    'Dhaka South City Corporation',
    'Savar',
    'Keraniganj',
    'Dhamrai',
  ],
  Chittagong: [
    'Chattogram City Corporation',
    'Sitakunda',
    'Mirsharai',
    'Patiya',
    'Hathazari',
  ],
  Gazipur: ['Gazipur City Corporation', 'Kaliakair', 'Kapasia', 'Sreepur'],
  Narayanganj: ['Narayanganj City Corporation', 'Sonargaon', 'Rupganj', 'Araihazar'],
  Rajshahi: ['Rajshahi City Corporation', 'Paba', 'Godagari', 'Bagha'],
  Comilla: ['Cumilla City Corporation', 'Daudkandi', 'Chauddagram', 'Laksam'],
  Barisal: ['Barishal City Corporation', 'Bakerganj', 'Banaripara', 'Wazirpur'],
  Rangpur: ['Rangpur City Corporation', 'Badarganj', 'Mithapukur', 'Pirganj'],
  Mymensingh: ['Mymensingh City Corporation', 'Trishal', 'Bhaluka', 'Muktagachha'],
};

interface AdminPanelProps {
  user: User | null;
  authLoading: boolean;
  isAdmin: boolean;
  companies: Company[];
  sponsorships: Sponsorship[];
  trees: TrackedTree[];
  hasFirestoreTrees: boolean;
  adminUsers: AdminUser[];
  isSeeded: boolean | null;
  seeding: boolean;
  onLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onSeedData: () => Promise<void>;
  onSeedTrees: () => Promise<void>;
  onAddCompany: (input: CompanyInput) => Promise<string | undefined>;
  onUpdateCompany: (id: string, input: Partial<CompanyInput>) => Promise<void>;
  onDeleteCompany: (id: string) => Promise<void>;
  onAddSponsorship: (input: SponsorshipInput) => Promise<string | undefined>;
  onUpdateSponsorship: (id: string, input: SponsorshipInput) => Promise<void>;
  onDeleteSponsorship: (id: string) => Promise<void>;
  onAddTrackedTree: (input: TrackedTreeInput) => Promise<string | undefined>;
  onUpdateTrackedTree: (id: string, input: TrackedTreeInput) => Promise<void>;
  onDeleteTrackedTree: (id: string) => Promise<void>;
  onAddAdminUser: (uid: string, email: string, name: string) => Promise<void>;
  onRemoveAdminUser: (uid: string) => Promise<void>;
  onNavigate: (page: PageId) => void;
  onBack?: () => void;
}

export function AdminPanel({
  user,
  authLoading,
  isAdmin,
  companies,
  sponsorships,
  trees,
  hasFirestoreTrees,
  adminUsers,
  isSeeded,
  seeding,
  onLogin,
  onLogout,
  onSeedData,
  onSeedTrees,
  onAddCompany,
  onUpdateCompany,
  onDeleteCompany,
  onAddSponsorship,
  onUpdateSponsorship,
  onDeleteSponsorship,
  onAddTrackedTree,
  onUpdateTrackedTree,
  onDeleteTrackedTree,
  onAddAdminUser,
  onRemoveAdminUser,
  onNavigate,
  onBack,
}: AdminPanelProps) {
  const {
    lang,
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

  const [tab, setTab] = useState<'records' | 'tracker' | 'companies' | 'team'>('records');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [treeSearchQuery, setTreeSearchQuery] = useState('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [recordOpen, setRecordOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Sponsorship | null>(null);
  const [savingRecord, setSavingRecord] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const inspectionSectionRef = useRef<HTMLDivElement | null>(null);

  const [companyId, setCompanyId] = useState('');
  const [districtKey, setDistrictKey] = useState('Kurigram');
  const [upazila, setUpazila] = useState('Chilmari');
  const [manualUpazila, setManualUpazila] = useState(false);
  const [unionOrWard, setUnionOrWard] = useState('');
  const [village, setVillage] = useState('');
  const [totalTreesStr, setTotalTreesStr] = useState('500');
  const [speciesBreakdown, setSpeciesBreakdown] = useState<SpeciesCount[]>([
    { name: 'Mango', count: 200 },
    { name: 'Jamun', count: 150 },
    { name: 'Litchi', count: 150 },
  ]);
  const [customSpecies, setCustomSpecies] = useState('');
  const [plantedDate, setPlantedDate] = useState('12 Nov 2026');
  const [plantedTime, setPlantedTime] = useState('10:30 AM');
  const [coordinator, setCoordinator] = useState('Md. Rafiqul Islam');
  const [localPartner, setLocalPartner] = useState('Local Union Parishad');
  const [attendees, setAttendees] = useState('');
  const [survivalRateStr, setSurvivalRateStr] = useState('94');
  const [status, setStatus] = useState<ProjectStatus>('completed');
  const [notes, setNotes] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [inspections, setInspections] = useState<InspectionStage[]>([]);
  const [photoInputUrls, setPhotoInputUrls] = useState<Record<number, string>>({});

  const [companyOpen, setCompanyOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [savingCompany, setSavingCompany] = useState(false);
  const [companyError, setCompanyError] = useState<string | null>(null);
  const [compLocalName, setCompLocalName] = useState('');
  const [compNameEn, setCompNameEn] = useState('');
  const [compSector, setCompSector] = useState('');
  const [compWebsite, setCompWebsite] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [compColor, setCompColor] = useState(COLOR_PALETTE[0]);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [treeDialogOpen, setTreeDialogOpen] = useState(false);
  const [editingTree, setEditingTree] = useState<TrackedTree | null>(null);
  const [savingTree, setSavingTree] = useState(false);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [treeIdInput, setTreeIdInput] = useState('');
  const [treeSponsorshipId, setTreeSponsorshipId] = useState('');
  const [treeSpecies, setTreeSpecies] = useState('Mango');
  const [treeDistrict, setTreeDistrict] = useState('Kurigram');
  const [treeUpazila, setTreeUpazila] = useState('Chilmari');
  const [treeUnion, setTreeUnion] = useState('Raniganj Union');
  const [treeVillage, setTreeVillage] = useState('Charpara Village');
  const [treePlantingDate, setTreePlantingDate] = useState('10 Nov 2026');
  const [treeStatus, setTreeStatus] = useState<TreeTrackerStatus>('planted_pending');
  const [treeCheckedDate, setTreeCheckedDate] = useState('');
  const [treeNotes, setTreeNotes] = useState('');
  const [treePhotoRef, setTreePhotoRef] = useState('preset:0');

  const upazilaOptions = useMemo(() => {
    const dist = DISTRICT_AREAS[districtKey];
    return dist
      ? dist.upazilas.map((u) => locToEn(u.name))
      : EXTRA_UPAZILAS[districtKey] ?? [];
  }, [districtKey]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sponsorships.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.companyName.toLowerCase().includes(q) ||
        r.companyNameEn.toLowerCase().includes(q) ||
        txt(r.companyNameEn || r.companyName).toLowerCase().includes(q) ||
        r.districtKey.toLowerCase().includes(q) ||
        r.districtBn.toLowerCase().includes(q) ||
        r.upazila.toLowerCase().includes(q) ||
        locToEn(r.upazila).toLowerCase().includes(q) ||
        loc(r.upazila).toLowerCase().includes(q) ||
        r.village.toLowerCase().includes(q) ||
        locToEn(r.village).toLowerCase().includes(q) ||
        loc(r.village).toLowerCase().includes(q) ||
        r.species.some(
          (s) => s.toLowerCase().includes(q) || speciesName(s).toLowerCase().includes(q)
        )
      );
    });
  }, [sponsorships, searchQuery, statusFilter, txt, loc, speciesName]);

  const totalSponsoredTrees = sponsorships.reduce((sum, s) => sum + s.treeCount, 0);
  const coveredDistricts = new Set(sponsorships.map((s) => s.districtKey)).size;

  const openNewRecord = () => {
    setRecordError(null);
    setEditingRecord(null);
    setCompanyId(companies[0]?.id ?? '');
    setDistrictKey('Kurigram');
    const firstUpa = DISTRICT_AREAS.Kurigram?.upazilas[0]?.name ?? '';
    setUpazila(locToEn(firstUpa));
    setManualUpazila(false);
    setUnionOrWard('');
    setVillage('');
    setTotalTreesStr('500');
    setSpeciesBreakdown([
      { name: 'Mango', count: 200 },
      { name: 'Jamun', count: 150 },
      { name: 'Litchi', count: 150 },
    ]);
    setPlantedDate('12 Nov 2026');
    setPlantedTime('10:30 AM');
    setCoordinator('Md. Rafiqul Islam');
    setLocalPartner('Local Union Parishad');
    setAttendees(
      'Md. Rafiqul Islam (Coordinator), Local Union Parishad Chairman, Sponsor Representatives & 25 Youth Volunteers'
    );
    setSurvivalRateStr('94');
    setStatus('completed');
    setNotes('');
    setVideoUrl('');
    setInspections(buildDefaultInspections(500, '12 Nov 2026', 94));
    setRecordOpen(true);
  };

  const openEditRecord = (rec: Sponsorship, scrollToInspection = false) => {
    setRecordError(null);
    setEditingRecord(rec);
    setCompanyId(rec.companyId);
    setDistrictKey(rec.districtKey);
    const list =
      DISTRICT_AREAS[rec.districtKey]?.upazilas.map((u) => locToEn(u.name)) ??
      EXTRA_UPAZILAS[rec.districtKey] ??
      [];
    const upaEn = locToEn(rec.upazila);
    setManualUpazila(list.length === 0 || !list.includes(upaEn));
    setUpazila(upaEn);
    setUnionOrWard(locToEn(rec.unionOrWard));
    setVillage(locToEn(rec.village));
    const breakdown = buildSpeciesBreakdown(
      rec.treeCount,
      rec.species,
      rec.speciesBreakdown
    );
    setSpeciesBreakdown(breakdown);
    const sum = breakdown.reduce((acc, b) => acc + b.count, 0);
    setTotalTreesStr(String(sum));
    setPlantedDate(rec.plantedDate);
    setPlantedTime(rec.plantedTime || '10:30 AM');
    setCoordinator(rec.coordinator);
    setLocalPartner(rec.localPartner);
    setAttendees(
      rec.attendees ||
        `${rec.coordinator}, ${rec.localPartner}, & Community Volunteers`
    );
    setSurvivalRateStr(String(rec.survivalRate));
    setStatus(rec.status);
    setNotes(rec.notes);
    setVideoUrl(rec.videoUrl || '');
    setInspections(
      buildDefaultInspections(sum, rec.plantedDate, rec.survivalRate, rec.inspections)
    );
    setRecordOpen(true);
    if (scrollToInspection) {
      setTimeout(() => {
        inspectionSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 120);
    }
  };

  const updateInspectionField = <K extends keyof InspectionStage>(
    idx: number,
    field: K,
    value: InspectionStage[K]
  ) => {
    setInspections((prev) => {
      const next = prev.map((stage, i) =>
        i === idx ? { ...stage, [field]: value } : stage
      );
      if (field === 'survivingTrees' && idx === next.length - 1) {
        const total = Math.max(1, parseInt(totalTreesStr, 10) || 1);
        const rate = Math.min(100, Math.max(0, Math.round((Number(value) / total) * 100)));
        setSurvivalRateStr(String(rate));
      }
      return next;
    });
  };

  const togglePresetPhoto = (idx: number, photoRef: string) => {
    setInspections((prev) =>
      prev.map((stage, i) => {
        if (i !== idx) return stage;
        const current =
          stage.photoUrls && stage.photoUrls.length > 0
            ? stage.photoUrls
            : [stage.photoUrl];
        const exists = current.includes(photoRef);
        const nextPhotos = exists
          ? current.length > 1
            ? current.filter((p) => p !== photoRef)
            : current
          : current.length >= 8
          ? current
          : [...current, photoRef];
        return {
          ...stage,
          photoUrl: nextPhotos[0] ?? photoRef,
          photoUrls: nextPhotos,
        };
      })
    );
  };

  const addStagePhotoUrl = (idx: number) => {
    const raw = (photoInputUrls[idx] ?? '').trim();
    if (!raw || !/^https?:\/\/.+/i.test(raw)) return;
    setInspections((prev) =>
      prev.map((stage, i) => {
        if (i !== idx) return stage;
        const current =
          stage.photoUrls && stage.photoUrls.length > 0
            ? stage.photoUrls
            : [stage.photoUrl];
        if (current.includes(raw) || current.length >= 8) return stage;
        const nextPhotos = [...current, raw];
        return {
          ...stage,
          photoUrl: nextPhotos[0] ?? raw,
          photoUrls: nextPhotos,
        };
      })
    );
    setPhotoInputUrls((prev) => ({ ...prev, [idx]: '' }));
  };

  const removeStagePhoto = (idx: number, photoRef: string) => {
    setInspections((prev) =>
      prev.map((stage, i) => {
        if (i !== idx) return stage;
        const current =
          stage.photoUrls && stage.photoUrls.length > 0
            ? stage.photoUrls
            : [stage.photoUrl];
        if (current.length <= 1) return stage;
        const nextPhotos = current.filter((p) => p !== photoRef);
        return {
          ...stage,
          photoUrl: nextPhotos[0] ?? 'preset:0',
          photoUrls: nextPhotos,
        };
      })
    );
  };

  const addInspectionStage = () => {
    setInspections((prev) => {
      if (prev.length >= 12) return prev;
      const fallbackTrees = Math.max(1, parseInt(totalTreesStr, 10) || 500);
      const last = prev[prev.length - 1];
      const dayNum = (prev.length + 1) * 15;
      const p0 = `preset:${(prev.length * 2) % 6}`;
      const p1 = `preset:${(prev.length * 2 + 1) % 6}`;
      const p2 = `preset:${(prev.length * 2 + 2) % 6}`;
      return [
        ...prev,
        {
          id: `stage-${Date.now().toString(36)}`,
          stage: `After ${dayNum} Days`,
          date: last?.date || plantedDate || '12 Dec 2026',
          survivingTrees: last?.survivingTrees ?? fallbackTrees,
          condition: 'good',
          notes: 'Saplings inspected; healthy leaf growth and regular watering maintained.',
          photoUrl: p0,
          photoUrls: [p0, p1, p2],
        },
      ];
    });
  };

  const removeInspectionStage = (idx: number) => {
    setInspections((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)
    );
  };

  const handleDistrictChange = (nextDistrict: string) => {
    setDistrictKey(nextDistrict);
    const list =
      DISTRICT_AREAS[nextDistrict]?.upazilas.map((u) => locToEn(u.name)) ??
      EXTRA_UPAZILAS[nextDistrict] ??
      [];
    if (list.length > 0) {
      setManualUpazila(false);
      setUpazila(list[0] ?? '');
    } else {
      setManualUpazila(true);
      setUpazila('');
    }
  };

  const toggleSpeciesChip = (name: string) => {
    setSpeciesBreakdown((prev) => {
      const next = prev.some((s) => s.name === name)
        ? prev.filter((s) => s.name !== name)
        : prev.length >= 20
        ? prev
        : [...prev, { name, count: 100 }];
      const sum = next.reduce((acc, s) => acc + Math.max(0, s.count), 0);
      if (sum > 0) setTotalTreesStr(String(sum));
      return next;
    });
  };

  const addCustomSpeciesItem = () => {
    const clean = customSpecies.trim().slice(0, 60);
    if (!clean) return;
    setSpeciesBreakdown((prev) => {
      if (prev.some((s) => s.name === clean) || prev.length >= 20) return prev;
      const next = [...prev, { name: clean, count: 100 }];
      const sum = next.reduce((acc, s) => acc + Math.max(0, s.count), 0);
      setTotalTreesStr(String(sum));
      return next;
    });
    setCustomSpecies('');
  };

  const updateSpeciesCount = (name: string, rawVal: string) => {
    const val = Math.max(0, Math.min(1000000, parseInt(rawVal, 10) || 0));
    setSpeciesBreakdown((prev) => {
      const next = prev.map((s) => (s.name === name ? { ...s, count: val } : s));
      const sum = next.reduce((acc, s) => acc + s.count, 0);
      setTotalTreesStr(String(Math.max(1, sum)));
      return next;
    });
  };

  const distributeEvenly = () => {
    if (speciesBreakdown.length === 0) return;
    const target = Math.max(
      speciesBreakdown.length,
      Math.min(1000000, parseInt(totalTreesStr, 10) || 1)
    );
    const next = buildSpeciesBreakdown(
      target,
      speciesBreakdown.map((s) => s.name)
    );
    setSpeciesBreakdown(next);
    setTotalTreesStr(String(target));
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecordError(null);
    const comp = companies.find((c) => c.id === companyId);
    if (!comp) {
      setRecordError(
        t(
          'Please select or create a sponsor company first.',
          'অনুগ্রহ করে প্রথমে একটি স্পনসর কোম্পানি নির্বাচন বা তৈরি করুন।'
        )
      );
      return;
    }
    if (!upazila.trim() || !unionOrWard.trim() || !village.trim()) {
      setRecordError(
        t(
          'Please fill in upazila, union/ward, and village name.',
          'অনুগ্রহ করে উপজেলা, ইউনিয়ন/ওয়ার্ড এবং গ্রামের নাম লিখুন।'
        )
      );
      return;
    }
    const cleanBreakdown = speciesBreakdown
      .map((s) => ({
        name: s.name.trim().slice(0, 60),
        count: Math.round(Number(s.count) || 0),
      }))
      .filter((s) => s.name.length > 0 && s.count > 0);
    if (cleanBreakdown.length === 0) {
      setRecordError(
        t(
          'Please add at least one tree species with a count of 1 or more.',
          'অন্তত একটি প্রজাতির গাছে ১ বা তার বেশি সংখ্যা দিন।'
        )
      );
      return;
    }
    const total = Math.min(
      1000000,
      Math.max(
        1,
        cleanBreakdown.reduce((acc, s) => acc + s.count, 0)
      )
    );
    const parsedRate = survivalRateStr.trim() === '' ? 90 : Number(survivalRateStr);
    const safeRate = Number.isFinite(parsedRate)
      ? Math.max(0, Math.min(100, parsedRate))
      : 90;

    setSavingRecord(true);
    try {
      const payload: SponsorshipInput = {
        companyId: comp.id,
        companyName: comp.nameEn || comp.name,
        companyNameEn: comp.nameEn || comp.name,
        districtKey,
        districtBn: DISTRICT_BN_MAP[districtKey] ?? districtKey,
        upazila: upazila.trim(),
        unionOrWard: unionOrWard.trim(),
        village: village.trim(),
        treeCount: total,
        species: cleanBreakdown.map((s) => s.name),
        speciesBreakdown: cleanBreakdown,
        plantedDate: plantedDate.trim() || '12 Nov 2026',
        plantedTime: plantedTime.trim() || '10:30 AM',
        coordinator: coordinator.trim() || 'Md. Rafiqul Islam',
        localPartner: localPartner.trim() || 'Local Union Parishad',
        attendees:
          attendees.trim() ||
          `${coordinator.trim() || 'Md. Rafiqul Islam'}, ${localPartner.trim() || 'Local Union Parishad'}, & Community Volunteers`,
        survivalRate: safeRate,
        status,
        notes: notes.trim(),
        videoUrl: videoUrl.trim(),
        inspections,
      };
      if (editingRecord) {
        await onUpdateSponsorship(editingRecord.id, payload);
        setToast({
          type: 'ok',
          text: t(
            'Plantation record & inspection reports updated successfully.',
            'বৃক্ষরোপণ রেকর্ড ও ইন্সপেকশন রিপোর্ট সফলভাবে আপডেট হয়েছে।'
          ),
        });
      } else {
        await onAddSponsorship(payload);
        setToast({
          type: 'ok',
          text: t(
            'New plantation record saved to database!',
            'নতুন বৃক্ষরোপণ রেকর্ড ডেটাবেসে সংরক্ষিত হয়েছে!'
          ),
        });
      }
      setRecordOpen(false);
    } catch (err) {
      setRecordError(
        err instanceof Error
          ? err.message
          : t(
              'Failed to save plantation record.',
              'বৃক্ষরোপণ রেকর্ড সংরক্ষণ ব্যর্থ হয়েছে।'
            )
      );
    } finally {
      setSavingRecord(false);
    }
  };

  const openNewCompany = () => {
    setCompanyError(null);
    setEditingCompany(null);
    setCompLocalName('');
    setCompNameEn('');
    setCompSector('Corporate & Industrial');
    setCompWebsite('');
    setCompDesc('');
    setCompColor(COLOR_PALETTE[companies.length % COLOR_PALETTE.length]);
    setCompanyOpen(true);
  };

  const openEditCompany = (comp: Company) => {
    setCompanyError(null);
    setEditingCompany(comp);
    setCompLocalName(comp.nameEn || comp.name);
    setCompNameEn(comp.nameEn || comp.name);
    setCompSector(comp.sector);
    setCompWebsite(comp.website);
    setCompDesc(comp.description);
    setCompColor(comp.brandColor || COLOR_PALETTE[0]);
    setCompanyOpen(true);
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setCompanyError(null);
    const primary = (compNameEn || compLocalName).trim();
    if (!primary) {
      setCompanyError(
        t(
          'Please enter the sponsor company name.',
          'অনুগ্রহ করে স্পনসর কোম্পানির নাম লিখুন।'
        )
      );
      return;
    }
    const cleanWeb = compWebsite.trim();
    if (cleanWeb && !/^https?:\/\/.+/i.test(cleanWeb)) {
      setCompanyError(
        t(
          'Please enter a valid website URL (starting with https://).',
          'সঠিক ওয়েবসাইট URL লিখুন (https:// দিয়ে শুরু)।'
        )
      );
      return;
    }
    setSavingCompany(true);
    try {
      const payload: CompanyInput = {
        name: compLocalName.trim() || primary,
        nameEn: compNameEn.trim() || primary,
        sector: compSector.trim() || 'Corporate Sponsor',
        website: cleanWeb,
        description: compDesc.trim(),
        brandColor: compColor,
      };
      if (editingCompany) {
        await onUpdateCompany(editingCompany.id, payload);
        setToast({
          type: 'ok',
          text: t('Company details updated.', 'কোম্পানির তথ্য আপডেট হয়েছে।'),
        });
      } else {
        await onAddCompany(payload);
        setToast({
          type: 'ok',
          text: t('New sponsor company added.', 'নতুন স্পনসর কোম্পানি যুক্ত হয়েছে।'),
        });
      }
      setCompanyOpen(false);
    } catch (err) {
      setCompanyError(
        err instanceof Error
          ? err.message
          : t(
              'Failed to save company details.',
              'কোম্পানির তথ্য সংরক্ষণ ব্যর্থ হয়েছে।'
            )
      );
    } finally {
      setSavingCompany(false);
    }
  };

  const handleDeleteRecord = async (rec: Sponsorship) => {
    try {
      await onDeleteSponsorship(rec.id);
      const label = loc(rec.village);
      setToast({
        type: 'ok',
        text: t(`Deleted record for "${label}".`, `"${label}"-এর রেকর্ড মুছে ফেলা হয়েছে।`),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : t('Failed to delete record.', 'রেকর্ড মুছে ফেলা ব্যর্থ হয়েছে।'),
      });
    }
  };

  const filteredAdminTrees = useMemo(() => {
    const q = treeSearchQuery.trim().toLowerCase();
    if (!q) return trees;
    return trees.filter(
      (tr) =>
        tr.id.toLowerCase().includes(q) ||
        tr.species.toLowerCase().includes(q) ||
        speciesName(tr.species).toLowerCase().includes(q) ||
        loc(tr.village).toLowerCase().includes(q) ||
        loc(tr.unionOrWard).toLowerCase().includes(q) ||
        loc(tr.districtKey).toLowerCase().includes(q) ||
        tr.plantingDate.toLowerCase().includes(q)
    );
  }, [trees, treeSearchQuery, speciesName, loc]);

  const openNewTree = () => {
    setTreeError(null);
    setEditingTree(null);
    const defaultSp = sponsorships[0];
    setTreeIdInput('');
    setTreeSponsorshipId(defaultSp?.id ?? '');
    setTreeSpecies(defaultSp?.species[0] ?? 'Mango');
    setTreeDistrict(defaultSp?.districtKey ?? 'Kurigram');
    setTreeUpazila(locToEn(defaultSp?.upazila ?? 'Chilmari'));
    setTreeUnion(locToEn(defaultSp?.unionOrWard ?? 'Raniganj Union'));
    setTreeVillage(locToEn(defaultSp?.village ?? 'Charpara Village'));
    setTreePlantingDate(defaultSp?.plantedDate ?? '10 Nov 2026');
    setTreeStatus('planted_pending');
    setTreeCheckedDate('');
    setTreeNotes('');
    setTreePhotoRef('preset:0');
    setTreeDialogOpen(true);
  };

  const openEditTree = (tr: TrackedTree) => {
    setTreeError(null);
    setEditingTree(tr);
    setTreeIdInput(tr.id);
    setTreeSponsorshipId(tr.sponsorshipId);
    setTreeSpecies(tr.species);
    setTreeDistrict(tr.districtKey);
    setTreeUpazila(locToEn(tr.upazila));
    setTreeUnion(locToEn(tr.unionOrWard));
    setTreeVillage(locToEn(tr.village));
    setTreePlantingDate(tr.plantingDate);
    setTreeStatus(tr.status);
    setTreeCheckedDate(tr.lastCheckedDate);
    setTreeNotes(tr.notes);
    setTreePhotoRef(tr.photoUrls[0] ?? 'preset:0');
    setTreeDialogOpen(true);
  };

  const handleSaveTree = async (e: React.FormEvent) => {
    e.preventDefault();
    setTreeError(null);
    if (!treeSpecies.trim() || !treeUpazila.trim() || !treeUnion.trim() || !treeVillage.trim()) {
      setTreeError(
        t(
          'Please fill in species, upazila, union/ward, and village.',
          'অনুগ্রহ করে প্রজাতি, উপজেলা, ইউনিয়ন/ওয়ার্ড এবং গ্রামের নাম লিখুন।'
        )
      );
      return;
    }
    const linkedSp = sponsorships.find((s) => s.id === treeSponsorshipId);
    setSavingTree(true);
    try {
      const payload: TrackedTreeInput = {
        id: editingTree ? editingTree.id : treeIdInput.trim() || undefined,
        sponsorshipId: linkedSp?.id ?? '',
        companyId: linkedSp?.companyId ?? editingTree?.companyId ?? '',
        companyName: linkedSp?.companyName ?? editingTree?.companyName ?? '',
        companyNameEn: linkedSp?.companyNameEn ?? editingTree?.companyNameEn ?? '',
        species: treeSpecies.trim(),
        plantingDate: treePlantingDate.trim() || '10 Nov 2026',
        districtKey: treeDistrict,
        districtBn: DISTRICT_BN_MAP[treeDistrict] ?? treeDistrict,
        upazila: treeUpazila.trim(),
        unionOrWard: treeUnion.trim(),
        village: treeVillage.trim(),
        status: treeStatus,
        lastCheckedDate:
          treeStatus === 'planted_pending' ? '' : treeCheckedDate.trim(),
        notes: treeNotes.trim(),
        photoUrls: [treePhotoRef.trim() || 'preset:0'],
        updatedAtMs: Date.now(),
      };
      if (editingTree) {
        await onUpdateTrackedTree(editingTree.id, payload);
        setToast({
          type: 'ok',
          text: t(
            `Updated tree record "${editingTree.id}".`,
            `গাছের রেকর্ড "${editingTree.id}" আপডেট হয়েছে।`
          ),
        });
      } else {
        const newId = await onAddTrackedTree(payload);
        setToast({
          type: 'ok',
          text: t(
            `Registered tree "${newId ?? ''}" to tracker.`,
            `নতুন গাছ "${newId ?? ''}" ট্র্যাকারে যুক্ত হয়েছে।`
          ),
        });
      }
      setTreeDialogOpen(false);
    } catch (err) {
      setTreeError(
        err instanceof Error
          ? err.message
          : t('Failed to save tree record.', 'গাছের রেকর্ড সংরক্ষণ ব্যর্থ হয়েছে।')
      );
    } finally {
      setSavingTree(false);
    }
  };

  const handleDeleteTree = async (tr: TrackedTree) => {
    try {
      await onDeleteTrackedTree(tr.id);
      setToast({
        type: 'ok',
        text: t(
          `Deleted tree record "${tr.id}".`,
          `গাছের রেকর্ড "${tr.id}" মুছে ফেলা হয়েছে।`
        ),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : t('Failed to delete tree record.', 'গাছের রেকর্ড মুছে ফেলা ব্যর্থ হয়েছে।'),
      });
    }
  };

  const handleDeleteCompany = async (comp: Company) => {
    const hasRecords = sponsorships.some((s) => s.companyId === comp.id);
    const label = txt(comp.nameEn || comp.name);
    if (hasRecords) {
      setToast({
        type: 'err',
        text: t(
          `"${label}" has linked plantation records. Delete or reassign them first.`,
          `"${label}"-এর অধীনে বৃক্ষরোপণ রেকর্ড রয়েছে। আগে সেগুলো মুছুন বা পরিবর্তন করুন।`
        ),
      });
      return;
    }
    try {
      await onDeleteCompany(comp.id);
      setToast({
        type: 'ok',
        text: t(`Deleted "${label}".`, `"${label}" মুছে ফেলা হয়েছে।`),
      });
    } catch (err) {
      setToast({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : t('Failed to delete company.', 'কোম্পানি মুছে ফেলা ব্যর্থ হয়েছে।'),
      });
    }
  };

  if (authLoading) {
    return (
      <AppShell currentPage="admin" onNavigate={onNavigate} fullScroll>
        <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-24 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="mt-3 text-sm text-muted-foreground">
            {t('Verifying account...', 'অ্যাকাউন্ট যাচাই করা হচ্ছে...')}
          </p>
        </div>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell currentPage="admin" onNavigate={onNavigate} fullScroll>
        <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
          <button
            type="button"
            onClick={onBack ?? (() => onNavigate('map'))}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-primary cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('Back', 'ফিরে যান')}</span>
          </button>
          <div className="border-y border-border/70 py-8 text-center">
            <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-secondary text-primary">
              <Shield className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-foreground">
              {t('NGO Admin Panel', 'এনজিও অ্যাডমিন প্যানেল')}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {t(
                'Sign in with your authorized Google account to add, update, and manage sponsor companies and plantation records.',
                'স্পনসর কোম্পানি ও বৃক্ষরোপণ রেকর্ড যোগ, আপডেট ও পরিচালনা করতে অনুমোদিত গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।'
              )}
            </p>
            {toast?.type === 'err' && (
              <div className="mt-4 border-l-2 border-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {toast.text}
              </div>
            )}
            <button
              onClick={async () => {
                setSigningIn(true);
                setToast(null);
                try {
                  await onLogin();
                } catch (err) {
                  setToast({
                    type: 'err',
                    text:
                      err instanceof Error
                        ? err.message
                        : t('Google sign-in failed.', 'গুগল সাইন-ইন ব্যর্থ হয়েছে।'),
                  });
                } finally {
                  setSigningIn(false);
                }
              }}
              disabled={signingIn}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>
                {signingIn
                  ? t('Signing in...', 'সাইন ইন হচ্ছে...')
                  : t('Sign in with Google', 'গুগল দিয়ে সাইন ইন করুন')}
              </span>
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!isAdmin) {
    return (
      <AppShell currentPage="admin" onNavigate={onNavigate} fullScroll>
        <div className="mx-auto max-w-lg px-4 py-16 sm:py-24">
          <div className="border-y border-border/70 py-8">
            <div className="flex items-center gap-3 text-destructive">
              <AlertCircle className="h-6 w-6 shrink-0" />
              <h1 className="font-display text-xl font-bold">
                {t('Admin Permission Required', 'অ্যাডমিন অনুমোদন প্রয়োজন')}
              </h1>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {lang === 'bn' ? (
                <>
                  আপনি <strong>{user.email}</strong> হিসেবে সাইন ইন করেছেন, কিন্তু এই
                  অ্যাকাউন্টে এখনো অ্যাডমিন অ্যাক্সেস নেই। অনুমোদনের জন্য নিচের UID-টি মূল
                  অ্যাডমিনের কাছে পাঠান:
                </>
              ) : (
                <>
                  You are signed in as <strong>{user.email}</strong>, which does not have
                  admin access yet. Send the UID below to the primary admin to request
                  approval:
                </>
              )}
            </p>
            <div className="mt-3 border-y border-border/60 bg-muted/50 px-3 py-2.5 font-mono text-xs text-foreground select-all break-all">
              {user.uid}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('Switch Account', 'অ্যাকাউন্ট পরিবর্তন')}</span>
              </button>
              <button
                type="button"
                onClick={onBack ?? (() => onNavigate('map'))}
                className="bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
              >
                {t('Back to Map', 'মানচিত্রে ফিরুন')}
              </button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell currentPage="admin" onNavigate={onNavigate} fullScroll>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
        <button
          type="button"
          onClick={onBack ?? (() => onNavigate('map'))}
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase transition-colors hover:text-primary cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t('Back', 'ফিরে যান')}</span>
        </button>
        <div className="flex flex-col gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-primary">
                {t('NGO Operations Dashboard', 'এনজিও অপারেশনস ড্যাশবোর্ড')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{user.email}</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-3xl">
              {t('Sponsorship & Plantation Admin', 'স্পনসরশিপ ও বৃক্ষরোপণ অ্যাডমিন')}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSeeded === false && (
              <button
                onClick={onSeedData}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 border border-primary/40 bg-secondary px-3 py-2 text-xs font-semibold text-primary hover:bg-secondary/80 cursor-pointer"
              >
                <Database className="h-3.5 w-3.5" />
                <span>
                  {seeding
                    ? t('Syncing...', 'সিঙ্ক হচ্ছে...')
                    : t('Save Starter Data to DB', 'স্টার্টার ডেটা সেভ করুন')}
                </span>
              </button>
            )}
            {isSeeded === true && !hasFirestoreTrees && (
              <button
                onClick={onSeedTrees}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 border border-primary/40 bg-secondary px-3 py-2 text-xs font-semibold text-primary hover:bg-secondary/80 cursor-pointer"
              >
                <Database className="h-3.5 w-3.5" />
                <span>
                  {seeding
                    ? t('Syncing...', 'সিঙ্ক হচ্ছে...')
                    : t('Sync Tree Tracker to DB', 'গাছ ট্র্যাকার সিঙ্ক করুন')}
                </span>
              </button>
            )}
            <button
              onClick={
                tab === 'companies'
                  ? openNewCompany
                  : tab === 'tracker'
                  ? openNewTree
                  : openNewRecord
              }
              className="inline-flex items-center gap-1.5 bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>
                {tab === 'companies'
                  ? t('Add Sponsor Company', 'নতুন কোম্পানি যোগ')
                  : tab === 'tracker'
                  ? t('Register Tracked Tree', 'নতুন গাছ নিবন্ধন')
                  : t('New Plantation Record', 'নতুন বৃক্ষরোপণ রেকর্ড')}
              </span>
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t('Sign Out', 'সাইন আউট')}</span>
            </button>
          </div>
        </div>

        {toast && (
          <div
            className={`mt-4 flex items-center justify-between gap-3 border-l-2 px-4 py-3 text-sm ${
              toast.type === 'ok'
                ? 'border-primary bg-secondary/60 text-foreground'
                : 'border-destructive bg-destructive/10 text-destructive'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
            <button onClick={() => setToast(null)} className="p-1 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <dl className="mt-5 grid grid-cols-2 gap-y-4 border-b border-border/70 pb-5 sm:grid-cols-4 sm:divide-x sm:divide-border/60">
          <div className="min-w-0 pr-4">
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {t('Sponsor Companies', 'স্পনসর কোম্পানি')}
            </dt>
            <dd className="mt-1 font-num text-2xl font-bold text-foreground">
              {num(companies.length)}
            </dd>
          </div>
          <div className="min-w-0 sm:px-5">
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {t('Plantation Projects', 'বৃক্ষরোপণ প্রজেক্ট')}
            </dt>
            <dd className="mt-1 font-num text-2xl font-bold text-foreground">
              {num(sponsorships.length)}
            </dd>
          </div>
          <div className="min-w-0 pr-4 sm:px-5">
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {t('Sponsored Trees', 'স্পনসরকৃত গাছ')}
            </dt>
            <dd className="mt-1 font-num text-2xl font-bold text-primary">
              {num(totalSponsoredTrees)}
            </dd>
          </div>
          <div className="min-w-0 sm:pl-5">
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {t('Districts Covered', 'আওতাভুক্ত জেলা')}
            </dt>
            <dd className="mt-1 font-num text-2xl font-bold text-foreground">
              {num(coveredDistricts)} / {num(64)}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex items-center gap-1 overflow-x-auto border-b border-border/70">
          {(
            [
              {
                id: 'records',
                label: t('Plantation Records', 'বৃক্ষরোপণ রেকর্ড'),
                icon: Trees,
              },
              {
                id: 'tracker',
                label: t('Tracked Trees', 'ট্র্যাক করা গাছ'),
                icon: Sprout,
              },
              {
                id: 'companies',
                label: t('Sponsor Companies', 'স্পনসর কোম্পানি'),
                icon: Building2,
              },
              {
                id: 'team',
                label: t('Admin Team', 'অ্যাডমিন টিম'),
                icon: Shield,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'border-primary text-primary font-semibold'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'records' && (
          <section className="mt-5">
            <div className="flex flex-col gap-3 border-b border-border/70 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(
                    'Search company, district, village, or species...',
                    'কোম্পানি, জেলা, গ্রাম বা প্রজাতি খুঁজুন...'
                  )}
                  className="w-full bg-transparent py-1.5 pr-3 pl-6 text-sm outline-none placeholder:text-muted-foreground/70"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1 self-start">
                {(['all', 'completed', 'ongoing', 'planned'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      statusFilter === st
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {st === 'all' ? t('All', 'সব') : statusText(st)}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="border-b border-border/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 pr-4 font-semibold">
                      {t('Sponsor Company', 'স্পনসর কোম্পানি')}
                    </th>
                    <th className="px-4 py-3 font-semibold">
                      {t('Location (District & Village)', 'অবস্থান (জেলা ও গ্রাম)')}
                    </th>
                    <th className="px-4 py-3 font-semibold text-right">
                      {t('Trees', 'গাছ')}
                    </th>
                    <th className="px-4 py-3 font-semibold">
                      {t('Species', 'প্রজাতি')}
                    </th>
                    <th className="px-4 py-3 font-semibold">
                      {t('Date & Status', 'তারিখ ও অবস্থা')}
                    </th>
                    <th className="py-3 pl-4 font-semibold text-right">
                      {t('Actions', 'অ্যাকশন')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 border-b border-border/60">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-12 text-center text-muted-foreground"
                      >
                        {t(
                          'No plantation records found. Click "New Plantation Record" to add one.',
                          'কোনো বৃক্ষরোপণ রেকর্ড পাওয়া যায়নি। নতুন যোগ করতে "নতুন বৃক্ষরোপণ রেকর্ড"-এ ক্লিক করুন।'
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((rec) => (
                      <tr
                        key={rec.id}
                        className="hover:bg-secondary/20 transition-colors"
                      >
                        <td className="py-3.5 pr-4">
                          <div className="font-semibold text-foreground">
                            {txt(rec.companyNameEn || rec.companyName)}
                          </div>
                          {rec.companyName &&
                            rec.companyName !== rec.companyNameEn &&
                            lang === 'en' && (
                              <div className="text-[11px] text-muted-foreground">
                                {rec.companyName}
                              </div>
                            )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-foreground">
                            {loc(rec.village)}, {loc(rec.unionOrWard)}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {loc(rec.upazila)}, {loc(rec.districtKey)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap font-num font-bold text-primary">
                          {num(rec.treeCount)}
                        </td>
                        <td className="px-4 py-3.5 max-w-[220px]">
                          <div className="truncate font-num text-xs text-foreground">
                            {buildSpeciesBreakdown(
                              rec.treeCount,
                              rec.species,
                              rec.speciesBreakdown
                            )
                              .map((s) => `${speciesName(s.name)} (${num(s.count)})`)
                              .join(', ')}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="text-xs font-medium text-foreground">
                            {statusText(rec.status)}
                          </div>
                          <div className="font-num text-[11px] text-muted-foreground">
                            {dateText(rec.plantedDate)}
                          </div>
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => openEditRecord(rec, true)}
                              title={t(
                                'Update Growth & Inspection',
                                'গ্রোথ ও ইন্সপেকশন আপডেট'
                              )}
                              className="inline-flex items-center gap-1 border border-primary/30 bg-secondary/70 px-2 py-1 text-xs font-semibold text-primary hover:bg-secondary cursor-pointer"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5" />
                              <span>{t('Inspection', 'ইন্সপেকশন')}</span>
                            </button>
                            <button
                              onClick={() => openEditRecord(rec, false)}
                              title={t('Edit', 'সম্পাদনা')}
                              className="p-1.5 text-muted-foreground hover:bg-secondary hover:text-primary cursor-pointer"
                            >
                              <PenLine className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteRecord(rec)}
                              title={t('Delete', 'মুছুন')}
                              className="p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'tracker' && (
          <section className="mt-5">
            <div className="flex flex-col gap-3 border-b border-border/70 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={treeSearchQuery}
                  onChange={(e) => setTreeSearchQuery(e.target.value)}
                  placeholder={t(
                    'Search Tree ID, species, union/ward, area, or date...',
                    'গাছের আইডি, প্রজাতি, ইউনিয়ন/ওয়ার্ড, এলাকা বা তারিখ খুঁজুন...'
                  )}
                  className="w-full bg-transparent py-1.5 pr-3 pl-6 text-sm outline-none placeholder:text-muted-foreground/70"
                />
              </div>
              <span className="font-num text-xs text-muted-foreground">
                {num(filteredAdminTrees.length)} {t('tracked trees', 'টি ট্র্যাক করা গাছ')}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="border-b border-border/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 pr-4 font-semibold">
                      {t('Tree ID & Species', 'গাছ আইডি ও প্রজাতি')}
                    </th>
                    <th className="px-4 py-3 font-semibold">
                      {t('Area & Location', 'এলাকা ও অবস্থান')}
                    </th>
                    <th className="px-4 py-3 font-semibold">
                      {t('Status', 'অবস্থা')}
                    </th>
                    <th className="px-4 py-3 font-semibold">
                      {t('Planted / Checked', 'রোপণ / যাচাই')}
                    </th>
                    <th className="py-3 pl-4 font-semibold text-right">
                      {t('Actions', 'অ্যাকশন')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 border-b border-border/60">
                  {filteredAdminTrees.slice(0, 60).map((tr) => (
                    <tr key={tr.id} className="hover:bg-secondary/20 transition-colors">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-foreground">
                          {speciesName(tr.species)}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {tr.id}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-foreground">
                          {loc(tr.village)}, {loc(tr.unionOrWard)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {loc(tr.upazila)}, {loc(tr.districtKey)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-foreground">
                        {treeTrackerStatusLabel(tr.status, lang)}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground font-num whitespace-nowrap">
                        <div>{dateText(tr.plantingDate)}</div>
                        <div className="text-[11px]">
                          {tr.lastCheckedDate
                            ? dateText(tr.lastCheckedDate)
                            : t('Follow-up pending', 'ফলো-আপ বাকি')}
                        </div>
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEditTree(tr)}
                            title={t('Edit', 'সম্পাদনা')}
                            className="p-1.5 text-muted-foreground hover:bg-secondary hover:text-primary cursor-pointer"
                          >
                            <PenLine className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteTree(tr)}
                            title={t('Delete', 'মুছুন')}
                            className="p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'companies' && (
          <section className="mt-2">
            <div className="divide-y divide-border/60 border-b border-border/60">
              {companies.map((comp, idx) => {
                const linked = sponsorships.filter((s) => s.companyId === comp.id);
                const compTrees = linked.reduce((sum, s) => sum + s.treeCount, 0);
                const label = txt(comp.nameEn || comp.name);
                return (
                  <div
                    key={comp.id}
                    className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-start gap-3.5">
                      <span className="w-6 shrink-0 pt-1 font-num text-xs font-semibold text-muted-foreground">
                        {padNum(idx + 1, 2)}
                      </span>
                      <span
                        className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: comp.brandColor || '#0F766E' }}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-bold text-foreground">
                            {label}
                          </h3>
                          <span className="text-xs text-muted-foreground">
                            · {txt(comp.sector)}
                          </span>
                        </div>
                        {comp.description && (
                          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                            {txt(comp.description)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-6 pl-9 sm:justify-end sm:pl-0">
                      <div className="flex items-center gap-5 text-xs">
                        <div>
                          <span className="text-muted-foreground">
                            {t('Projects:', 'প্রজেক্ট:')}{' '}
                          </span>
                          <strong className="font-num text-foreground">
                            {num(linked.length)}
                          </strong>
                        </div>
                        <span className="font-num text-sm font-bold text-primary">
                          {num(compTrees)} {t('trees', 'টি গাছ')}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          onClick={() => openEditCompany(comp)}
                          title={t('Edit', 'সম্পাদনা')}
                          className="p-1.5 text-muted-foreground hover:bg-secondary hover:text-primary cursor-pointer"
                        >
                          <PenLine className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteCompany(comp)}
                          title={t('Delete', 'মুছুন')}
                          className="p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'team' && (
          <section className="mt-6 grid gap-8 lg:grid-cols-2 lg:divide-x lg:divide-border/70">
            <div className="lg:pr-8">
              <h2 className="text-base font-bold text-foreground">
                {t('Authorized Admins', 'অনুমোদিত অ্যাডমিন')}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  'Only verified Google accounts listed below can modify database records.',
                  'শুধুমাত্র নিচের অনুমোদিত গুগল অ্যাকাউন্টগুলো ডেটাবেস রেকর্ড পরিবর্তন করতে পারবে।'
                )}
              </p>
              <div className="mt-4 divide-y divide-border/60 border-y border-border/60">
                <div className="flex items-center justify-between py-3.5">
                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      {t('Primary Admin (Owner)', 'প্রধান অ্যাডমিন (মালিক)')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {PRIMARY_ADMIN_EMAIL}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    {t('Active', 'সক্রিয়')}
                  </span>
                </div>
                {adminUsers.map((admin) => (
                  <div
                    key={admin.uid}
                    className="flex items-center justify-between py-3.5"
                  >
                    <div>
                      <div className="text-sm font-semibold text-foreground">
                        {admin.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {admin.email} ·{' '}
                        <span className="font-mono">{admin.uid.slice(0, 10)}...</span>
                      </div>
                    </div>
                    {admin.uid !== user.uid && (
                      <button
                        onClick={() => onRemoveAdminUser(admin.uid)}
                        className="p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newAdminUid.trim() || !newAdminEmail.trim() || !newAdminName.trim()) {
                  return;
                }
                setAddingAdmin(true);
                try {
                  await onAddAdminUser(newAdminUid, newAdminEmail, newAdminName);
                  setNewAdminUid('');
                  setNewAdminEmail('');
                  setNewAdminName('');
                  setToast({
                    type: 'ok',
                    text: t('New admin access added.', 'নতুন অ্যাডমিন অ্যাক্সেস যুক্ত হয়েছে।'),
                  });
                } catch (err) {
                  setToast({
                    type: 'err',
                    text:
                      err instanceof Error
                        ? err.message
                        : t('Failed to add admin.', 'অ্যাডমিন যুক্ত করা ব্যর্থ হয়েছে।'),
                  });
                } finally {
                  setAddingAdmin(false);
                }
              }}
              className="lg:pl-8"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-primary" />
                <h2 className="text-base font-bold text-foreground">
                  {t('Add New Admin', 'নতুন অ্যাডমিন যোগ করুন')}
                </h2>
              </div>
              <div className="mt-4 flex flex-col gap-3.5">
                <div>
                  <label className="text-xs font-medium text-foreground">
                    {t('Name', 'নাম')}
                  </label>
                  <input
                    required
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder={t('e.g. Md. Rafiqul Islam', 'যেমন: মো. রফিকুল ইসলাম')}
                    className="mt-1 w-full border-b border-border bg-transparent px-1 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-foreground">
                    {t('Google Email', 'গুগল ইমেইল')}
                  </label>
                  <input
                    required
                    type="email"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="staff@example.com"
                    className="mt-1 w-full border-b border-border bg-transparent px-1 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-foreground">
                    {t('Firebase User UID', 'ফায়ারবেজ ইউজার UID')}
                  </label>
                  <input
                    required
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder={t(
                      "Enter user's Firebase UID",
                      'ইউজারের Firebase UID লিখুন'
                    )}
                    className="mt-1 w-full border-b border-border bg-transparent px-1 py-2 font-mono text-xs outline-none focus:border-primary"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingAdmin}
                  className="mt-2 self-start bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {addingAdmin
                    ? t('Adding...', 'যোগ হচ্ছে...')
                    : t('Grant Admin Access', 'অ্যাডমিন অ্যাক্সেস দিন')}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>

      <Dialog open={recordOpen} onOpenChange={setRecordOpen}>
        <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
          <DialogTitle className="font-display text-xl font-bold">
            {editingRecord
              ? t(
                  'Edit Plantation Record & Inspection',
                  'বৃক্ষরোপণ রেকর্ড ও ইন্সপেকশন আপডেট'
                )
              : t('New Corporate Plantation Record', 'নতুন কর্পোরেট বৃক্ষরোপণ রেকর্ড')}
          </DialogTitle>
          <form onSubmit={handleSaveRecord} className="mt-3 flex flex-col gap-4">
            {recordError && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{recordError}</span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {t('Sponsor Company *', 'স্পনসর কোম্পানি *')}
                </label>
                <div className="mt-1 flex gap-2">
                  <select
                    required
                    value={companyId}
                    onChange={(e) => setCompanyId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  >
                    <option value="">
                      {t('Select company', 'কোম্পানি নির্বাচন করুন')}
                    </option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {txt(c.nameEn || c.name)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground">
                    {t('Total Trees Planted *', 'মোট রোপিত গাছ *')}
                  </label>
                  {speciesBreakdown.length > 0 &&
                    speciesBreakdown.reduce((acc, s) => acc + s.count, 0) !==
                      (parseInt(totalTreesStr, 10) || 0) && (
                      <button
                        type="button"
                        onClick={distributeEvenly}
                        className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        {t('Distribute evenly', 'সমানভাবে বণ্টন করুন')}
                      </button>
                    )}
                </div>
                <input
                  required
                  type="number"
                  min={1}
                  max={1000000}
                  value={totalTreesStr}
                  onChange={(e) => setTotalTreesStr(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 font-num text-sm outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-secondary/20 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary">
                <MapPin className="h-3.5 w-3.5" />
                <span>
                  {t('Plantation Location Details', 'বৃক্ষরোপণ স্থানের বিবরণ')}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-foreground">
                    {t('District *', 'জেলা *')}
                  </label>
                  <select
                    value={districtKey}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  >
                    {SORTED_DISTRICTS.map(([key]) => (
                      <option key={key} value={key}>
                        {loc(key)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-foreground">
                      {t('Upazila / City *', 'উপজেলা / সিটি *')}
                    </label>
                    {upazilaOptions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setManualUpazila(!manualUpazila)}
                        className="text-[11px] text-primary hover:underline cursor-pointer"
                      >
                        {manualUpazila
                          ? t('Choose from list', 'তালিকা থেকে বেছে নিন')
                          : t('Enter manually', 'নিজে লিখুন')}
                      </button>
                    )}
                  </div>
                  {upazilaOptions.length > 0 && !manualUpazila ? (
                    <select
                      value={upazila}
                      onChange={(e) => setUpazila(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    >
                      {upazilaOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {loc(opt)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      value={upazila}
                      onChange={(e) => setUpazila(e.target.value)}
                      placeholder={t(
                        'Enter upazila / city name',
                        'উপজেলা / সিটির নাম লিখুন'
                      )}
                      className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    />
                  )}
                </div>

                <div>
                  <label className="text-xs font-medium text-foreground">
                    {t('Union / Ward *', 'ইউনিয়ন / ওয়ার্ড *')}
                  </label>
                  <input
                    required
                    value={unionOrWard}
                    onChange={(e) => setUnionOrWard(e.target.value)}
                    placeholder={t(
                      'e.g. Raniganj Union or Ward 12',
                      'যেমন: রানীগঞ্জ ইউনিয়ন বা ওয়ার্ড নং ১২'
                    )}
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-foreground">
                    {t('Village / Planting Spot *', 'গ্রাম / রোপণ স্থান *')}
                  </label>
                  <input
                    required
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder={t('e.g. Charpara Village', 'যেমন: চরপাড়া গ্রাম')}
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Sprout className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {t('Tree Species & Count *', 'গাছের প্রজাতি ও সংখ্যা *')} (
                    {num(speciesBreakdown.length)} {t('species', 'প্রজাতি')})
                  </span>
                </label>
                <span className="font-num text-xs font-semibold text-primary">
                  {t('Total:', 'মোট:')}{' '}
                  {num(speciesBreakdown.reduce((acc, s) => acc + s.count, 0))}{' '}
                  {t('trees', 'টি গাছ')}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {SPECIES_LIST.map((sp) => {
                  const selected = speciesBreakdown.some((s) => s.name === sp);
                  return (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => toggleSpeciesChip(sp)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-foreground hover:bg-secondary'
                      }`}
                    >
                      {speciesName(sp)}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={customSpecies}
                  onChange={(e) => setCustomSpecies(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSpeciesItem();
                    }
                  }}
                  placeholder={t(
                    'Add custom species (e.g. Shal, Teak)...',
                    'নতুন প্রজাতি যোগ করুন (যেমন: শাল, সেগুন)...'
                  )}
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={addCustomSpeciesItem}
                  className="rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground hover:bg-secondary/80 cursor-pointer"
                >
                  {t('Add', 'যোগ')}
                </button>
              </div>

              {speciesBreakdown.length > 0 && (
                <div className="mt-3 divide-y divide-border/60 rounded-xl border border-border/80 bg-secondary/15">
                  {speciesBreakdown.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-3 px-3 py-2"
                    >
                      <span className="text-xs font-semibold text-foreground">
                        {speciesName(item.name)}
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={1000000}
                          value={item.count || ''}
                          onChange={(e) => updateSpeciesCount(item.name, e.target.value)}
                          className="w-24 rounded-md border border-border bg-background px-2.5 py-1 text-right font-num text-xs font-semibold outline-none focus:border-primary"
                        />
                        <span className="text-xs text-muted-foreground">
                          {t('trees', 'টি গাছ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleSpeciesChip(item.name)}
                          aria-label={t(
                            `Remove ${speciesName(item.name)}`,
                            `${speciesName(item.name)} বাদ দিন`
                          )}
                          className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Planting Date *', 'রোপণের তারিখ *')}
                </label>
                <input
                  required
                  value={plantedDate}
                  onChange={(e) => setPlantedDate(e.target.value)}
                  placeholder={t('e.g. 12 Nov 2026', 'যেমন: ১২ নভে ২০২৬')}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Planting Time', 'রোপণের সময়')}
                </label>
                <input
                  value={plantedTime}
                  onChange={(e) => setPlantedTime(e.target.value)}
                  placeholder={t('e.g. 10:30 AM', 'যেমন: সকাল ১০:৩০')}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Status', 'অবস্থা')}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                >
                  <option value="completed">{statusText('completed')}</option>
                  <option value="ongoing">{statusText('ongoing')}</option>
                  <option value="planned">{statusText('planned')}</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Field Coordinator *', 'মাঠ সমন্বয়কারী *')}
                </label>
                <input
                  required
                  value={coordinator}
                  onChange={(e) => setCoordinator(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Local Partner *', 'স্থানীয় অংশীদার *')}
                </label>
                <input
                  required
                  value={localPartner}
                  onChange={(e) => setLocalPartner(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Survival Rate (%)', 'টিকে থাকার হার (%)')}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={survivalRateStr}
                  onChange={(e) => setSurvivalRateStr(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 font-num text-sm outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t(
                    'Who Was Present (Attendees)',
                    'কে কে উপস্থিত ছিলেন (উপস্থিত ব্যক্তিবর্গ)'
                  )}
                </label>
                <input
                  maxLength={400}
                  value={attendees}
                  onChange={(e) => setAttendees(e.target.value)}
                  placeholder={t(
                    'e.g. Sponsor CSR Team, UP Chairman, Coordinator & 25 Volunteers',
                    'যেমন: স্পনসর প্রতিনিধি, ইউপি চেয়ারম্যান, সমন্বয়কারী ও স্বেচ্ছাসেবকবৃন্দ'
                  )}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Project Video URL (optional)', 'প্রজেক্ট ভিডিও লিংক (ঐচ্ছিক)')}
                </label>
                <input
                  type="url"
                  maxLength={300}
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-foreground">
                {t('Field Notes / Project Overview', 'প্রজেক্ট সারসংক্ষেপ / নোটস')}
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t(
                  'Write a brief summary of this plantation project...',
                  'এই বৃক্ষরোপণ প্রজেক্ট সম্পর্কে সংক্ষেপে লিখুন...'
                )}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
            </div>

            <div
              ref={inspectionSectionRef}
              className="rounded-2xl border border-primary/35 bg-secondary/20 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-primary">
                    <ClipboardCheck className="h-4 w-4" />
                    <span>
                      {t(
                        'Tree Growth & Field Inspection Updates (Day 1, After 15 Days, After 30 Days)',
                        'গাছের গ্রোথ ও ইন্সপেকশন আপডেট (১ম দিন, ১৫ দিন পর, ৩০ দিন পর)'
                      )}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t(
                      'Update inspection date, growth condition, surviving tree count, field notes, and multiple photos for each stage.',
                      'প্রতিটি ধাপের তারিখ, গাছের অবস্থা, জীবিত গাছের সংখ্যা, টেক্সট নোট এবং একাধিক ছবি এখানে আপডেট করুন।'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addInspectionStage}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('Add Stage', 'নতুন ধাপ যোগ')}</span>
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-3.5">
                {inspections.map((stage, idx) => {
                  const stagePhotos =
                    stage.photoUrls && stage.photoUrls.length > 0
                      ? stage.photoUrls
                      : [stage.photoUrl || `preset:${idx % 6}`];
                  return (
                    <div
                      key={stage.id || idx}
                      className="rounded-xl border border-border bg-background p-3.5 shadow-soft"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-2">
                        <span className="font-num text-xs font-bold text-primary">
                          {t(`Stage ${num(idx + 1)}`, `ধাপ ${num(idx + 1)}`)} —{' '}
                          {stageText(stage.stage)}
                        </span>
                        {inspections.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeInspectionStage(idx)}
                            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{t('Remove', 'মুছুন')}</span>
                          </button>
                        )}
                      </div>

                      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-4">
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">
                            {t('Stage Name', 'ধাপের নাম')}
                          </label>
                          <input
                            value={stage.stage}
                            onChange={(e) =>
                              updateInspectionField(idx, 'stage', e.target.value)
                            }
                            placeholder="e.g. After 15 Days"
                            className="mt-0.5 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">
                            {t('Inspection Date', 'পরিদর্শনের তারিখ')}
                          </label>
                          <input
                            value={stage.date}
                            onChange={(e) =>
                              updateInspectionField(idx, 'date', e.target.value)
                            }
                            placeholder="e.g. 27 Nov 2026"
                            className="mt-0.5 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">
                            {t('Surviving Trees', 'জীবিত গাছের সংখ্যা')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={1000000}
                            value={stage.survivingTrees}
                            onChange={(e) =>
                              updateInspectionField(
                                idx,
                                'survivingTrees',
                                Math.max(0, parseInt(e.target.value, 10) || 0)
                              )
                            }
                            className="mt-0.5 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 font-num text-xs font-bold text-primary outline-none focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">
                            {t('Growth Condition', 'গাছের অবস্থা')}
                          </label>
                          <select
                            value={stage.condition}
                            onChange={(e) =>
                              updateInspectionField(
                                idx,
                                'condition',
                                e.target.value as InspectionCondition
                              )
                            }
                            className="mt-0.5 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium outline-none focus:border-primary"
                          >
                            <option value="excellent">{conditionText('excellent')}</option>
                            <option value="good">{conditionText('good')}</option>
                            <option value="fair">{conditionText('fair')}</option>
                            <option value="needs_care">{conditionText('needs_care')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="mt-2.5">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          {t('Growth & Condition Notes', 'গ্রোথ ও অবস্থার বিবরণ')}
                        </label>
                        <input
                          maxLength={350}
                          value={stage.notes}
                          onChange={(e) =>
                            updateInspectionField(idx, 'notes', e.target.value)
                          }
                          placeholder={t(
                            'Describe sapling growth, leaf condition, watering, and care...',
                            'গাছের পাতা, বৃদ্ধির অবস্থা ও পরিচর্যার বিবরণ লিখুন...'
                          )}
                          className="mt-0.5 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                        />
                      </div>

                      <div className="mt-3 rounded-lg border border-border/70 bg-secondary/15 p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                            <ImageIcon className="h-3.5 w-3.5 text-primary" />
                            <span>
                              {t(
                                'Stage Photos (Select Multiple):',
                                'এই ধাপের ছবিসমূহ (একাধিক নির্বাচন করুন):'
                              )}
                            </span>
                            <span className="font-num text-primary">
                              ({num(stagePhotos.length)} {t('selected', 'টি নির্বাচিত')})
                            </span>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {stagePhotos.map((photoRef, pIdx) => (
                            <div
                              key={`${photoRef}-${pIdx}`}
                              className="group relative h-12 w-16 overflow-hidden rounded-md border border-primary/50 bg-muted"
                            >
                              <img
                                src={resolvePhotoUrl(photoRef, pIdx)}
                                alt={`Stage ${idx + 1} photo ${pIdx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute bottom-0.5 left-0.5 rounded bg-black/65 px-1 font-num text-[9px] font-bold text-white">
                                #{num(pIdx + 1)}
                              </span>
                              {stagePhotos.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeStagePhoto(idx, photoRef)}
                                  title={t('Remove photo', 'ছবি বাদ দিন')}
                                  className="absolute top-0.5 right-0.5 rounded bg-black/70 p-0.5 text-white hover:bg-destructive cursor-pointer"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">
                              {t('Toggle Presets:', 'প্রিসেট ছবি টগল:')}
                            </span>
                            {PRESET_PHOTOS.map((imgSrc, pIdx) => {
                              const presetKey = `preset:${pIdx}`;
                              const active = stagePhotos.includes(presetKey);
                              return (
                                <button
                                  key={presetKey}
                                  type="button"
                                  onClick={() => togglePresetPhoto(idx, presetKey)}
                                  className={`relative overflow-hidden rounded border-2 transition-transform cursor-pointer ${
                                    active
                                      ? 'scale-105 border-primary ring-1 ring-primary/30'
                                      : 'border-transparent opacity-65 hover:opacity-100'
                                  }`}
                                >
                                  <img
                                    src={imgSrc}
                                    alt={`Preset ${pIdx + 1}`}
                                    className="h-7 w-10 object-cover"
                                  />
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-1.5 sm:w-64">
                            <input
                              value={photoInputUrls[idx] ?? ''}
                              onChange={(e) =>
                                setPhotoInputUrls((prev) => ({
                                  ...prev,
                                  [idx]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  addStagePhotoUrl(idx);
                                }
                              }}
                              placeholder={t(
                                'Add image URL (https://...)',
                                'ছবির URL যোগ করুন (https://...)'
                              )}
                              className="w-full rounded-lg border border-border bg-card px-2.5 py-1 text-xs outline-none focus:border-primary"
                            />
                            <button
                              type="button"
                              onClick={() => addStagePhotoUrl(idx)}
                              className="shrink-0 rounded-lg border border-border bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-secondary/80 cursor-pointer"
                            >
                              {t('Add', 'যোগ')}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setRecordOpen(false)}
                className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="submit"
                disabled={savingRecord}
                className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {savingRecord
                  ? t('Saving...', 'সংরক্ষণ হচ্ছে...')
                  : editingRecord
                  ? t('Update Record & Inspection', 'রেকর্ড ও ইন্সপেকশন আপডেট করুন')
                  : t('Save Record', 'রেকর্ড সেভ করুন')}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={companyOpen} onOpenChange={setCompanyOpen}>
        <DialogContent className="max-w-lg">
          <DialogTitle className="font-display text-xl font-bold">
            {editingCompany
              ? t('Edit Company Details', 'কোম্পানির তথ্য সম্পাদনা')
              : t('Add New Sponsor Company', 'নতুন স্পনসর কোম্পানি যোগ')}
          </DialogTitle>
          <form onSubmit={handleSaveCompany} className="mt-3 flex flex-col gap-3.5">
            {companyError && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{companyError}</span>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-foreground">
                {t('Company Name *', 'কোম্পানির নাম *')}
              </label>
              <input
                required
                value={compNameEn}
                onChange={(e) => {
                  setCompNameEn(e.target.value);
                  if (!editingCompany) setCompLocalName(e.target.value);
                }}
                placeholder={t(
                  'e.g. Walton Hi-Tech Industries',
                  'যেমন: ওয়ালটন হাই-টেক ইন্ডাস্ট্রিজ'
                )}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {t('Alternate / Local Name', 'বিকল্প / বাংলা নাম')}
                </label>
                <input
                  value={compLocalName}
                  onChange={(e) => setCompLocalName(e.target.value)}
                  placeholder={t('Optional', 'ঐচ্ছিক')}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {t('Industry Sector *', 'শিল্প খাত *')}
                </label>
                <input
                  required
                  value={compSector}
                  onChange={(e) => setCompSector(e.target.value)}
                  placeholder={t(
                    'e.g. Electronics & Technology',
                    'যেমন: ইলেকট্রনিক্স ও প্রযুক্তি'
                  )}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-foreground">
                {t('Website (optional)', 'ওয়েবসাইট (ঐচ্ছিক)')}
              </label>
              <input
                type="url"
                value={compWebsite}
                onChange={(e) => setCompWebsite(e.target.value)}
                placeholder="https://example.com"
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-foreground">
                {t('CSR Summary', 'সিএসআর সারসংক্ষেপ')}
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={compDesc}
                onChange={(e) => setCompDesc(e.target.value)}
                placeholder={t(
                  "Company's environmental sustainability focus...",
                  'কোম্পানির পরিবেশবান্ধব কার্যক্রম সম্পর্কে লিখুন...'
                )}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-foreground">
                {t('Brand Color', 'ব্র্যান্ড রঙ')}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                {COLOR_PALETTE.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setCompColor(color)}
                    className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                      compColor === color
                        ? 'scale-110 border-foreground'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setCompanyOpen(false)}
                className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="submit"
                disabled={savingCompany}
                className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {savingCompany
                  ? t('Saving...', 'সংরক্ষণ হচ্ছে...')
                  : editingCompany
                  ? t('Update Company', 'কোম্পানি আপডেট করুন')
                  : t('Add Company', 'কোম্পানি যোগ করুন')}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={treeDialogOpen} onOpenChange={setTreeDialogOpen}>
        <DialogContent className="max-h-[92dvh] max-w-xl overflow-y-auto">
          <DialogTitle className="font-display text-xl font-bold">
            {editingTree
              ? t('Update Tracked Tree Record', 'ট্র্যাক করা গাছের রেকর্ড আপডেট')
              : t('Register New Tracked Tree', 'নতুন গাছ ট্র্যাকারে নিবন্ধন')}
          </DialogTitle>
          <form onSubmit={handleSaveTree} className="mt-3 flex flex-col gap-3.5">
            {treeError && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{treeError}</span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {t('Unique Tree ID', 'অনন্য গাছের আইডি')}
                </label>
                <input
                  disabled={Boolean(editingTree)}
                  value={treeIdInput}
                  onChange={(e) => setTreeIdInput(e.target.value)}
                  placeholder={t('Auto-generated or e.g. SAF-KUR-099', 'যেমন: SAF-KUR-099')}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs outline-none focus:border-primary disabled:opacity-60"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {t('Species *', 'প্রজাতি *')}
                </label>
                <select
                  value={treeSpecies}
                  onChange={(e) => setTreeSpecies(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                >
                  {SPECIES_LIST.map((sp) => (
                    <option key={sp} value={sp}>
                      {speciesName(sp)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {t('Linked Project (optional)', 'সংশ্লিষ্ট প্রজেক্ট (ঐচ্ছিক)')}
                </label>
                <select
                  value={treeSponsorshipId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTreeSponsorshipId(id);
                    const sp = sponsorships.find((s) => s.id === id);
                    if (sp && !editingTree) {
                      setTreeDistrict(sp.districtKey);
                      setTreeUpazila(locToEn(sp.upazila));
                      setTreeUnion(locToEn(sp.unionOrWard));
                      setTreeVillage(locToEn(sp.village));
                      setTreePlantingDate(sp.plantedDate);
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                >
                  <option value="">{t('Standalone Tree', 'স্বতন্ত্র গাছ')}</option>
                  {sponsorships.map((s) => (
                    <option key={s.id} value={s.id}>
                      {loc(s.village)} ({loc(s.districtKey)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {t('District *', 'জেলা *')}
                </label>
                <select
                  value={treeDistrict}
                  onChange={(e) => setTreeDistrict(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                >
                  {SORTED_DISTRICTS.map(([key]) => (
                    <option key={key} value={key}>
                      {loc(key)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Upazila *', 'উপজেলা *')}
                </label>
                <input
                  required
                  value={treeUpazila}
                  onChange={(e) => setTreeUpazila(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Union / Ward *', 'ইউনিয়ন / ওয়ার্ড *')}
                </label>
                <input
                  required
                  value={treeUnion}
                  onChange={(e) => setTreeUnion(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Village / Area *', 'গ্রাম / এলাকা *')}
                </label>
                <input
                  required
                  value={treeVillage}
                  onChange={(e) => setTreeVillage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Planting Date *', 'রোপণের তারিখ *')}
                </label>
                <input
                  required
                  value={treePlantingDate}
                  onChange={(e) => setTreePlantingDate(e.target.value)}
                  placeholder="10 Nov 2026"
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Tree Status *', 'গাছের অবস্থা *')}
                </label>
                <select
                  value={treeStatus}
                  onChange={(e) => setTreeStatus(e.target.value as TreeTrackerStatus)}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                >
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
              <div>
                <label className="text-xs font-medium text-foreground">
                  {t('Last Checked Date', 'সর্বশেষ যাচাইয়ের তারিখ')}
                </label>
                <input
                  disabled={treeStatus === 'planted_pending'}
                  value={treeStatus === 'planted_pending' ? '' : treeCheckedDate}
                  onChange={(e) => setTreeCheckedDate(e.target.value)}
                  placeholder={
                    treeStatus === 'planted_pending'
                      ? t('Pending follow-up', 'ফলো-আপ বাকি')
                      : '10 Dec 2026'
                  }
                  className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-50"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-foreground">
                {t('Photo Reference / URL', 'ছবির রেফারেন্স / লিংক')}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                {PRESET_PHOTOS.map((src, idx) => {
                  const ref = `preset:${idx}`;
                  return (
                    <button
                      key={ref}
                      type="button"
                      onClick={() => setTreePhotoRef(ref)}
                      className={`h-10 w-14 overflow-hidden rounded border-2 cursor-pointer ${
                        treePhotoRef === ref
                          ? 'border-primary'
                          : 'border-transparent opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img src={src} alt="" className="h-full w-full object-cover" />
                    </button>
                  );
                })}
              </div>
              <input
                value={treePhotoRef}
                onChange={(e) => setTreePhotoRef(e.target.value)}
                placeholder="preset:0 or https://..."
                className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-foreground">
                {t('Field Notes', 'মাঠ পর্যায়ের নোট')}
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={treeNotes}
                onChange={(e) => setTreeNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setTreeDialogOpen(false)}
                className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
              >
                {t('Cancel', 'বাতিল')}
              </button>
              <button
                type="submit"
                disabled={savingTree}
                className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {savingTree
                  ? t('Saving...', 'সংরক্ষণ হচ্ছে...')
                  : editingTree
                  ? t('Update Tree', 'গাছ আপডেট করুন')
                  : t('Save Tree', 'গাছ সেভ করুন')}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
