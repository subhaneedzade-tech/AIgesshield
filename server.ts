import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const THREATS_FILE = path.join(DATA_DIR, 'threats.json');
const TRUSTED_FILE = path.join(DATA_DIR, 'trusted.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');

type TrustedRecord = {
  phoneNumber: string;
  organization: string;
  addedAt: string;
};

type ThreatCategory =
  | 'Saxta Bank'
  | 'Dövlət / Polis Adı'
  | 'Saxta Kargo / SMS'
  | 'VoIP / Xarici Fırıldaq'
  | 'Deepfake / Robot Zəng';

type ThreatRecord = {
  id: string;
  phoneNumber: string;
  category: ThreatCategory;
  riskScore: number;
  reportCount: number;
  lastReportedAt: string;
  note: string;
  source: 'icma' | 'ai_scan';
};

type VoiceAnalysisResult = {
  id: string;
  createdAt: string;
  callerNumber?: string;
  riskScore: number;
  riskLevel: 'Təhlükəsiz' | 'Şübhəli' | 'Yüksək Risk';
  detectedIntent: string;
  summary: string;
  transcript: string;
  voiceMetrics: {
    clarityScore: number;
    clarityNote: string;
    hesitationLevel: 'Aşağı' | 'Orta' | 'Yüksək';
    hesitationDetail: string;
    pressureLevel: 'Yoxdur' | 'Orta' | 'Güclü';
    pressureDetail: string;
    syntheticVoiceRisk: 'Təbii insan səsi' | 'Şübhəli səs' | 'Yüksək AI ehtimalı';
    syntheticDetail: string;
  };
  redFlags: Array<{
    title: string;
    severity: 'Orta' | 'Yüksək';
    evidence: string;
  }>;
  recommendedAction: string;
  inputMode: 'audio' | 'text';
};

const INITIAL_THREATS: ThreatRecord[] = [
  {
    id: 'thr-1',
    phoneNumber: '+447418390211',
    category: 'Saxta Bank',
    riskScore: 94,
    reportCount: 28,
    lastReportedAt: '2026-11-28T08:15:00.000Z',
    note: 'Özünü yerli bankın təhlükəsizlik şöbəsi kimi təqdim edib 6 rəqəmli SMS OTP kodu və kartın CVV nömrəsini tələb edib.',
    source: 'icma',
  },
  {
    id: 'thr-2',
    phoneNumber: '+37126891402',
    category: 'VoIP / Xarici Fırıldaq',
    riskScore: 89,
    reportCount: 17,
    lastReportedAt: '2026-11-28T06:40:00.000Z',
    note: 'Xarici VoIP xətti üzərindən investisiya platforması adı ilə təcili ödəniş tələb edib.',
    source: 'icma',
  },
  {
    id: 'thr-3',
    phoneNumber: '+994509910412',
    category: 'Dövlət / Polis Adı',
    riskScore: 91,
    reportCount: 14,
    lastReportedAt: '2026-11-27T19:20:00.000Z',
    note: 'Adına cinayət işi açıldığı deyilərək qorxu yaradılıb və hesabı "qorumaq" üçün köçürmə istənilib.',
    source: 'ai_scan',
  },
  {
    id: 'thr-4',
    phoneNumber: '+994558127730',
    category: 'Saxta Kargo / SMS',
    riskScore: 82,
    reportCount: 11,
    lastReportedAt: '2026-11-27T14:10:00.000Z',
    note: 'Bağlamanın gömrükdə qaldığını deyib saxta ödəniş linkinə yönləndirməyə çalışıb.',
    source: 'icma',
  },
];

