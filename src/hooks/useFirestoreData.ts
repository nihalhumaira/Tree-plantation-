import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocsFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_COMPANIES, DEFAULT_SPONSORSHIPS } from '../data/seedData';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { buildDefaultInspections, buildSpeciesBreakdown } from '../lib/geo';
import { buildStarterTrackedTrees } from '../lib/treeTracker';
import type {
  AdminUser,
  Company,
  InspectionCondition,
  InspectionStage,
  ProjectStatus,
  Sponsorship,
  TrackedTree,
  TreeTrackerStatus,
} from '../types';

export const PRIMARY_ADMIN_EMAIL = 'MILE483743@gmail.com';

const VALID_TREE_STATUSES: TreeTrackerStatus[] = [
  'alive_verified',
  'planted_pending',
  'need_care',
];

const VALID_CONDITIONS: InspectionCondition[] = [
  'excellent',
  'good',
  'fair',
  'needs_care',
];

function makeDocId(prefix: string): string {
  const slug = prefix
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const rand = Math.random().toString(36).slice(2, 7);
  return slug ? `${slug}-${rand}` : `rec-${Date.now().toString(36)}-${rand}`;
}

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function sanitizeHttpUrl(val: string, maxLen = 200): string {
  const clean = clampStr(val, maxLen);
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return clean;
  } catch {
    return '';
  }
  return '';
}

function sanitizePhotoRef(val: string): string {
  const clean = clampStr(val, 300);
  if (!clean) return 'preset:0';
  if (/^preset:[0-5]$/.test(clean)) return clean;
  return sanitizeHttpUrl(clean, 300) || 'preset:0';
}

