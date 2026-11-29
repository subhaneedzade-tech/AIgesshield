import { useState } from 'react';
import {
  Palette,
  RotateCcw,
  Shield,
  Trash2,
  Download,
  Smartphone,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { AppSettings, ThemePreset } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const DEFAULT_SETTINGS: AppSettings = {
  themePreset: 'light',
  bgColor: '#F7F8FA',
  surfaceColor: '#FFFFFF',
  textColor: '#0F172A',
  accentColor: '#2563EB',
  fontScale: 'normal',
  riskSensitivity: 'normal',
  autoSaveHistory: true,
};

const PRESET_THEMES: Array<{
  id: Exclude<ThemePreset, 'custom'>;
  label: string;
  desc: string;
  bgColor: string;
  surfaceColor: string;
  textColor: string;
  accentColor: string;
}> = [
  {
    id: 'light',
    label: 'Açıq Gündüz',
    desc: 'Təmiz ağ və kobalt',
    bgColor: '#F7F8FA',
    surfaceColor: '#FFFFFF',
    textColor: '#0F172A',
    accentColor: '#2563EB',
  },
  {
    id: 'amoled',
    label: 'Qara Fon (AMOLED)',
    desc: 'Tam qara gecə rejimi',
    bgColor: '#000000',
    surfaceColor: '#111318',
    textColor: '#F8FAFC',
    accentColor: '#3B82F6',
  },
  {
    id: 'slate',
    label: 'Gecə Göyü',
    desc: 'Dərin şist və açıq mavi',
    bgColor: '#0B1120',
    surfaceColor: '#162033',
    textColor: '#E2E8F0',
    accentColor: '#38BDF8',
  },
  {
    id: 'emerald-dark',
    label: 'Kiber Zümrüd',
    desc: 'Qara fon və zümrüd vurğu',
    bgColor: '#070D0B',
    surfaceColor: '#101C18',
    textColor: '#ECFDF5',
    accentColor: '#10B981',
  },
];

const BG_SWATCHES = ['#F7F8FA', '#FFFFFF', '#000000', '#0B1120', '#18181B'];
const SURFACE_SWATCHES = ['#FFFFFF', '#F1F5F9', '#111318', '#162033', '#1E293B'];
const TEXT_SWATCHES = ['#0F172A', '#1E293B', '#F8FAFC', '#E2E8F0', '#FDE68A'];
const ACCENT_SWATCHES = ['#2563EB', '#10B981', '#E11D48', '#7C3AED', '#EA580C'];

type SettingsTabProps = {
  settings: AppSettings;
  historyCount: number;
  onUpdateSettings: (next: AppSettings) => void;
  onResetSettings: () => void;
  onClearHistory: () => Promise<void>;
};

export function SettingsTab({
  settings,
  historyCount,
  onUpdateSettings,
  onResetSettings,
  onClearHistory,
}: SettingsTabProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearedMsg, setClearedMsg] = useState(false);

  function applyPreset(preset: (typeof PRESET_THEMES)[number]) {
    onUpdateSettings({
      ...settings,
      themePreset: preset.id,
      bgColor: preset.bgColor,
      surfaceColor: preset.surfaceColor,
      textColor: preset.textColor,
      accentColor: preset.accentColor,
    });
  }

  function updateCustomColor(
    key: 'bgColor' | 'surfaceColor' | 'textColor' | 'accentColor',
    value: string
  ) {
    onUpdateSettings({
      ...settings,
      themePreset: 'custom',
      [key]: value,
    });
  }

  async function handleClearHistory() {
    setIsClearing(true);
    setClearedMsg(false);
    try {
      await onClearHistory();
      setClearedMsg(true);
    } finally {
      setIsClearing(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Sol Sütun: Menyu və Görünüş Dizaynı */}
      <section className="lg:col-span-7 bg-[var(--sq-surface)] rounded-2xl border border-[var(--sq-border)] p-5 sm:p-6 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Palette className="w-5 h-5" style={{ color: 'var(--sq-accent)' }} />
              <span>Menyu və Dizayn Fərdiləşdirməsi</span>
            </h2>
            <p className="text-sm text-[var(--sq-text-muted)] mt-1">
              Arxa fonu, menyu qutularını, yazı və düymə rənglərini zövqünüzə görə dəyişin.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetSettings}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Sıfırla</span>
          </button>
        </div>

        {/* Hazır Temalar */}
        <div>
          <span className="block text-xs font-medium text-[var(--sq-text-muted)] mb-2.5">
            Hazır tema şablonları
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PRESET_THEMES.map((preset) => {
              const active = settings.themePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`min-h-[56px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-all ${
                    active
                      ? 'border-[var(--sq-accent)] ring-2 ring-[var(--sq-accent)]/20 bg-[var(--sq-surface-alt)]'
                      : 'border-[var(--sq-border)] hover:bg-[var(--sq-surface-alt)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{preset.label}</div>
                    <div className="text-xs text-[var(--sq-text-muted)] truncate">{preset.desc}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                    <span
                      className="w-4 h-4 rounded-full border border-slate-400/40"
                      style={{ backgroundColor: preset.bgColor }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-slate-400/40"
                      style={{ backgroundColor: preset.surfaceColor }}
                    />
                    <span
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: preset.accentColor }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fərdi Rəng Seçiciləri */}
        <div className="pt-4 border-t border-[var(--sq-border)] grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Arxa Fon */}
          <div className="rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pick-bg" className="text-xs font-semibold">
                Arxa Fon Rəngi
              </label>
              <input
                id="pick-bg"
                type="color"
                value={settings.bgColor}
                onChange={(e) => updateCustomColor('bgColor', e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </div>
            <div className="flex items-center gap-2">
              {BG_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Arxa fon ${hex}`}
                  onClick={() => updateCustomColor('bgColor', hex)}
                  className={`w-7 h-7 rounded-full border ${
                    settings.bgColor.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-[var(--sq-accent)] ring-offset-1'
                      : 'border-slate-400/50'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {/* Menyu və Kart Fonu */}
          <div className="rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pick-surface" className="text-xs font-semibold">
                Menyu və Kart Fonu
              </label>
              <input
                id="pick-surface"
                type="color"
                value={settings.surfaceColor}
                onChange={(e) => updateCustomColor('surfaceColor', e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </div>
            <div className="flex items-center gap-2">
              {SURFACE_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Menyu fonu ${hex}`}
                  onClick={() => updateCustomColor('surfaceColor', hex)}
                  className={`w-7 h-7 rounded-full border ${
                    settings.surfaceColor.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-[var(--sq-accent)] ring-offset-1'
                      : 'border-slate-400/50'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {/* Yazı Rəngi */}
          <div className="rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pick-text" className="text-xs font-semibold">
                Yazı Rəngi
              </label>
              <input
                id="pick-text"
                type="color"
                value={settings.textColor}
                onChange={(e) => updateCustomColor('textColor', e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </div>
            <div className="flex items-center gap-2">
              {TEXT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Yazı rəngi ${hex}`}
                  onClick={() => updateCustomColor('textColor', hex)}
                  className={`w-7 h-7 rounded-full border ${
                    settings.textColor.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-[var(--sq-accent)] ring-offset-1'
                      : 'border-slate-400/50'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {/* Vurğu / Düymə Rəngi */}
          <div className="rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pick-accent" className="text-xs font-semibold">
                Düymə və Menyu Vurğusu
              </label>
              <input
                id="pick-accent"
                type="color"
                value={settings.accentColor}
                onChange={(e) => updateCustomColor('accentColor', e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </div>
            <div className="flex items-center gap-2">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Vurğu rəngi ${hex}`}
                  onClick={() => updateCustomColor('accentColor', hex)}
                  className={`w-7 h-7 rounded-full border ${
                    settings.accentColor.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-slate-400 ring-offset-1'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Yazı Ölçüsü */}
        <div className="pt-4 border-t border-[var(--sq-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">Yazı Ölçüsü</div>
            <div className="text-xs text-[var(--sq-text-muted)]">
              Rahat oxuma üçün ekran mətnlərinin ölçüsünü seçin
            </div>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[var(--sq-surface-alt)] border border-[var(--sq-border)] self-start">
            {(
              [
                { id: 'small', label: 'Kiçik' },
                { id: 'normal', label: 'Normal' },
                { id: 'large', label: 'Böyük' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, fontScale: opt.id })}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  settings.fontScale === opt.id
                    ? 'text-[var(--sq-accent-text)]'
                    : 'text-[var(--sq-text-muted)]'
                }`}
                style={
                  settings.fontScale === opt.id ? { backgroundColor: 'var(--sq-accent)' } : undefined
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Sağ Sütun: Kiber-Müdafiə Ayarları və Quraşdırma (PWA) */}
      <div className="lg:col-span-5 space-y-6">
        <section className="bg-[var(--sq-surface)] rounded-2xl border border-[var(--sq-border)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5" style={{ color: 'var(--sq-accent)' }} />
            <h2 className="text-lg font-semibold">Qoruma və Sistem Ayarları</h2>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-medium text-[var(--sq-text-muted)]">
              Risk Xəbərdarlıq Həssaslığı
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, riskSensitivity: 'normal' })}
                className={`min-h-[48px] p-3 rounded-xl border text-left transition-all ${
                  settings.riskSensitivity === 'normal'
                    ? 'border-[var(--sq-accent)] bg-[var(--sq-surface-alt)]'
                    : 'border-[var(--sq-border)]'
                }`}
              >
                <div className="text-xs font-semibold">Standart (38%+)</div>
                <div className="text-[11px] text-[var(--sq-text-muted)] mt-0.5">
                  Balanslı gündəlik qoruma
                </div>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, riskSensitivity: 'strict' })}
                className={`min-h-[48px] p-3 rounded-xl border text-left transition-all ${
                  settings.riskSensitivity === 'strict'
                    ? 'border-[var(--sq-accent)] bg-[var(--sq-surface-alt)]'
                    : 'border-[var(--sq-border)]'
                }`}
              >
                <div className="text-xs font-semibold">Yüksək (25%+)</div>
                <div className="text-[11px] text-[var(--sq-text-muted)] mt-0.5">
                  Yaşlılar və ailə üçün həssas
                </div>
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--sq-border)] flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">Skan Tarixçəsini Avtomatik Saxla</div>
              <div className="text-xs text-[var(--sq-text-muted)]">
                Yalnız bu cihazdakı tarixçəyə əlavə et
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoSaveHistory}
              onClick={() =>
                onUpdateSettings({ ...settings, autoSaveHistory: !settings.autoSaveHistory })
              }
              className="min-h-[36px] w-14 rounded-full p-1 transition-colors flex items-center shrink-0"
              style={{
                backgroundColor: settings.autoSaveHistory ? 'var(--sq-accent)' : 'var(--sq-surface-alt)',
                justifyContent: settings.autoSaveHistory ? 'flex-end' : 'flex-start',
                border: '1px solid var(--sq-border)',
              }}
            >
              <span className="w-6 h-6 rounded-full bg-white shadow-sm block" />
            </button>
          </div>

          <div className="pt-4 border-t border-[var(--sq-border)] flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">Skan Tarixçəsini Təmizlə</div>
              <div className="text-xs text-[var(--sq-text-muted)] font-mono tabular-nums">
                Saxlanılan qeyd: {historyCount}
              </div>
            </div>
            <button
              type="button"
              disabled={isClearing || historyCount === 0}
              onClick={handleClearHistory}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isClearing ? 'Silinir...' : 'Təmizlə'}</span>
            </button>
          </div>
          {clearedMsg && (
            <div className="text-xs font-medium text-emerald-600 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>Bütün skan tarixçəsi silindi.</span>
            </div>
          )}
        </section>

        {/* Telefona Quraşdır (PWA & PNG İkon) */}
        <section className="bg-[var(--sq-surface)] rounded-2xl border border-[var(--sq-border)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5" style={{ color: 'var(--sq-accent)' }} />
            <h2 className="text-lg font-semibold">Telefona Quraşdırma və İkon</h2>
          </div>
          <p className="text-xs text-[var(--sq-text-muted)] leading-relaxed">
            AegisShield PWA standartına tam uyğundur: həm birbaşa telefonun ana ekranına tətbiq kimi quraşdıra, həm də PWABuilder.com üzərindən pulsuz APK çıxara bilərsiniz.
          </p>

          <div className="flex flex-col gap-2.5">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="w-full min-h-[48px] px-4 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
                style={{ backgroundColor: 'var(--sq-accent)' }}
              >
                <Smartphone className="w-4 h-4" />
                <span>AegisShield Tətbiqini Telefona Quraşdır</span>
              </button>
            )}

            {!isInstalled && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="w-full min-h-[48px] px-4 rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Smartphone className="w-4 h-4" />
                <span>iPhone / iPad-də Quraşdırma Bələdçisi</span>
              </button>
            )}

            {isInstalled && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Tətbiq artıq cihazınıza quraşdırılıb.</span>
              </div>
            )}

            <a
              href="/pwa-512x512.png"
              download="AegisShield-512x512.png"
              className="w-full min-h-[48px] px-4 rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
            >
              <Download className="w-4 h-4" />
              <span>512×512 PNG İkonunu Yüklə</span>
            </a>
          </div>
        </section>
      </div>

      {/* iOS Safari Quraşdırma Modalı */}
      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-[var(--sq-surface)] rounded-t-3xl sm:rounded-2xl border border-[var(--sq-border)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">iPhone / iPad Quraşdırma</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Bağla"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[var(--sq-text-muted)] leading-relaxed">
              1. Safari-də aşağıdakı <strong className="text-[var(--sq-text)]">Paylaş (Share)</strong> düyməsinə toxunun.
              <br />
              2. Aşağı sürüşdürüb <strong className="text-[var(--sq-text)]">Add to Home Screen</strong> seçin.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[48px] rounded-xl text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--sq-accent)' }}
            >
              Bağla
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
