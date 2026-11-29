export type RiskLevel = 'Təhlükəsiz' | 'Şübhəli' | 'Yüksək Risk';

export type VoiceMetrics = {
  clarityScore: number;
  clarityNote: string;
  hesitationLevel: 'Aşağı' | 'Orta' | 'Yüksək';
  hesitationDetail: string;
  pressureLevel: 'Yoxdur' | 'Orta' | 'Güclü';
  pressureDetail: string;
  syntheticVoiceRisk: 'Təbii insan səsi' | 'Şübhəli səs' | 'Yüksək AI ehtimalı';
  syntheticDetail: string;
};

export type RedFlag = {
  title: string;
  severity: 'Orta' | 'Yüksək';
  evidence: string;
};

export type VoiceAnalysisResult = {
  id: string;
  createdAt: string;
  callerNumber?: string;
  riskScore: number;
  riskLevel: RiskLevel;
  detectedIntent: string;
  summary: string;
  transcript: string;
  voiceMetrics: VoiceMetrics;
  redFlags: RedFlag[];
  recommendedAction: string;
  inputMode: 'audio' | 'text';
};

export type NumberLookupResult = {
  normalizedNumber: string;
  displayNumber: string;
  riskScore: number;
  riskLevel: RiskLevel;
  country: string;
  carrierOrType: string;
  isVoipOrVirtualRisk: boolean;
  officialMatch: {
    matched: boolean;
    organization?: string;
    note: string;
  };
  isTrustedCompany?: boolean;
  communityReportsCount: number;
  communityCategories: string[];
  signals: string[];
  webSources?: Array<{ title: string; uri: string }>;
  aiSummary: string;
  recommendedAction: string;
};

export type ThreatCategory =
  | 'Saxta Bank'
  | 'Dövlət / Polis Adı'
  | 'Saxta Kargo / SMS'
  | 'VoIP / Xarici Fırıldaq'
  | 'Deepfake / Robot Zəng';

export type ThreatRecord = {
  id: string;
  phoneNumber: string;
  category: ThreatCategory;
  riskScore: number;
  reportCount: number;
  lastReportedAt: string;
  note: string;
  source: 'icma' | 'ai_scan';
};

export type ThemePreset = 'light' | 'amoled' | 'slate' | 'emerald-dark' | 'custom';

export type AppSettings = {
  themePreset: ThemePreset;
  bgColor: string;
  surfaceColor: string;
  textColor: string;
  accentColor: string;
  fontScale: 'small' | 'normal' | 'large';
  riskSensitivity: 'normal' | 'strict';
  autoSaveHistory: boolean;
};