function ensureDataFiles(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(THREATS_FILE)) {
    fs.writeFileSync(THREATS_FILE, JSON.stringify(INITIAL_THREATS, null, 2), 'utf-8');
  }
  if (!fs.existsSync(TRUSTED_FILE)) {
    fs.writeFileSync(TRUSTED_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
  if (!fs.existsSync(HISTORY_FILE)) {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function readTrusted(): TrustedRecord[] {
  ensureDataFiles();
  try {
    const raw = fs.readFileSync(TRUSTED_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTrusted(records: TrustedRecord[]): void {
  ensureDataFiles();
  fs.writeFileSync(TRUSTED_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

function readThreats(): ThreatRecord[] {
  ensureDataFiles();
  try {
    const raw = fs.readFileSync(THREATS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_THREATS;
  } catch {
    return INITIAL_THREATS;
  }
}

function writeThreats(threats: ThreatRecord[]): void {
  ensureDataFiles();
  fs.writeFileSync(THREATS_FILE, JSON.stringify(threats, null, 2), 'utf-8');
}

function readHistory(): VoiceAnalysisResult[] {
  ensureDataFiles();
  try {
    const raw = fs.readFileSync(HISTORY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function prependHistory(entry: VoiceAnalysisResult): void {
  const current = readHistory();
  const next = [entry, ...current].slice(0, 25);
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(next, null, 2), 'utf-8');
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY konfiqurasiya edilməyib.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizePhoneNumber(input: string): string {
  const trimmed = input.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  // Local Azerbaijani formats: 050..., 055..., 070..., 077..., 010..., 099..., 012...
  if (!hasPlus && digits.length === 10 && digits.startsWith('0')) {
    return `+994${digits.slice(1)}`;
  }
  if (!hasPlus && digits.length === 9 && /^(50|51|55|70|77|10|99|60|12)/.test(digits)) {
    return `+994${digits}`;
  }
  if (!hasPlus && digits.startsWith('994') && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.length <= 5) {
    return digits;
  }
  return `+${digits}`;
}

const OFFICIAL_SHORTCODES: Record<string, { org: string; note: string }> = {
  '196': { org: 'Kapital Bank', note: 'Kapital Bank rəsmi məlumat mərkəzi (ancaq siz yığanda).' },
  '937': { org: 'ABB (Azərbaycan Beynəlxalq Bankı)', note: 'ABB rəsmi çağrı mərkəzi.' },
  '149': { org: 'PASHA Bank', note: 'PASHA Bank rəsmi əlaqə mərkəzi.' },
  '893': { org: 'Bank of Baku', note: 'Bank of Baku rəsmi dəstək xətti.' },
  '133': { org: 'Unibank', note: 'Unibank rəsmi çağrı mərkəzi.' },
  '102': { org: 'Daxili İşlər Nazirliyi (Polis)', note: 'Rəsmi polis qaynar xətti (DİN heç vaxt kart kodu istəmir).' },
  '108': { org: 'ASAN Xidmət', note: 'ASAN Xidmət rəsmi çağrı mərkəzi.' },
  '169': { org: 'Azərpoçt', note: 'Azərpoçt rəsmi məlumat xətti.' },
};

function inspectTelecomMetadata(normalized: string) {
  const signals: string[] = [];
  let country = 'Naməlum ölkə';
  let carrierOrType = 'Standart xətt';
  let isVoipOrVirtualRisk = false;
  let baseRisk = 15;
  let officialMatch: { matched: boolean; organization?: string; note: string } = {
    matched: false,
    note: 'Rəsmi təsdiqlənmiş bank və ya dövlət qısa nömrəsi deyil.',
  };

  if (OFFICIAL_SHORTCODES[normalized]) {
    const info = OFFICIAL_SHORTCODES[normalized];
    country = 'Azərbaycan';
    carrierOrType = 'Rəsmi Qısa Nömrə';
    baseRisk = 8;
    officialMatch = {
      matched: true,
      organization: info.org,
      note: `${info.note} Diqqət: Fırıldaqçılar bəzən rəsmi nömrəni saxtalaşdıra (spoofing) bilər.`,
    };
    signals.push(`Təsdiqlənmiş rəsmi xətt: ${info.org}`);
    return { country, carrierOrType, isVoipOrVirtualRisk, baseRisk, officialMatch, signals };
  }

  if (normalized.startsWith('+994')) {
    country = 'Azərbaycan (+994)';
    const prefix = normalized.slice(4, 6);
    if (prefix === '50' || prefix === '51' || prefix === '10') {
      carrierOrType = 'Azercell (Mobil)';
    } else if (prefix === '55' || prefix === '99') {
      carrierOrType = 'Bakcell (Mobil)';
    } else if (prefix === '70' || prefix === '77') {
      carrierOrType = 'Nar Mobile (Mobil)';
    } else if (prefix === '60') {
      carrierOrType = 'Naxtel (Mobil)';
    } else if (prefix === '12') {
      carrierOrType = 'Bakı Şəhər / Korporativ (+994 12)';
    } else {
      carrierOrType = 'Qeyri-standart yerli prefiks';
      baseRisk += 35;
      isVoipOrVirtualRisk = true;
      signals.push('Azərbaycan üçün qeyri-standart operator prefiksi aşkarlandı.');
    }

    if (normalized.length !== 13) {
      baseRisk += 30;
      signals.push('Nömrə uzunluğu standart 12 rəqəmli +994 formatına uyğun gəlmir.');
    }
  } else {
    // Foreign numbers are NOT automatically risky unless paired with complaints/scam signals
    baseRisk = 22;
    if (normalized.startsWith('+44')) {
      country = 'Böyük Britaniya (+44)';
      carrierOrType = 'Beynəlxalq xətt (+44)';
      signals.push('Xarici nömrədir: rəsmi beynəlxalq şirkət də ola bilər, yerli bank adı ilə zəng edərsə diqqətli olun.');
    } else if (normalized.startsWith('+371') || normalized.startsWith('+372') || normalized.startsWith('+48')) {
      country = 'Avropa / Baltik (+37x/+48)';
      carrierOrType = 'Beynəlxalq xətt';
      signals.push('Xarici nömrədir: şirkət xətti deyilsə və naməlumdursa ehtiyatlı yanaşın.');
    } else if (normalized.startsWith('+1')) {
      country = 'ABŞ / Kanada (+1)';
      carrierOrType = 'Şimali Amerika / Beynəlxalq xətt (+1)';
      signals.push('Beynəlxalq xəttdir (ABŞ/Kanada şirkətləri və xidmətləri də +1 istifadə edir).');
    } else if (normalized.startsWith('+7')) {
      country = 'Rusiya / Qazaxıstan (+7)';
      carrierOrType = 'Beynəlxalq xətt (+7)';
      signals.push('Xarici ölkə kodu: yerli dövlət və ya bank adı ilə zəng edərsə yoxlayın.');
    } else if (normalized.startsWith('+90')) {
      country = 'Türkiyə (+90)';
      carrierOrType = 'Türkiyə mobil / şirkət xətti (+90)';
      signals.push('Türkiyə xəttidir; rəsmi şirkət və ya kargo zəngi ola bilər.');
    } else {
      country = 'Beynəlxalq nömrə';
      carrierOrType = 'Xarici ölkə xətti';
      signals.push('Xarici nömrədir: təkbaşına risk göstəricisi deyil.');
    }
  }

  return { country, carrierOrType, isVoipOrVirtualRisk, baseRisk, officialMatch, signals };
}

function handleGeminiError(error: unknown, res: Response): void {
  const errObj = error as { status?: number; message?: string };
  const msg = errObj?.message || 'Bilinməyən server xətası';
  console.error('Gemini API error:', msg);

  if (msg.includes('GEMINI_API_KEY')) {
    res.status(503).json({
      error: 'AI mühərriki üçün GEMINI_API_KEY təyin olunmayıb. Zəhmət olmasa Settings > Secrets bölməsindən açarı yoxlayın.',
    });
    return;
  }
  if (errObj?.status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    res.status(403).json({
      error: 'API açarı etibarsızdır və ya icazəsi yoxdur. Settings > Secrets panelindən açarı yoxlayın.',
    });
    return;
  }
  if (errObj?.status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      error:
        'AI sorğu limiti dolub. Dəqiqəlik limit adətən 1 dəqiqəyə yenilənir; gündəlik pulsuz limit dolubsa Bakı vaxtı ilə saat 12:00-da yenilənir (və ya Settings > Secrets panelindən ödənişli API açarı seçə bilərsiniz).',
    });
    return;
  }
  res.status(500).json({
    error: `Analiz zamanı xəta baş verdi: ${msg}`,
  });
}

async function startServer(): Promise<void> {
  ensureDataFiles();
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/threats', (req: Request, res: Response) => {
    const query = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || 'Hamısı').trim();
    let threats = readThreats();

    if (category && category !== 'Hamısı') {
      threats = threats.filter((t) => t.category === category);
    }
    if (query) {
      threats = threats.filter(
        (t) =>
          t.phoneNumber.toLowerCase().includes(query) ||
          t.note.toLowerCase().includes(query) ||
          t.category.toLowerCase().includes(query)
      );
    }
    threats.sort((a, b) => new Date(b.lastReportedAt).getTime() - new Date(a.lastReportedAt).getTime());
    res.json({ threats });
  });

  app.post('/api/threats/report', (req: Request, res: Response) => {
    const rawNumber = String(req.body?.phoneNumber || '');
    const category = String(req.body?.category || 'Saxta Bank') as ThreatCategory;
    const note = String(req.body?.note || '').trim();
    const riskScore = Math.min(100, Math.max(40, Number(req.body?.riskScore) || 85));
    const source = req.body?.source === 'ai_scan' ? 'ai_scan' : 'icma';

    const normalized = normalizePhoneNumber(rawNumber);
    if (!normalized || normalized.length < 3) {
      res.status(400).json({ error: 'Düzgün telefon nömrəsi daxil edin.' });
      return;
    }

    const threats = readThreats();
    const existingIndex = threats.findIndex((t) => t.phoneNumber === normalized);
    const now = new Date().toISOString();

    if (existingIndex >= 0) {
      const existing = threats[existingIndex];
      threats[existingIndex] = {
        ...existing,
        category,
        riskScore: Math.max(existing.riskScore, riskScore),
        reportCount: existing.reportCount + 1,
        lastReportedAt: now,
        note: note || existing.note,
      };
      writeThreats(threats);
      res.json({ threat: threats[existingIndex], updated: true });
      return;
    }

    const created: ThreatRecord = {
      id: `thr-${Date.now()}`,
      phoneNumber: normalized,
      category,
      riskScore,
      reportCount: 1,
      lastReportedAt: now,
      note: note || 'İstifadəçi və ya AI analizi tərəfindən şübhəli zəng kimi qeydə alınıb.',
      source,
    };
    threats.unshift(created);
    writeThreats(threats);
    res.status(201).json({ threat: created, updated: false });
  });

  app.post('/api/threats/trust', (req: Request, res: Response) => {
    const rawNumber = String(req.body?.phoneNumber || '');
    const organization = String(req.body?.organization || '').trim();
    const normalized = normalizePhoneNumber(rawNumber);
    if (!normalized || !organization) {
      res.status(400).json({ error: 'Nömrə və şirkət/təşkilat adını daxil edin.' });
      return;
    }

    const trusted = readTrusted().filter((t) => t.phoneNumber !== normalized);
    const record: TrustedRecord = {
      phoneNumber: normalized,
      organization,
      addedAt: new Date().toISOString(),
    };
    trusted.unshift(record);
    writeTrusted(trusted);

    // Also clear from threats if user verified it as a legitimate company
    const remainingThreats = readThreats().filter((t) => t.phoneNumber !== normalized);
    writeThreats(remainingThreats);

    res.status(201).json({ trusted: record });
  });

  app.get('/api/history', (_req: Request, res: Response) => {
    res.json({ history: readHistory() });
  });

  app.delete('/api/history', (_req: Request, res: Response) => {
    ensureDataFiles();
    fs.writeFileSync(HISTORY_FILE, JSON.stringify([], null, 2), 'utf-8');
    res.json({ ok: true });
  });

  app.post('/api/generate-demo-audio', async (req: Request, res: Response) => {
    try {
      const script = String(req.body?.script || '').trim();
      const style = String(req.body?.style || 'Urgent, authoritative bank security caller').trim();
      if (!script) {
        res.status(400).json({ error: 'Səs yaratmaq üçün mətn daxil edin.' });
        return;
      }

      const ai = getAiClient();
      const ttsResponse = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: script,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Charon' },
            },
          },
        },
      });

      const base64Audio = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Səs generasiya edilə bilmədi.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (error) {
      handleGeminiError(error, res);
    }
  });

  app.post('/api/analyze-call', async (req: Request, res: Response) => {
    try {
      const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
      const transcriptText = typeof req.body?.transcriptText === 'string' ? req.body.transcriptText.trim() : '';
      const rawCallerNumber = typeof req.body?.callerNumber === 'string' ? req.body.callerNumber.trim() : '';

      if (!audioBase64 && !transcriptText) {
        res.status(400).json({ error: 'Analiz üçün səs yazısı və ya danışıq mətni təqdim edin.' });
        return;
      }

      const normalizedCaller = rawCallerNumber ? normalizePhoneNumber(rawCallerNumber) : '';
      let callerContextNote = 'Zəng edən nömrə daxil edilməyib.';
      if (normalizedCaller) {
        const meta = inspectTelecomMetadata(normalizedCaller);
        const threats = readThreats();
        const found = threats.find((t) => t.phoneNumber === normalizedCaller);
        callerContextNote = `Zəng edən nömrə: ${normalizedCaller} (${meta.country}, ${meta.carrierOrType}). ${
          found
            ? `İCMA BAZASINDA ${found.reportCount} ŞİKAYƏT VAR (${found.category}: ${found.note}).`
            : meta.signals.join(' ') || 'İcma bazasında əvvəlki şikayət yoxdur.'
        }`;
      }

      const ai = getAiClient();
      const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];

      if (audioBase64) {
        parts.push({
          inlineData: {
            mimeType,
            data: audioBase64,
          },
        });
      }

      const instructionPrompt = `
Sən Azərbaycanlı mobil kiber-təhlükəsizlik və sosial mühəndislik (vishing) üzrə ekspert analitikisən.
Aşağıdakı telefon danışığını (səs yazısını və/və ya mətni) diqqətlə təhlil et.

Əlavə kontekst: ${callerContextNote}
${transcriptText ? `İstifadəçinin göndərdiyi danışıq mətni:\n"""${transcriptText}"""\n` : ''}

Nəyi analiz etməlisən:
1. Danışanın əsl MƏQSƏDİ (pul, SMS/OTP kod, kart CVV, tətbiq yükləmək, qorxutmaq, yoxsa adi qanuni söhbət).
2. Səsin aydınlığı, arxa plan call-center səs-küyü və ya kəsilmələr.
3. Səsdəki/nitqdəki tərəddüd, yayınma, qeyri-səmimilik və əzbərlənmiş ssenari oxuma əlamətləri.
4. Psixoloji manipulyasiya və təzyiq taktikaları (tələsdirmə, "5 dəqiqə vaxtınız var", qorxutma, "polis/bank", "heç kimə deməyin").
5. Süni intellekt (AI Deepfake / robot səs) izləri olub-olmadığı (əgər səs deyil, yalnız mətn verilibsə, mətn strukturundakı avtomatik/şablon əlamətləri qeyd et və ədalətli qiymət ver).

Bütün cavabları səlis, aydın və peşəkar AZƏRBAYCAN DİLİNDƏ JSON formatında qaytar.
`;
      parts.push({ text: instructionPrompt });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              riskScore: {
                type: Type.INTEGER,
                description: '0 ilə 100 arasında ümumi təhlükə/fırıldaqçılıq risk skoru.',
              },
              riskLevel: {
                type: Type.STRING,
                description: 'Yalnız bunlardan biri: "Təhlükəsiz", "Şübhəli", "Yüksək Risk"',
              },
              detectedIntent: {
                type: Type.STRING,
                description: 'Danışanın əsl məqsədi (qısa başlıq, məs: Maliyyə Fırıldaqçılığı / OTP Oğurluğu).',
              },
              summary: {
                type: Type.STRING,
                description: 'İstifadəçi üçün 2-3 cümləlik aydın xülasə.',
              },
              transcript: {
                type: Type.STRING,
                description: 'Səsdə eşidilənlərin (və ya mətnin) dəqiq transkripsiyası.',
              },
              voiceMetrics: {
                type: Type.OBJECT,
                properties: {
                  clarityScore: { type: Type.INTEGER, description: '0-100 arası səs/ifadə aydınlığı balı.' },
                  clarityNote: { type: Type.STRING, description: 'Aydınlıq və fon səsləri haqqında qısa izah.' },
                  hesitationLevel: { type: Type.STRING, description: 'Yalnız: "Aşağı", "Orta", "Yüksək"' },
                  hesitationDetail: { type: Type.STRING, description: 'Tərəddüd, yayınma və ya ssenari izahı.' },
                  pressureLevel: { type: Type.STRING, description: 'Yalnız: "Yoxdur", "Orta", "Güclü"' },
                  pressureDetail: { type: Type.STRING, description: 'Tələsdirmə və ya qorxutma taktikasının izahı.' },
                  syntheticVoiceRisk: {
                    type: Type.STRING,
                    description: 'Yalnız: "Təbii insan səsi", "Şübhəli səs", "Yüksək AI ehtimalı"',
                  },
                  syntheticDetail: { type: Type.STRING, description: 'Səsin təbiiliyi və ya süni səs ehtimalı izahı.' },
                },
                required: [
                  'clarityScore',
                  'clarityNote',
                  'hesitationLevel',
                  'hesitationDetail',
                  'pressureLevel',
                  'pressureDetail',
                  'syntheticVoiceRisk',
                  'syntheticDetail',
                ],
              },
              redFlags: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    severity: { type: Type.STRING, description: 'Yalnız: "Orta" və ya "Yüksək"' },
                    evidence: { type: Type.STRING },
                  },
                  required: ['title', 'severity', 'evidence'],
                },
              },
              recommendedAction: {
                type: Type.STRING,
                description: 'İstifadəçiyə dərhal etməli olduğu konkret təhlükəsizlik addımı.',
              },
            },
            required: [
              'riskScore',
              'riskLevel',
              'detectedIntent',
              'summary',
              'transcript',
              'voiceMetrics',
              'redFlags',
              'recommendedAction',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const result: VoiceAnalysisResult = {
        id: `scan-${Date.now()}`,
        createdAt: new Date().toISOString(),
        callerNumber: normalizedCaller || undefined,
        riskScore: Math.min(100, Math.max(0, Number(parsed.riskScore) || 0)),
        riskLevel:
          parsed.riskLevel === 'Yüksək Risk' || parsed.riskLevel === 'Şübhəli'
            ? parsed.riskLevel
            : 'Təhlükəsiz',
        detectedIntent: parsed.detectedIntent || 'Müəyyən edilmədi',
        summary: parsed.summary || '',
        transcript: parsed.transcript || transcriptText || '',
        voiceMetrics: parsed.voiceMetrics,
        redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags : [],
        recommendedAction: parsed.recommendedAction || 'Ehtiyatlı olun və şəxsi kodlarınızı paylaşmayın.',
        inputMode: audioBase64 ? 'audio' : 'text',
      };

      if (req.body?.saveToHistory !== false) {
        prependHistory(result);
      }
      res.json({ analysis: result });
    } catch (error) {
      handleGeminiError(error, res);
    }
  });

  app.post('/api/analyze-number', async (req: Request, res: Response) => {
    try {
      const rawPhone = String(req.body?.phoneNumber || '').trim();
      if (!rawPhone) {
        res.status(400).json({ error: 'Zəhmət olmasa yoxlanılacaq nömrəni daxil edin.' });
        return;
      }

      const normalized = normalizePhoneNumber(rawPhone);
      if (!normalized || normalized.length < 3) {
        res.status(400).json({ error: 'Nömrə formatı düzgün deyil.' });
        return;
      }

      const telecom = inspectTelecomMetadata(normalized);
      const threats = readThreats();
      const trustedList = readTrusted();
      const trustedMatch = trustedList.find((t) => t.phoneNumber === normalized);
      const matchedThreats = threats.filter((t) => t.phoneNumber === normalized);
      const communityReportsCount = matchedThreats.reduce((acc, item) => acc + item.reportCount, 0);
      const communityCategories = matchedThreats.map((t) => t.category);

      let riskScore = telecom.baseRisk;
      const signals = [...telecom.signals];
      let officialMatch = { ...telecom.officialMatch };
      let isTrustedCompany = false;

      if (trustedMatch) {
        isTrustedCompany = true;
        riskScore = 6;
        officialMatch = {
          matched: true,
          organization: trustedMatch.organization,
          note: 'İstifadəçi tərəfindən etibarlı şirkət nömrəsi kimi təsdiqlənib.',
        };
        signals.unshift(`Təsdiqlənmiş etibarlı şirkət: ${trustedMatch.organization}`);
      } else if (matchedThreats.length > 0) {
        const topThreat = matchedThreats[0];
        riskScore = Math.max(75, topThreat.riskScore);
        signals.unshift(`İcma bazasında ${communityReportsCount} şikayət qeydə alınıb (${topThreat.category}).`);
      }

      const ai = getAiClient();
      const fastPrompt = `
Azərbaycan mobil təhlükəsizlik tətbiqi üçün bu telefon nömrəsini (${normalized}) qısa qiymətləndir:
- Ölkə: ${telecom.country}
- Operator / Tip: ${telecom.carrierOrType}
- Lokal Təsdiqlənmiş Qurum: ${officialMatch.matched ? officialMatch.organization : 'Yoxdur'}
- İcma Şikayət Sayı: ${communityReportsCount}
${matchedThreats[0]?.note ? `- Şikayət Qeydi: ${matchedThreats[0].note}` : ''}

Vacib qayda:
- Yalnız xarici ölkə kodu olduğuna görə nömrəni "riskli" sayma. Bir çox rəsmi beynəlxalq şirkətlər (+1, +44, +90, +49 və s.) qanuni zənglər edir.
- Yalnız şikayət, spoofing və ya fırıldaq sübutu varsa yüksək risk qeyd et.
- Qısa, 1-2 cümləlik aydın Azərbaycan dilində izah və tövsiyə yaz.
`;

      const stdRes = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: fastPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isLegitCompany: { type: Type.BOOLEAN },
              companyName: { type: Type.STRING },
              aiSummary: { type: Type.STRING },
              recommendedAction: { type: Type.STRING },
            },
            required: ['isLegitCompany', 'companyName', 'aiSummary', 'recommendedAction'],
          },
        },
      });

      let aiParsed: {
        isLegitCompany?: boolean;
        companyName?: string;
        aiSummary?: string;
        recommendedAction?: string;
      } = {};
      try {
        aiParsed = JSON.parse((stdRes.text ?? '{}').trim());
      } catch {
        aiParsed = { aiSummary: (stdRes.text ?? '').trim() };
      }

      if (!trustedMatch && matchedThreats.length === 0 && aiParsed.isLegitCompany && aiParsed.companyName) {
        isTrustedCompany = true;
        riskScore = 10;
        officialMatch = {
          matched: true,
          organization: aiParsed.companyName,
          note: 'Rəsmi şirkət/xidmət xətti kimi qiymətləndirildi.',
        };
      }

      const finalRisk = Math.min(100, Math.max(0, riskScore));
      const riskLevel = finalRisk >= 70 ? 'Yüksək Risk' : finalRisk >= 38 ? 'Şübhəli' : 'Təhlükəsiz';

      res.json({
        result: {
          normalizedNumber: normalized,
          displayNumber: rawPhone,
          riskScore: finalRisk,
          riskLevel,
          country: telecom.country,
          carrierOrType: telecom.carrierOrType,
          isVoipOrVirtualRisk: telecom.isVoipOrVirtualRisk,
          officialMatch,
          isTrustedCompany,
          communityReportsCount,
          communityCategories,
          signals,
          aiSummary: aiParsed.aiSummary || 'Nömrə üzrə yoxlama tamamlandı.',
          recommendedAction:
            aiParsed.recommendedAction ||
            'Naməlum zənglərdə şəxsi bank kodlarınızı paylaşmayın; rəsmi şirkətdirsə təsdiqləyə bilərsiniz.',
        },
      });
    } catch (error) {
      handleGeminiError(error, res);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SəsQalxan server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
