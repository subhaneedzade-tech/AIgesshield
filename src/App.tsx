import { useEffect, useState } from 'react';
import { Mic, Phone, Database, Settings, X, Lock, Download, WifiOff } from 'lucide-react';
import type { AppSettings, ThreatCategory, ThreatRecord, VoiceAnalysisResult } from './types';
import { VoiceShieldTab } from './components/VoiceShieldTab';
import { NumberCheckTab } from './components/NumberCheckTab';
import { CommunityDatabaseTab } from './components/CommunityDatabaseTab';
import { DEFAULT_SETTINGS, SettingsTab } from './components/SettingsTab';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';

type AppTab = 'voice' | 'number' | 'community' | 'settings';
const APP_ICON_PATH = '/pwa-512x512.png';
const SETTINGS_STORAGE_KEY = 'aegisshield_settings_v1';

function isHexDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

function adjustSurfaceAlt(surfaceHex: string, dark: boolean): string {
  const clean = surfaceHex.replace('#', '');
  if (clean.length !== 6) return dark ? '#1A202E' : '#F1F5F9';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const delta = dark ? 14 : -10;
  const clamp = (n: number) => Math.max(0, Math.min(255, n));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0');
  return `#${toHex(r + delta)}${toHex(g + delta)}${toHex(b + delta)}`;
}

