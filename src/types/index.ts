export type Language = 'en' | 'bn';

export type PageId = 'map' | 'sponsors' | 'messages' | 'tracker' | 'admin';

export type InspectionCondition = 'excellent' | 'good' | 'fair' | 'needs_care';

export type ProjectStatus = 'completed' | 'ongoing' | 'planned';

export type TreeTrackerStatus = 'alive_verified' | 'planted_pending' | 'need_care';

export interface TrackedTree {
  id: string;
  sponsorshipId: string;
  companyId: string;
  companyName: string;
  companyNameEn: string;
  species: string;
  plantingDate: string;
  districtKey: string;
  districtBn: string;
  upazila: string;
  unionOrWard: string;
  village: string;
  status: TreeTrackerStatus;
  lastCheckedDate: string;
  notes: string;
  photoUrls: string[];
  updatedAtMs: number;
  createdBy?: string;
}

export interface SpeciesCount {
  name: string;
  count: number;
}

export interface InspectionStage {
  id: string;
  stage: string;
  date: string;
  survivingTrees: number;
  condition: InspectionCondition;
  notes: string;
  photoUrl: string;
  photoUrls?: string[];
}

export interface Company {
  id: string;
  name: string;
  nameEn: string;
  sector: string;
  description: string;
  website: string;
  brandColor: string;
  createdBy?: string;
}

export interface Sponsorship {
  id: string;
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
  speciesBreakdown: SpeciesCount[];
  plantedDate: string;
  plantedTime: string;
  coordinator: string;
  localPartner: string;
  attendees: string;
  survivalRate: number;
  status: ProjectStatus;
  notes: string;
  videoUrl?: string;
  photoUrls?: string[];
  inspections: InspectionStage[];
  createdBy?: string;
}

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  role: 'admin';
  addedBy?: string;
}

export interface DistrictOutline {
  name: string;
  d: string;
  cx: number;
  cy: number;
}

export interface UpazilaArea {
  name: string;
  d: string;
  cx: number;
  cy: number;
  trees: number;
  city?: boolean;
}

export interface DistrictData {
  w: number;
  h: number;
  upazilas: UpazilaArea[];
}

export interface GeoUnit {
  name: string;
  kind: 'union' | 'gram' | 'ward';
  trees: number;
  date: string;
  time: string;
  x: number;
  y: number;
}

export interface ProjectDetailData {
  id: string;
  companyId?: string;
  companyName: string;
  companyNameEn?: string;
  brandColor: string;
  sector: string;
  website: string;
  districtKey: string;
  districtBn: string;
  upazila: string;
  unionOrWard: string;
  village: string;
  treeCount: number;
  species: string[];
  speciesBreakdown: SpeciesCount[];
  plantedDate: string;
  plantedTime: string;
  coordinator: string;
  localPartner: string;
  attendees: string;
  survivalRate: number;
  status: ProjectStatus;
  notes: string;
  videoUrl?: string;
  photoUrls?: string[];
  inspections: InspectionStage[];
}

export interface Crumb {
  label: string;
  onClick?: () => void;
}

export interface LeadershipMessage {
  name: string;
  nameBn: string;
  role: string;
  roleBn: string;
  initials: string;
  message: string;
  messageBn: string;
  plans: string[];
  plansBn: string[];
}

export interface TrackerFilterState {
  searchQuery: string;
  dateInput: string;
  appliedDate: string;
  statusFilter: 'all' | TreeTrackerStatus;
  showAllMatches: boolean;
}

export type SponsorSortOrder = 'trees-desc' | 'trees-asc' | 'name-asc' | 'date-desc';

export interface SponsorFilterState {
  companySearch: string;
  companyDateFilter: string;
  companySort: SponsorSortOrder;
  projectSearch: string;
  projectDateFilter: string;
  projectSort: SponsorSortOrder;
}

export interface MapSearchMatchArea {
  districtKey: string;
  upazila: UpazilaArea;
  trees: number;
  matchedDates: string[];
  matchedSponsorships: Sponsorship[];
  matchedUnits: GeoUnit[];
}

export interface MapSearchResult {
  districtFilter: string;
  upazilaFilter: string;
  dateIso: string;
  districtTrees: Map<string, number>;
  areas: MapSearchMatchArea[];
  totalTrees: number;
}