function sanitizeColor(val: string): string {
  const clean = clampStr(val, 20);
  return /^#[0-9a-fA-F]{3,8}$/.test(clean) ? clean : '#0F766E';
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function sanitizeInspections(
  inspections: InspectionStage[] | undefined,
  treeCount: number,
  plantedDate: string,
  survivalRate: number
): InspectionStage[] {
  return buildDefaultInspections(
    treeCount,
    plantedDate,
    survivalRate,
    Array.isArray(inspections) ? inspections : undefined
  )
    .slice(0, 12)
    .map((stage, idx) => {
      const cond = VALID_CONDITIONS.includes(stage.condition) ? stage.condition : 'good';
      const photos = (
        Array.isArray(stage.photoUrls) && stage.photoUrls.length > 0
          ? stage.photoUrls
          : [stage.photoUrl || `preset:${idx % 6}`]
      )
        .slice(0, 8)
        .map((p) => sanitizePhotoRef(String(p ?? '')));
      const firstPhoto = photos[0] || sanitizePhotoRef(stage.photoUrl || `preset:${idx % 6}`);
      return {
        id: clampStr(stage.id || `stage-${idx + 1}`, 40) || `stage-${idx + 1}`,
        stage: clampStr(stage.stage || `Stage ${idx + 1}`, 60) || `Stage ${idx + 1}`,
        date: clampStr(stage.date || plantedDate || '—', 40) || '—',
        survivingTrees: Math.round(
          clampNum(stage.survivingTrees, treeCount, 0, Math.max(treeCount, 1000000))
        ),
        condition: cond,
        notes: clampStr(stage.notes || '', 350),
        photoUrl: firstPhoto,
        photoUrls: photos.length > 0 ? photos : [firstPhoto],
      };
    });
}

export interface CompanyInput {
  name: string;
  nameEn: string;
  sector: string;
  description: string;
  website: string;
  brandColor: string;
}

export interface SponsorshipInput {
  companyId: string;
  companyName: string;
  companyNameEn: string;
  districtKey: string;
  districtBn: string;
  upazila: string;
  unionOrWard: string;
  village: string;
  treeCount: number;
  species: string[];
  speciesBreakdown?: { name: string; count: number }[];
  plantedDate: string;
  plantedTime?: string;
  coordinator: string;
  localPartner: string;
  attendees?: string;
  survivalRate: number;
  status: ProjectStatus;
  notes: string;
  videoUrl?: string;
  photoUrls?: string[];
  inspections?: InspectionStage[];
}

export interface TrackedTreeInput {
  id?: string;
  sponsorshipId?: string;
  companyId?: string;
  companyName?: string;
  companyNameEn?: string;
  species: string;
  plantingDate: string;
  districtKey: string;
  districtBn: string;
  upazila: string;
  unionOrWard: string;
  village: string;
  status: TreeTrackerStatus;
  lastCheckedDate?: string;
  notes?: string;
  photoUrls?: string[];
  updatedAtMs?: number;
}

function mapTreeDoc(id: string, data: Record<string, unknown>): TrackedTree {
  const rawStatus = String(data.status ?? 'planted_pending');
  const status: TreeTrackerStatus = VALID_TREE_STATUSES.includes(
    rawStatus as TreeTrackerStatus
  )
    ? (rawStatus as TreeTrackerStatus)
    : 'planted_pending';
  const photoUrls = Array.isArray(data.photoUrls)
    ? data.photoUrls.map((p) => String(p ?? '').trim()).filter(Boolean)
    : ['preset:0'];
  return {
    id,
    sponsorshipId: String(data.sponsorshipId ?? ''),
    companyId: String(data.companyId ?? ''),
    companyName: String(data.companyName ?? ''),
    companyNameEn: String(data.companyNameEn ?? ''),
    species: String(data.species ?? ''),
    plantingDate: String(data.plantingDate ?? ''),
    districtKey: String(data.districtKey ?? ''),
    districtBn: String(data.districtBn ?? ''),
    upazila: String(data.upazila ?? ''),
    unionOrWard: String(data.unionOrWard ?? ''),
    village: String(data.village ?? ''),
    status,
    lastCheckedDate: status === 'planted_pending' ? '' : String(data.lastCheckedDate ?? ''),
    notes: String(data.notes ?? ''),
    photoUrls: photoUrls.length > 0 ? photoUrls : ['preset:0'],
    updatedAtMs: Number(data.updatedAtMs ?? 0) || 0,
    createdBy: String(data.createdBy ?? ''),
  };
}

export function useFirestoreData() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [companiesDocs, setCompaniesDocs] = useState<Company[]>([]);
  const [sponsorshipsDocs, setSponsorshipsDocs] = useState<Sponsorship[]>([]);
  const [treesDocs, setTreesDocs] = useState<TrackedTree[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [isSeeded, setIsSeeded] = useState<boolean | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [treesLoading, setTreesLoading] = useState(true);
  const [treesRefreshing, setTreesRefreshing] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [treesError, setTreesError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser || !currentUser.emailVerified) {
        setIsAdmin(false);
        setAuthLoading(false);
        return;
      }
      if (currentUser.email === PRIMARY_ADMIN_EMAIL) {
        setIsAdmin(true);
        setAuthLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'admins', currentUser.uid));
        setIsAdmin(snap.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let gotCompanies = false;
    let gotSponsorships = false;
    let gotSeed = false;

    const markLoaded = () => {
      if (gotCompanies && gotSponsorships && gotSeed) {
        setDataLoading(false);
      }
    };

    const unsubSeed = onSnapshot(
      doc(db, 'meta', 'seed'),
      (snap) => {
        setIsSeeded(snap.exists() && Boolean(snap.data()?.seeded));
        gotSeed = true;
        markLoaded();
      },
      (err) => {
        gotSeed = true;
        markLoaded();
        try {
          handleFirestoreError(err, OperationType.GET, 'meta/seed');
        } catch (e) {
          setDataError(e instanceof Error ? e.message : String(e));
        }
      }
    );

    const unsubCompanies = onSnapshot(
      collection(db, 'companies'),
      (snap) => {
        const list: Company[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            nameEn: String(data.nameEn ?? ''),
            sector: String(data.sector ?? ''),
            description: String(data.description ?? ''),
            website: String(data.website ?? ''),
            brandColor: String(data.brandColor ?? '#0F766E'),
            createdBy: String(data.createdBy ?? ''),
          };
        });
        setCompaniesDocs(list);
        gotCompanies = true;
        markLoaded();
      },
      (err) => {
        gotCompanies = true;
        markLoaded();
        try {
          handleFirestoreError(err, OperationType.LIST, 'companies');
        } catch (e) {
          setDataError(e instanceof Error ? e.message : String(e));
        }
      }
    );

    const unsubSponsorships = onSnapshot(
      collection(db, 'sponsorships'),
      (snap) => {
        const list: Sponsorship[] = snap.docs.map((d) => {
          const data = d.data();
          const treeCount = Number(data.treeCount ?? 0);
          const plantedDate = String(data.plantedDate ?? '');
          const survivalRate = Number(data.survivalRate ?? 90);
          const species = Array.isArray(data.species) ? data.species.map(String) : [];
          const rawBreakdown = Array.isArray(data.speciesBreakdown)
            ? data.speciesBreakdown
                .map((item: { name?: unknown; count?: unknown }) => ({
                  name: String(item?.name ?? '').trim(),
                  count: Math.round(Number(item?.count ?? 0)),
                }))
                .filter((item) => item.name.length > 0 && item.count > 0)
            : undefined;
          const photoUrls = Array.isArray(data.photoUrls)
            ? data.photoUrls.map((p: unknown) => String(p ?? '').trim()).filter(Boolean)
            : undefined;

          return {
            id: d.id,
            companyId: String(data.companyId ?? ''),
            companyName: String(data.companyName ?? ''),
            companyNameEn: String(data.companyNameEn ?? ''),
            districtKey: String(data.districtKey ?? ''),
            districtBn: String(data.districtBn ?? ''),
            upazila: String(data.upazila ?? ''),
            unionOrWard: String(data.unionOrWard ?? ''),
            village: String(data.village ?? ''),
            treeCount,
            species,
            speciesBreakdown: buildSpeciesBreakdown(treeCount, species, rawBreakdown),
            plantedDate,
            plantedTime: String(data.plantedTime ?? '10:30 AM'),
            coordinator: String(data.coordinator ?? ''),
            localPartner: String(data.localPartner ?? ''),
            attendees: String(
              data.attendees ??
                `${String(data.coordinator ?? 'Field Coordinator')}, ${String(data.localPartner ?? 'Local Partner')}, & Community Volunteers`
            ),
            survivalRate,
            status: (data.status as ProjectStatus) ?? 'completed',
            notes: String(data.notes ?? ''),
            videoUrl: String(data.videoUrl ?? ''),
            photoUrls,
            inspections: sanitizeInspections(
              data.inspections as InspectionStage[] | undefined,
              treeCount,
              plantedDate,
              survivalRate
            ),
            createdBy: String(data.createdBy ?? ''),
          };
        });
        setSponsorshipsDocs(list);
        gotSponsorships = true;
        markLoaded();
      },
      (err) => {
        gotSponsorships = true;
        markLoaded();
        try {
          handleFirestoreError(err, OperationType.LIST, 'sponsorships');
        } catch (e) {
          setDataError(e instanceof Error ? e.message : String(e));
        }
      }
    );

    const unsubTrees = onSnapshot(
      collection(db, 'trees'),
      (snap) => {
        const list = snap.docs.map((d) => mapTreeDoc(d.id, d.data()));
        setTreesDocs(list);
        setTreesError(null);
        setTreesLoading(false);
      },
      (err) => {
        setTreesLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'trees');
        } catch (e) {
          setTreesError(e instanceof Error ? e.message : String(e));
        }
      }
    );

    return () => {
      unsubSeed();
      unsubCompanies();
      unsubSponsorships();
      unsubTrees();
    };
  }, []);

  useEffect(() => {
    if (!isAdmin || !user) {
      setAdminUsers([]);
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        setAdminUsers(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              uid: d.id,
              email: String(data.email ?? ''),
              name: String(data.name ?? ''),
              role: 'admin',
              addedBy: String(data.addedBy ?? ''),
            };
          })
        );
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'admins');
        } catch (e) {
          setDataError(e instanceof Error ? e.message : String(e));
        }
      }
    );
    return () => unsub();
  }, [isAdmin, user]);

  const seedInitialData = async () => {
    if (!user || !isAdmin || seeding) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      for (const comp of DEFAULT_COMPANIES) {
        batch.set(doc(db, 'companies', comp.id), {
          name: clampStr(comp.name, 120),
          nameEn: clampStr(comp.nameEn, 120),
          sector: clampStr(comp.sector, 80),
          description: clampStr(comp.description, 500),
          website: clampStr(comp.website, 200),
          brandColor: clampStr(comp.brandColor, 20),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const sp of DEFAULT_SPONSORSHIPS) {
        const treeCount = Math.max(1, Math.min(1000000, Math.round(sp.treeCount)));
        const breakdown = buildSpeciesBreakdown(treeCount, sp.species, sp.speciesBreakdown);
        const survivalRate = Math.max(0, Math.min(100, Number(sp.survivalRate)));
        const inspections = sanitizeInspections(
          sp.inspections,
          treeCount,
          sp.plantedDate,
          survivalRate
        );
        batch.set(doc(db, 'sponsorships', sp.id), {
          companyId: sp.companyId,
          companyName: clampStr(sp.companyName, 120),
          companyNameEn: clampStr(sp.companyNameEn, 120),
          districtKey: clampStr(sp.districtKey, 60),
          districtBn: clampStr(sp.districtBn, 60),
          upazila: clampStr(sp.upazila, 80),
          unionOrWard: clampStr(sp.unionOrWard, 80),
          village: clampStr(sp.village, 100),
          treeCount,
          species: breakdown.map((b) => clampStr(b.name, 60)),
          speciesBreakdown: breakdown.map((b) => ({
            name: clampStr(b.name, 60),
            count: Math.max(1, Math.min(1000000, Math.round(b.count))),
          })),
          plantedDate: clampStr(sp.plantedDate, 40),
          plantedTime: clampStr(sp.plantedTime || '10:30 AM', 40),
          coordinator: clampStr(sp.coordinator, 80),
          localPartner: clampStr(sp.localPartner, 100),
          attendees: clampStr(sp.attendees || '', 400),
          survivalRate,
          status: sp.status,
          notes: clampStr(sp.notes, 500),
          videoUrl: sanitizeHttpUrl(sp.videoUrl || '', 300),
          photoUrls: (sp.photoUrls ?? []).slice(0, 12).map((p) => sanitizePhotoRef(p)),
          inspections,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'meta', 'seed'), {
        seeded: true,
        seededBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      const starterTrees = buildStarterTrackedTrees(DEFAULT_SPONSORSHIPS);
      for (let i = 0; i < starterTrees.length; i += 400) {
        const treeBatch = writeBatch(db);
        for (const tr of starterTrees.slice(i, i + 400)) {
          treeBatch.set(doc(db, 'trees', tr.id), {
            sponsorshipId: clampStr(tr.sponsorshipId, 128),
            companyId: clampStr(tr.companyId, 128),
            companyName: clampStr(tr.companyName, 120),
            companyNameEn: clampStr(tr.companyNameEn, 120),
            species: clampStr(tr.species, 60),
            plantingDate: clampStr(tr.plantingDate, 40),
            districtKey: clampStr(tr.districtKey, 60),
            districtBn: clampStr(tr.districtBn, 60),
            upazila: clampStr(tr.upazila, 80),
            unionOrWard: clampStr(tr.unionOrWard, 80),
            village: clampStr(tr.village, 100),
            status: tr.status,
            lastCheckedDate: clampStr(tr.lastCheckedDate, 40),
            notes: clampStr(tr.notes, 500),
            photoUrls: tr.photoUrls.slice(0, 8).map((p) => sanitizePhotoRef(p)),
            updatedAtMs: Math.max(0, Math.round(tr.updatedAtMs)),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await treeBatch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'meta/seed');
    } finally {
      setSeeding(false);
    }
  };

  const seedStarterTreesOnly = async () => {
    if (!user || !isAdmin || seeding) return;
    setSeeding(true);
    try {
      const sourceSponsorships =
        sponsorshipsDocs.length > 0 ? sponsorshipsDocs : DEFAULT_SPONSORSHIPS;
      const starterTrees = buildStarterTrackedTrees(sourceSponsorships);
      for (let i = 0; i < starterTrees.length; i += 400) {
        const treeBatch = writeBatch(db);
        for (const tr of starterTrees.slice(i, i + 400)) {
          treeBatch.set(doc(db, 'trees', tr.id), {
            sponsorshipId: clampStr(tr.sponsorshipId, 128),
            companyId: clampStr(tr.companyId, 128),
            companyName: clampStr(tr.companyName, 120),
            companyNameEn: clampStr(tr.companyNameEn, 120),
            species: clampStr(tr.species, 60),
            plantingDate: clampStr(tr.plantingDate, 40),
            districtKey: clampStr(tr.districtKey, 60),
            districtBn: clampStr(tr.districtBn, 60),
            upazila: clampStr(tr.upazila, 80),
            unionOrWard: clampStr(tr.unionOrWard, 80),
            village: clampStr(tr.village, 100),
            status: tr.status,
            lastCheckedDate: clampStr(tr.lastCheckedDate, 40),
            notes: clampStr(tr.notes, 500),
            photoUrls: tr.photoUrls.slice(0, 8).map((p) => sanitizePhotoRef(p)),
            updatedAtMs: Math.max(0, Math.round(tr.updatedAtMs)),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await treeBatch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'trees');
    } finally {
      setSeeding(false);
    }
  };

  useEffect(() => {
    if (isAdmin && user && isSeeded === false && !seeding) {
      seedInitialData().catch((err) => {
        setDataError(err instanceof Error ? err.message : String(err));
      });
    } else if (
      isAdmin &&
      user &&
      isSeeded === true &&
      !treesLoading &&
      treesDocs.length === 0 &&
      !seeding
    ) {
      seedStarterTreesOnly().catch((err) => {
        setTreesError(err instanceof Error ? err.message : String(err));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, user, isSeeded, treesLoading, treesDocs.length]);

  const companies = useMemo(
    () => (isSeeded === false && companiesDocs.length === 0 ? DEFAULT_COMPANIES : companiesDocs),
    [isSeeded, companiesDocs]
  );

  const sponsorships = useMemo(
    () =>
      isSeeded === false && sponsorshipsDocs.length === 0
        ? DEFAULT_SPONSORSHIPS
        : sponsorshipsDocs,
    [isSeeded, sponsorshipsDocs]
  );

  const trees = useMemo(() => {
    const base =
      treesDocs.length > 0 ? treesDocs : buildStarterTrackedTrees(sponsorships);
    return [...base].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [treesDocs, sponsorships]);

  const refreshTrees = async () => {
    setTreesRefreshing(true);
    setTreesError(null);
    try {
      const snap = await getDocsFromServer(collection(db, 'trees'));
      const list = snap.docs.map((d) => mapTreeDoc(d.id, d.data()));
      setTreesDocs(list);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to refresh tree records.';
      setTreesError(msg);
      throw err;
    } finally {
      setTreesRefreshing(false);
    }
  };

  return {
    user,
    authLoading,
    isAdmin,
    companies,
    sponsorships,
    trees,
    hasFirestoreTrees: treesDocs.length > 0,
    adminUsers,
    isSeeded,
    dataLoading,
    treesLoading,
    treesRefreshing,
    dataError,
    treesError,
    seeding,
    refreshTrees,
    loginWithGoogle: async () => {
      await signInWithPopup(auth, googleProvider);
    },
    logout: async () => {
      await signOut(auth);
    },
    seedInitialData,
    addCompany: async (input: CompanyInput) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      const name = clampStr(input.name, 120);
      if (!name) throw new Error('Please enter the company name.');
      const website = sanitizeHttpUrl(input.website);
      if (input.website.trim() && !website) {
        throw new Error('Please enter a valid website URL (starting with https://).');
      }
      const id = makeDocId(input.nameEn || input.name);
      const payload = {
        name,
        nameEn: clampStr(input.nameEn || name, 120),
        sector: clampStr(input.sector || 'Corporate Sponsor', 80),
        description: clampStr(input.description, 500),
        website,
        brandColor: sanitizeColor(input.brandColor || '#0F766E'),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'companies', id), payload);
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `companies/${id}`);
      }
    },
    updateCompany: async (id: string, input: Partial<CompanyInput>) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (input.name !== undefined) patch.name = clampStr(input.name, 120);
      if (input.nameEn !== undefined) patch.nameEn = clampStr(input.nameEn, 120);
      if (input.sector !== undefined) patch.sector = clampStr(input.sector, 80);
      if (input.description !== undefined) patch.description = clampStr(input.description, 500);
      if (input.website !== undefined) {
        const website = sanitizeHttpUrl(input.website);
        if (input.website.trim() && !website) {
          throw new Error('Please enter a valid website URL (starting with https://).');
        }
        patch.website = website;
      }
      if (input.brandColor !== undefined) patch.brandColor = sanitizeColor(input.brandColor);

      try {
        const linked =
          input.name !== undefined || input.nameEn !== undefined
            ? sponsorshipsDocs.filter((s) => s.companyId === id)
            : [];
        const batch = writeBatch(db);
        batch.update(doc(db, 'companies', id), patch);
        for (const item of linked.slice(0, 450)) {
          batch.update(doc(db, 'sponsorships', item.id), {
            companyName:
              input.name === undefined ? item.companyName : clampStr(input.name, 120),
            companyNameEn:
              input.nameEn === undefined ? item.companyNameEn : clampStr(input.nameEn, 120),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        for (let i = 450; i < linked.length; i += 450) {
          const nextBatch = writeBatch(db);
          for (const item of linked.slice(i, i + 450)) {
            nextBatch.update(doc(db, 'sponsorships', item.id), {
              companyName:
                input.name === undefined ? item.companyName : clampStr(input.name, 120),
              companyNameEn:
                input.nameEn === undefined ? item.companyNameEn : clampStr(input.nameEn, 120),
              updatedAt: serverTimestamp(),
            });
          }
          await nextBatch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `companies/${id}`);
      }
    },
    deleteCompany: async (id: string) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      if (sponsorshipsDocs.some((s) => s.companyId === id)) {
        throw new Error(
          'This company has linked plantation records. Delete or reassign those records first.'
        );
      }
      try {
        await deleteDoc(doc(db, 'companies', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `companies/${id}`);
      }
    },
    addSponsorship: async (input: SponsorshipInput) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      const id = makeDocId(`${input.companyNameEn}-${input.districtKey}`);
      const cleanSpecies = input.species.map((s) => clampStr(s, 60)).filter(Boolean).slice(0, 20);
      const breakdown = buildSpeciesBreakdown(
        Math.round(clampNum(input.treeCount, 1, 1, 1000000)),
        cleanSpecies,
        input.speciesBreakdown
      ).map((item) => ({
        name: clampStr(item.name, 60),
        count: Math.round(clampNum(item.count, 1, 1, 1000000)),
      }));
      const total = Math.min(
        1000000,
        Math.max(
          1,
          breakdown.reduce((sum, b) => sum + b.count, 0)
        )
      );
      const plantedDate = clampStr(input.plantedDate, 40);
      const survivalRate = clampNum(input.survivalRate, 90, 0, 100);
      const inspections = sanitizeInspections(
        input.inspections,
        total,
        plantedDate,
        survivalRate
      );
      const payload = {
        companyId: input.companyId,
        companyName: clampStr(input.companyName, 120),
        companyNameEn: clampStr(input.companyNameEn, 120),
        districtKey: clampStr(input.districtKey, 60),
        districtBn: clampStr(input.districtBn, 60),
        upazila: clampStr(input.upazila, 80),
        unionOrWard: clampStr(input.unionOrWard, 80),
        village: clampStr(input.village, 100),
        treeCount: total,
        species: breakdown.map((b) => b.name),
        speciesBreakdown: breakdown,
        plantedDate,
        plantedTime: clampStr(input.plantedTime || '10:30 AM', 40),
        coordinator: clampStr(input.coordinator, 80),
        localPartner: clampStr(input.localPartner, 100),
        attendees: clampStr(input.attendees || '', 400),
        survivalRate,
        status: input.status,
        notes: clampStr(input.notes, 500),
        videoUrl: sanitizeHttpUrl(input.videoUrl || '', 300),
        photoUrls: (input.photoUrls ?? []).slice(0, 12).map((p) => sanitizePhotoRef(p)),
        inspections,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'sponsorships', id), payload);
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `sponsorships/${id}`);
      }
    },
    updateSponsorship: async (id: string, input: SponsorshipInput) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      const cleanSpecies = input.species.map((s) => clampStr(s, 60)).filter(Boolean).slice(0, 20);
      const breakdown = buildSpeciesBreakdown(
        Math.round(clampNum(input.treeCount, 1, 1, 1000000)),
        cleanSpecies,
        input.speciesBreakdown
      ).map((item) => ({
        name: clampStr(item.name, 60),
        count: Math.round(clampNum(item.count, 1, 1, 1000000)),
      }));
      const total = Math.min(
        1000000,
        Math.max(
          1,
          breakdown.reduce((sum, b) => sum + b.count, 0)
        )
      );
      const plantedDate = clampStr(input.plantedDate, 40);
      const survivalRate = clampNum(input.survivalRate, 90, 0, 100);
      const inspections = sanitizeInspections(
        input.inspections,
        total,
        plantedDate,
        survivalRate
      );
      const payload = {
        companyId: input.companyId,
        companyName: clampStr(input.companyName, 120),
        companyNameEn: clampStr(input.companyNameEn, 120),
        districtKey: clampStr(input.districtKey, 60),
        districtBn: clampStr(input.districtBn, 60),
        upazila: clampStr(input.upazila, 80),
        unionOrWard: clampStr(input.unionOrWard, 80),
        village: clampStr(input.village, 100),
        treeCount: total,
        species: breakdown.map((b) => b.name),
        speciesBreakdown: breakdown,
        plantedDate,
        plantedTime: clampStr(input.plantedTime || '10:30 AM', 40),
        coordinator: clampStr(input.coordinator, 80),
        localPartner: clampStr(input.localPartner, 100),
        attendees: clampStr(input.attendees || '', 400),
        survivalRate,
        status: input.status,
        notes: clampStr(input.notes, 500),
        videoUrl: sanitizeHttpUrl(input.videoUrl || '', 300),
        photoUrls: (input.photoUrls ?? []).slice(0, 12).map((p) => sanitizePhotoRef(p)),
        inspections,
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'sponsorships', id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sponsorships/${id}`);
      }
    },
    deleteSponsorship: async (id: string) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      try {
        await deleteDoc(doc(db, 'sponsorships', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `sponsorships/${id}`);
      }
    },
    addTrackedTree: async (input: TrackedTreeInput) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      const rawId = (input.id ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '-');
      const id =
        rawId && /^[a-zA-Z0-9_-]{1,128}$/.test(rawId)
          ? rawId
          : makeDocId(`SAF-${input.districtKey.slice(0, 3).toUpperCase()}`);
      if (trees.some((t) => t.id === id)) {
        throw new Error(`Tree ID "${id}" already exists. Please use a unique Tree ID.`);
      }
      const species = clampStr(input.species, 60);
      if (!species) throw new Error('Please specify the tree species.');
      const status: TreeTrackerStatus = VALID_TREE_STATUSES.includes(input.status)
        ? input.status
        : 'planted_pending';
      const photos = (input.photoUrls ?? ['preset:0'])
        .slice(0, 8)
        .map((p) => sanitizePhotoRef(p));
      const payload = {
        sponsorshipId: clampStr(input.sponsorshipId || '', 128),
        companyId: clampStr(input.companyId || '', 128),
        companyName: clampStr(input.companyName || '', 120),
        companyNameEn: clampStr(input.companyNameEn || '', 120),
        species,
        plantingDate: clampStr(input.plantingDate, 40) || '10 Nov 2026',
        districtKey: clampStr(input.districtKey, 60),
        districtBn: clampStr(input.districtBn, 60),
        upazila: clampStr(input.upazila, 80),
        unionOrWard: clampStr(input.unionOrWard, 80),
        village: clampStr(input.village, 100),
        status,
        lastCheckedDate:
          status === 'planted_pending'
            ? ''
            : clampStr(input.lastCheckedDate || '', 40),
        notes: clampStr(input.notes || '', 500),
        photoUrls: photos.length > 0 ? photos : ['preset:0'],
        updatedAtMs: Math.max(0, Math.round(input.updatedAtMs ?? Date.now())),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'trees', id), payload);
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `trees/${id}`);
      }
    },
    updateTrackedTree: async (id: string, input: TrackedTreeInput) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      const species = clampStr(input.species, 60);
      if (!species) throw new Error('Please specify the tree species.');
      const status: TreeTrackerStatus = VALID_TREE_STATUSES.includes(input.status)
        ? input.status
        : 'planted_pending';
      const photos = (input.photoUrls ?? ['preset:0'])
        .slice(0, 8)
        .map((p) => sanitizePhotoRef(p));
      const payload = {
        sponsorshipId: clampStr(input.sponsorshipId || '', 128),
        companyId: clampStr(input.companyId || '', 128),
        companyName: clampStr(input.companyName || '', 120),
        companyNameEn: clampStr(input.companyNameEn || '', 120),
        species,
        plantingDate: clampStr(input.plantingDate, 40),
        districtKey: clampStr(input.districtKey, 60),
        districtBn: clampStr(input.districtBn, 60),
        upazila: clampStr(input.upazila, 80),
        unionOrWard: clampStr(input.unionOrWard, 80),
        village: clampStr(input.village, 100),
        status,
        lastCheckedDate:
          status === 'planted_pending'
            ? ''
            : clampStr(input.lastCheckedDate || '', 40),
        notes: clampStr(input.notes || '', 500),
        photoUrls: photos.length > 0 ? photos : ['preset:0'],
        updatedAtMs: Math.max(0, Math.round(input.updatedAtMs ?? Date.now())),
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'trees', id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `trees/${id}`);
      }
    },
    deleteTrackedTree: async (id: string) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      try {
        await deleteDoc(doc(db, 'trees', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `trees/${id}`);
      }
    },
    seedStarterTreesOnly,
    addAdminUser: async (uid: string, email: string, name: string) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      const cleanUid = uid.trim();
      const cleanEmail = clampStr(email, 150);
      const cleanName = clampStr(name, 100);
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
        throw new Error('Please enter a valid Firebase UID.');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Please enter a valid Google email address.');
      }
      if (!cleanName) throw new Error('Please enter the admin name.');
      try {
        await setDoc(doc(db, 'admins', cleanUid), {
          email: cleanEmail,
          name: cleanName,
          role: 'admin',
          addedBy: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `admins/${cleanUid}`);
      }
    },
    removeAdminUser: async (uid: string) => {
      if (!user || !isAdmin) throw new Error('Please sign in with an authorized admin account.');
      if (uid === user.uid) throw new Error('You cannot remove your own admin access.');
      try {
        await deleteDoc(doc(db, 'admins', uid));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `admins/${uid}`);
      }
    },
  };
}