function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('voice');
  const [threats, setThreats] = useState<ThreatRecord[]>([]);
  const [history, setHistory] = useState<VoiceAnalysisResult[]>([]);
  const [linkedCallerNumber, setLinkedCallerNumber] = useState('');
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    const root = document.documentElement;
    const dark = isHexDark(settings.bgColor);
    root.classList.toggle('dark', dark);
    root.style.setProperty('--sq-bg', settings.bgColor);
    root.style.setProperty('--sq-surface', settings.surfaceColor);
    root.style.setProperty('--sq-surface-alt', adjustSurfaceAlt(settings.surfaceColor, dark));
    root.style.setProperty('--sq-text', settings.textColor);
    root.style.setProperty('--sq-text-muted', dark ? '#94A3B8' : '#64748B');
    root.style.setProperty('--sq-border', dark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0');
    root.style.setProperty('--sq-accent', settings.accentColor);
    root.style.setProperty('--sq-accent-text', isHexDark(settings.accentColor) ? '#FFFFFF' : '#0F172A');

    root.style.fontSize =
      settings.fontScale === 'small' ? '14px' : settings.fontScale === 'large' ? '17.5px' : '16px';

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', settings.surfaceColor);
    }

    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage write errors
    }
  }, [settings]);

  async function refreshData() {
    try {
      const [threatsRes, historyRes] = await Promise.all([
        fetch('/api/threats'),
        fetch('/api/history'),
      ]);
      if (threatsRes.ok) {
        const tData = await threatsRes.json();
        setThreats(tData.threats || []);
      }
      if (historyRes.ok) {
        const hData = await historyRes.json();
        setHistory(hData.history || []);
      }
    } catch (err) {
      console.error('Data sync error:', err);
    }
  }

  useEffect(() => {
    refreshData();
  }, []);

  async function handleReportNumber(
    phoneNumber: string,
    category: ThreatCategory,
    note: string,
    riskScore: number
  ) {
    const res = await fetch('/api/threats/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phoneNumber,
        category,
        note,
        riskScore,
        source: 'ai_scan',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Şikayət əlavə edilə bilmədi.');
    }
    await refreshData();
  }

  function handleAnalysisComplete(result: VoiceAnalysisResult) {
    if (!settings.autoSaveHistory) return;
    setHistory((prev) => [result, ...prev.filter((item) => item.id !== result.id)].slice(0, 25));
  }

  function handleInspectInVoice(phoneNumber: string) {
    setLinkedCallerNumber(phoneNumber);
    setActiveTab('voice');
  }

  async function handleClearHistory() {
    const res = await fetch('/api/history', { method: 'DELETE' });
    if (res.ok) {
      setHistory([]);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--sq-bg)] text-[var(--sq-text)] transition-colors duration-200">
      {/* Üst Naviqasiya Paneli */}
      <header className="sticky top-0 z-30 h-14 bg-[var(--sq-surface)]/95 backdrop-blur-md border-b border-[var(--sq-border)]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zona 1: Tək elementli brend adı */}
          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2.5 min-h-[44px]"
          >
            <img
              src={APP_ICON_PATH}
              alt="AegisShield loqosu"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-lg object-cover bg-slate-900 shrink-0"
            />
            <span>AegisShield</span>
          </button>

          {/* Zona 2: Desktop naviqasiya linkləri */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'voice', label: 'Səs Analizi' },
                { id: 'number', label: 'Nömrə Yoxla' },
                { id: 'community', label: 'İcma və Tarixçə' },
                { id: 'settings', label: 'Ayarlar' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[44px] px-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active ? 'font-semibold' : 'border-transparent text-[var(--sq-text-muted)] hover:opacity-80'
                  }`}
                  style={active ? { borderColor: 'var(--sq-accent)', color: 'var(--sq-text)' } : undefined}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: 1 əsas düymə */}
          <div className="flex items-center shrink-0">
            {!isInstalled && isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--sq-accent)', color: 'var(--sq-accent-text)' }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Quraşdır</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowPrivacyModal(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-opacity hover:opacity-85"
              >
                <Lock className="w-3.5 h-3.5 text-[var(--sq-text-muted)]" />
                <span>Məxfilik</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Əsas Məzmun */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {!isOnline && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>İnternet bağlantısı yoxdur — keşlənmiş məlumatlar göstərilir.</span>
          </div>
        )}

        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
            {activeTab === 'voice' && 'Telefon Danışığında Fırıldaqçılığı Anında Tutun'}
            {activeTab === 'number' && 'Zəng Edən Nömrənin Risk Profilini Yoxlayın'}
            {activeTab === 'community' && 'Kollektiv Kiber-İmmunitet və Skan Tarixçəsi'}
            {activeTab === 'settings' && 'Görünüş, Menyu Dizaynı və Sistem Ayarları'}
          </h1>
          <p className="text-sm text-[var(--sq-text-muted)] mt-1.5 max-w-2xl">
            {activeTab === 'voice' &&
              'Səsin aydınlığını, tərəddüdü, psixoloji təzyiqi və süni intellekt (deepfake) izlərini analiz edərək danışığın əsl məqsədini müəyyənləşdirin.'}
            {activeTab === 'number' &&
              'Operator, virtual VoIP xətti, rəsmi qurum uyğunluğu və icma şikayətlərini bir ekranda analiz edin.'}
            {activeTab === 'community' &&
              'İstifadəçilər və AI tərəfindən aşkarlanan təhlükəli nömrələr bazası və əvvəlki təhlil hesabatlarınız.'}
            {activeTab === 'settings' &&
              'Qara fon, yazı rəngləri, düymə vurğusu, qoruma həssaslığı və telefona quraşdırma parametrlərini tənzimləyin.'}
          </p>
        </div>

        {activeTab === 'voice' && (
          <VoiceShieldTab
            initialCallerNumber={linkedCallerNumber}
            riskSensitivity={settings.riskSensitivity}
            autoSaveHistory={settings.autoSaveHistory}
            onAnalysisComplete={handleAnalysisComplete}
            onReportNumber={handleReportNumber}
          />
        )}

        {activeTab === 'number' && (
          <NumberCheckTab
            onReportNumber={handleReportNumber}
            onSwitchToVoiceWithNumber={handleInspectInVoice}
          />
        )}

        {activeTab === 'community' && (
          <CommunityDatabaseTab
            threats={threats}
            history={history}
            onInspectNumber={handleInspectInVoice}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            settings={settings}
            historyCount={history.length}
            onUpdateSettings={setSettings}
            onResetSettings={() => setSettings(DEFAULT_SETTINGS)}
            onClearHistory={handleClearHistory}
          />
        )}
      </main>

      {/* Mobil Alt Naviqasiya Barı (Thumb-Zone) */}
      <nav
        aria-label="Mobil naviqasiya"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--sq-surface)]/95 backdrop-blur-md border-t border-[var(--sq-border)] pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {(
            [
              { id: 'voice', label: 'Səs', Icon: Mic },
              { id: 'number', label: 'Nömrə', Icon: Phone },
              { id: 'community', label: 'İcma', Icon: Database },
              { id: 'settings', label: 'Ayarlar', Icon: Settings },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'font-semibold' : 'text-[var(--sq-text-muted)]'
                }`}
                style={active ? { color: 'var(--sq-accent)' } : undefined}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Məxfilik Prinsipi Pəncərəsi */}
      {showPrivacyModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowPrivacyModal(false)}
        >
          <div
            className="w-full sm:max-w-md bg-[var(--sq-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--sq-border)] p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Məxfilik və Qoruma Prinsipi</h2>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                aria-label="Bağla"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--sq-text-muted)] hover:bg-[var(--sq-surface-alt)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[var(--sq-text-muted)] leading-relaxed">
              <p>
                <strong className="text-[var(--sq-text)]">Yalnız siz istəyəndə analiz:</strong> AegisShield zəngləri gizli şəkildə arxa planda serverə göndərmir. Səs yalnız siz "Dinlə" və ya "Təhlil Et" düyməsini basdığınız zaman yoxlanılır.
              </p>
              <p>
                <strong className="text-[var(--sq-text)]">İcma qoruması:</strong> Bazaya yalnız fırıldaqçı kimi bildirilən nömrələr əlavə olunur; şəxsi danışıq səsləriniz heç vaxt ictimai paylaşılmır.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <a
                href={APP_ICON_PATH}
                download="AegisShield-512x512.png"
                className="flex-1 min-h-[48px] px-4 rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>PNG İkonu Yüklə</span>
              </a>
              <button
                type="button"
                onClick={() => setShowPrivacyModal(false)}
                className="flex-1 min-h-[48px] px-4 rounded-xl text-sm font-semibold transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--sq-accent)', color: 'var(--sq-accent-text)' }}
              >
                Anladım
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
