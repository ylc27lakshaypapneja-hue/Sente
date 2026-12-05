export type AtsType = "ashby" | "greenhouse" | "lever" | "praxy";
export type FundingStage = "Seed" | "Series A" | "Series B" | "Series C+";
export type WorkMode = "Remote" | "Hybrid" | "Onsite";
export type RoleFunction =
  | "Sales & GTM"
  | "Product & Design"
  | "Growth & Marketing"
  | "Ops & Chief of Staff"
  | "Partnerships & CS"
  | "Finance, Legal & People";

export type ExperienceLevel = "intern" | "new-grad" | "entry" | "mid" | "senior";

export type PitchTemplateId =
  | "operator"
  | "student"
  | "new-grad"
  | "opt-h1b"
  | "teardown";

export interface StartupProfile {
  slug: string;
  name: string;
  domain: string;
  atsType: AtsType;
  atsSlug: string;
  stage: FundingStage;
  sector: string;
  fundingAmount: string;
  fundingDate: string;
  leadInvestors: string;
  fundingSummary: string;
  hq: string;
  h1bVerified: boolean;
  h1bApprovalsRecent: number;
  founderName: string;
  founderRole: string;
}

export interface DecisionMaker {
  targetRole: string;
  nameHint?: string;
  linkedinSearchUrl: string;
  emailPattern: string;
  outreachAngle: string;
}

export interface EnrichedContact {
  id: string;
  name: string;
  title: string;
  linkedinUrl?: string;
  email?: string;
  phone?: string;
  city?: string;
  organization?: string;
}

export interface JobOpportunity {
  id: string;
  title: string;
  department: string;
  roleFunction: RoleFunction;
  salaryRange?: string;
  experienceYears?: string;
  location: string;
  workMode: WorkMode;
  applyUrl: string;
  sourceName: string;
  sourceBoardUrl: string;
  postedAt: string;
  hoursAgo: number;
  isFresh24h: boolean;
  startup: StartupProfile;
  decisionMaker: DecisionMaker;
  experienceLevel?: ExperienceLevel;
  isInternship?: boolean;
  isNewGrad?: boolean;
  isEntryLevel?: boolean;
  minExperienceYears?: number;
  maxExperienceYears?: number;
  requiresUsCitizenship?: boolean;
  optFriendly?: boolean;
}

export interface AlertWatcher {
  id: string;
  email: string;
  channel: "email" | "slack" | "whatsapp";
  webhookOrHandle?: string;
  stages: FundingStage[];
  sectors: string[];
  workModes: WorkMode[];
  roleKeywords: string;
  h1bOnly: boolean;
  cadenceMinutes: number;
  createdAt: string;
  matchedLiveCount?: number;
}

export interface PitchRequest {
  job: JobOpportunity;
  candidateBackground: string;
  candidateName?: string;
  channel: "email" | "linkedin";
  recipientName?: string;
  templateId?: PitchTemplateId;
}

export interface PitchResponse {
  subject?: string;
  body: string;
  source: "gemini" | "template";
  hookUsed: string;
  templateId?: PitchTemplateId;
  templateLabel?: string;
}

export interface AppliedJobRecord {
  jobId: string;
  title: string;
  company: string;
  applyUrl: string;
  appliedAt: string;
  status: "applied" | "interviewing" | "archived";
}
