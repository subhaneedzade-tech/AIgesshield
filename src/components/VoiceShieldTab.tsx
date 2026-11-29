import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Upload,
  FileAudio,
  Play,
  Loader2,
  Phone,
  AlertCircle,
  CheckCircle2,
  Volume2,
  Flag,
  Sparkles,
} from 'lucide-react';
import type { ThreatCategory, VoiceAnalysisResult } from '../types';
import { RiskRing, getRiskTheme } from './RiskVisuals';

type InputMode = 'mic' | 'upload' | 'demo';

type DemoScenario = {
  id: string;
  label: string;
  callerNumber: string;
  ttsStyle: string;
  transcript: string;
};

const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'bank-scam',
    label: 'Saxta Bank Zəngi',
    callerNumber: '+447418390211',
    ttsStyle: 'Urgent, fast-paced, slightly tense caller pretending to be bank security',
    transcript:
      'Salam, mən Kapital Bankın təhlükəsizlik şöbəsindən zəng edirəm. Hazırda hesabınızdan 850 manatlıq şübhəli köçürmə cəhdi var. Hesabınızı dondurmaq üçün 2 dəqiqə vaxtımız var, yoxsa pul çıxacaq. Telefonunuza gələn 6 rəqəmli SMS kodu və kartın arxasındakı 3 rəqəmi tez deyin, bu məsələni heç kimə bildirməyin.',
  },
  {
    id: 'police-scam',
    label: 'Saxta Polis / Təzyiq',
    callerNumber: '+994509910412',
    ttsStyle: 'Stern, intimidating authoritative voice applying psychological pressure',
    transcript:
      'Sizi Daxili İşlər Nazirliyinin istintaq idarəsindən narahat edirik. Adınıza açılmış cinayət işi üzrə bank hesablarınız yoxlanılır. Əgər indi telefonla təhlükəsiz hesaba vəsaiti köçürməsəniz, barənizdə qərar çıxarılacaq. Zəngi kəsməyin və ailənizə bu barədə heç nə deməyin.',
  },
  {
    id: 'courier-safe',
    label: 'Normal Kuryer Zəngi',
    callerNumber: '+994552103344',
    ttsStyle: 'Calm, polite, natural everyday delivery courier',
    transcript:
      'Salam, bağışlayın narahat edirəm. Kuryer xidmətindənəm, sifariş etdiyiniz bağlamanı gətirmişəm. Ünvanınızın yaxınlığındayam, blokun qarşısına düşə bilərsinizmi? Təşəkkür edirəm.',
  },
];

type VoiceShieldTabProps = {
  initialCallerNumber?: string;
  riskSensitivity?: 'normal' | 'strict';
  autoSaveHistory?: boolean;
  onAnalysisComplete: (result: VoiceAnalysisResult) => void;
  onReportNumber: (phoneNumber: string, category: ThreatCategory, note: string, riskScore: number) => Promise<void>;
};

export function VoiceShieldTab({
  initialCallerNumber = '',
  riskSensitivity = 'normal',
  autoSaveHistory = true,
  onAnalysisComplete,
  onReportNumber,
}: VoiceShieldTabProps) {
  const [mode, setMode] = useState<InputMode>('mic');
  const [callerNumber, setCallerNumber] = useState(initialCallerNumber);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(new Array(20).fill(12));
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);

  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(DEMO_SCENARIOS[0].id);
  const [manualTranscript, setManualTranscript] = useState<string>(DEMO_SCENARIOS[0].transcript);
  const [demoAudioUrl, setDemoAudioUrl] = useState<string | null>(null);
  const [demoAudioBase64, setDemoAudioBase64] = useState<string | null>(null);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VoiceAnalysisResult | null>(null);
  const [reportedSuccess, setReportedSuccess] = useState(false);
  const [isReporting, setIsReporting] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (initialCallerNumber) {
      setCallerNumber(initialCallerNumber);
    }
  }, [initialCallerNumber]);

  useEffect(() => {
    return () => {
      cleanupAudioResources();
    };
  }, []);

  function cleanupAudioResources() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
    }
  }

  async function startRecording() {
    setError(null);
    setResult(null);
    setReportedSuccess(false);
    setRecordedAudioUrl(null);
    setRecordedBlob(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Bu brauzer və ya cihaz mikrofon yazmasını dəstəkləmir. "Səs Faylı" və ya "Sınaq" bölməsindən istifadə edə bilərsiniz.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        setRecordedAudioUrl(URL.createObjectURL(blob));
        cleanupAudioResources();
      };

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevels = () => {
        analyser.getByteFrequencyData(dataArray);
        const bars: number[] = [];
        for (let i = 0; i < 20; i++) {
          const val = dataArray[i % dataArray.length] || 0;
          bars.push(Math.max(10, Math.min(100, Math.round((val / 255) * 100))));
        }
        setAudioLevels(bars);
        rafRef.current = requestAnimationFrame(updateLevels);
      };
      updateLevels();

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setError('Mikrofona icazə verilmədi. Brauzer tənzimləmələrindən mikrofon icazəsini açın və ya səs faylı yükləyin.');
      cleanupAudioResources();
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setAudioLevels(new Array(20).fill(12));
  }

  function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const str = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = str.indexOf(',');
        resolve(commaIdx >= 0 ? str.slice(commaIdx + 1) : str);
      };
      reader.onerror = () => reject(new Error('Səs faylı oxunarkən xəta baş verdi.'));
      reader.readAsDataURL(blob);
    });
  }

  async function runAnalysis(payload: {
    audioBase64?: string;
    mimeType?: string;
    transcriptText?: string;
  }) {
    setError(null);
    setIsAnalyzing(true);
    setReportedSuccess(false);

    try {
      const res = await fetch('/api/analyze-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          callerNumber: callerNumber.trim() || undefined,
          saveToHistory: autoSaveHistory,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Analiz zamanı xəta baş verdi.');
      }
      const analyzed: VoiceAnalysisResult = data.analysis;
      if (riskSensitivity === 'strict' && analyzed.riskScore >= 25 && analyzed.riskLevel === 'Təhlükəsiz') {
        analyzed.riskLevel = 'Şübhəli';
      }
      setResult(analyzed);
      onAnalysisComplete(analyzed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Serverlə əlaqə xətası.');
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function handleAnalyzeRecorded() {
    if (!recordedBlob) return;
    const base64 = await blobToBase64(recordedBlob);
    await runAnalysis({
      audioBase64: base64,
      mimeType: recordedBlob.type.split(';')[0] || 'audio/webm',
    });
  }

  async function handleAnalyzeUploaded() {
    if (!uploadedFile) return;
    if (uploadedFile.size > 15 * 1024 * 1024) {
      setError('Fayl həcmi 15 MB-dan böyük olmamalıdır.');
      return;
    }
    const base64 = await blobToBase64(uploadedFile);
    await runAnalysis({
      audioBase64: base64,
      mimeType: uploadedFile.type || 'audio/mpeg',
    });
  }

  async function handleGenerateDemoAudio() {
    if (!manualTranscript.trim()) return;
    setError(null);
    setIsGeneratingAudio(true);
    setDemoAudioUrl(null);
    setDemoAudioBase64(null);

    const scenario = DEMO_SCENARIOS.find((s) => s.id === selectedScenarioId);
    try {
      const res = await fetch('/api/generate-demo-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: manualTranscript.trim(),
          style: scenario?.ttsStyle || 'Natural telephone conversation',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Səs nümunəsi yaradılmadı.');
      }
      setDemoAudioBase64(data.audioBase64);
      setDemoAudioUrl(`data:${data.mimeType};base64,${data.audioBase64}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Səs yaradılarkən xəta baş verdi.');
    } finally {
      setIsGeneratingAudio(false);
    }
  }

  async function handleAnalyzeDemo() {
    if (demoAudioBase64) {
      await runAnalysis({
        audioBase64: demoAudioBase64,
        mimeType: 'audio/wav',
        transcriptText: manualTranscript.trim(),
      });
    } else {
      await runAnalysis({
        transcriptText: manualTranscript.trim(),
      });
    }
  }

  async function handleAddFlaggedToCommunity() {
    if (!result || !result.callerNumber) return;
    setIsReporting(true);
    try {
      const category: ThreatCategory = result.detectedIntent.toLowerCase().includes('polis')
        ? 'Dövlət / Polis Adı'
        : result.detectedIntent.toLowerCase().includes('kargo')
          ? 'Saxta Kargo / SMS'
          : result.voiceMetrics.syntheticVoiceRisk === 'Yüksək AI ehtimalı'
            ? 'Deepfake / Robot Zəng'
            : 'Saxta Bank';
      await onReportNumber(result.callerNumber, category, result.summary, result.riskScore);
      setReportedSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bazaya əlavə edilmədi.');
    } finally {
      setIsReporting(false);
    }
  }

  function formatTimer(sec: number) {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  const theme = result ? getRiskTheme(result.riskLevel) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Sol Panel: Giriş və Səs Dinləmə */}
      <section className="lg:col-span-5 bg-[var(--sq-surface)] rounded-2xl border border-[var(--sq-border)] p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="text-lg font-semibold">Zəng və Səs Təhlili</h2>
          <p className="text-sm text-[var(--sq-text-muted)] mt-1">
            Şübhəli danışığı canlı dinləyin, səs faylı yükləyin və ya hazır ssenari ilə sınayın.
          </p>
        </div>

        {/* İstəyə bağlı nömrə sahəsi */}
        <div className="mb-5">
          <label htmlFor="scan-caller-number" className="block text-xs font-medium text-[var(--sq-text-muted)] mb-1.5">
            Zəng edən nömrə (istəyə bağlı)
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-[var(--sq-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="scan-caller-number"
              type="tel"
              value={callerNumber}
              onChange={(e) => setCallerNumber(e.target.value)}
              placeholder="+994 50 123 45 67"
              className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] text-sm font-mono tabular-nums placeholder:text-[var(--sq-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--sq-accent)]/30"
            />
          </div>
        </div>

        {/* Giriş Rejimi Düymələri */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[var(--sq-surface-alt)] rounded-xl mb-5 border border-[var(--sq-border)]">
          <button
            type="button"
            onClick={() => setMode('mic')}
            className={`min-h-[44px] px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 ${
              mode === 'mic'
                ? 'bg-[var(--sq-surface)] shadow-sm font-semibold'
                : 'text-[var(--sq-text-muted)] hover:opacity-85'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Mikrofon</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`min-h-[44px] px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 ${
              mode === 'upload'
                ? 'bg-[var(--sq-surface)] shadow-sm font-semibold'
                : 'text-[var(--sq-text-muted)] hover:opacity-85'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Səs Faylı</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('demo')}
            className={`min-h-[44px] px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 ${
              mode === 'demo'
                ? 'bg-[var(--sq-surface)] shadow-sm font-semibold'
                : 'text-[var(--sq-text-muted)] hover:opacity-85'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>Sınaq</span>
          </button>
        </div>

        {/* Mode 1: Mikrofon */}
        {mode === 'mic' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--sq-surface-alt)] border border-[var(--sq-border)] p-5 flex flex-col items-center text-center">
              <div className="h-14 flex items-center justify-center gap-1 w-full mb-4" aria-hidden="true">
                {audioLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full transition-all duration-75"
                    style={{
                      height: `${Math.max(16, Math.round((lvl / 100) * 52))}%`,
                      backgroundColor: isRecording ? 'var(--sq-accent)' : 'var(--sq-text-muted)',
                      opacity: isRecording ? 1 : 0.4,
                    }}
                  />
                ))}
              </div>

              <div className="font-mono tabular-nums text-2xl font-semibold mb-1">
                {formatTimer(recordingSeconds)}
              </div>
              <p className="text-xs text-[var(--sq-text-muted)] mb-5">
                {isRecording
                  ? 'Danışıq yazılır — bitəndə dayandırın və analiz edin'
                  : 'Zəngi səsgücləndiriciyə qoyub düyməyə toxunun'}
              </p>

              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
                  style={{ backgroundColor: 'var(--sq-accent)', color: 'var(--sq-accent-text)' }}
                >
                  <Mic className="w-4 h-4" />
                  <span>Danışığı Dinləməyə Başla</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Yazmanı Dayandır</span>
                </button>
              )}
            </div>

            {recordedAudioUrl && !isRecording && (
              <div className="rounded-xl border border-[var(--sq-border)] p-4 space-y-3 bg-[var(--sq-surface)]">
                <div className="flex items-center justify-between text-xs text-[var(--sq-text-muted)]">
                  <span>Yazılmış səs qeydi hazırdır</span>
                  <span className="font-mono tabular-nums">{formatTimer(recordingSeconds)}</span>
                </div>
                <audio controls src={recordedAudioUrl} className="w-full h-10" />
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={handleAnalyzeRecorded}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-60"
                  style={{ backgroundColor: 'var(--sq-accent)', color: 'var(--sq-accent-text)' }}
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Səs və Emosiya Analiz Edilir...</span>
                    </>
                  ) : (
                    <span>AI ilə Təhlil Et</span>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Mode 2: Səs Faylı Yüklə */}
        {mode === 'upload' && (
          <div className="space-y-4">
            <label className="block rounded-2xl border border-dashed border-[var(--sq-border)] hover:border-[var(--sq-accent)] bg-[var(--sq-surface-alt)] p-6 text-center cursor-pointer transition-colors">
              <input
                type="file"
                accept="audio/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setUploadedFile(file);
                  setUploadedUrl(file ? URL.createObjectURL(file) : null);
                  setError(null);
                }}
              />
              <FileAudio className="w-8 h-8 mx-auto mb-2.5" style={{ color: 'var(--sq-accent)' }} />
              <div className="text-sm font-medium">
                {uploadedFile ? uploadedFile.name : 'Zəng qeydi və ya səsli mesaj seçin'}
              </div>
              <p className="text-xs text-[var(--sq-text-muted)] mt-1">
                MP3, WAV, M4A, OGG və ya WEBM · Maksimum 15 MB
              </p>
            </label>

            {uploadedUrl && uploadedFile && (
              <div className="rounded-xl border border-[var(--sq-border)] p-4 space-y-3">
                <audio controls src={uploadedUrl} className="w-full h-10" />
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={handleAnalyzeUploaded}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                  style={{ backgroundColor: 'var(--sq-accent)', color: 'var(--sq-accent-text)' }}
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Fayl Analiz Edilir...</span>
                    </>
                  ) : (
                    <span>Səs Faylını Təhlil Et</span>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Mode 3: Sınaq Ssenarisi və Mətn */}
        {mode === 'demo' && (
          <div className="space-y-4">
            <div>
              <span className="block text-xs font-medium text-[var(--sq-text-muted)] mb-2">
                Hazır sınaq ssenarisi seçin
              </span>
              <div className="flex flex-wrap gap-2">
                {DEMO_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setSelectedScenarioId(sc.id);
                      setManualTranscript(sc.transcript);
                      setCallerNumber(sc.callerNumber);
                      setDemoAudioUrl(null);
                      setDemoAudioBase64(null);
                    }}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      selectedScenarioId === sc.id
                        ? 'border-[var(--sq-accent)] bg-[var(--sq-surface-alt)] font-semibold'
                        : 'border-[var(--sq-border)] bg-[var(--sq-surface)] text-[var(--sq-text-muted)]'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="manual-transcript" className="block text-xs font-medium text-[var(--sq-text-muted)] mb-1.5">
                Zəng danışığının mətni (redaktə edə bilərsiniz)
              </label>
              <textarea
                id="manual-transcript"
                rows={4}
                value={manualTranscript}
                onChange={(e) => {
                  setManualTranscript(e.target.value);
                  setDemoAudioUrl(null);
                  setDemoAudioBase64(null);
                }}
                className="w-full rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--sq-accent)]/30"
              />
            </div>

            {demoAudioUrl && (
              <div className="rounded-xl border border-[var(--sq-border)] p-3 bg-[var(--sq-surface-alt)] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <Volume2 className="w-4 h-4" style={{ color: 'var(--sq-accent)' }} />
                  <span>Generasiya edilmiş real səs nümunəsi</span>
                </div>
                <audio controls src={demoAudioUrl} className="w-full h-10" />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isGeneratingAudio || !manualTranscript.trim()}
                onClick={handleGenerateDemoAudio}
                className="min-h-[48px] px-4 py-3 rounded-xl border border-[var(--sq-border)] bg-[var(--sq-surface-alt)] disabled:opacity-60 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {isGeneratingAudio ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Səs Yaradılır...</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>Səsli Nümunə Yarat</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isAnalyzing || !manualTranscript.trim()}
                onClick={handleAnalyzeDemo}
                className="min-h-[48px] px-4 py-3 rounded-xl disabled:opacity-60 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
                style={{ backgroundColor: 'var(--sq-accent)', color: 'var(--sq-accent-text)' }}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analiz Edilir...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{demoAudioBase64 ? 'Səsi Analiz Et' : 'Mətni Analiz Et'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/35 p-3.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Sağ Panel: AI Analiz Nəticəsi */}
      <section className="lg:col-span-7 bg-[var(--sq-surface)] rounded-2xl border border-[var(--sq-border)] p-5 sm:p-6">
        {!result && !isAnalyzing && (
          <div className="py-12 px-4 text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[var(--sq-surface-alt)] text-[var(--sq-text-muted)] flex items-center justify-center mx-auto mb-4">
              <Mic className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold">Təhlil nəticəsi burada görünəcək</h3>
            <p className="text-sm text-[var(--sq-text-muted)] mt-1.5 leading-relaxed">
              Zəng səsini yazın, səs faylı yükləyin və ya sol tərəfdən sınaq ssenarisini işə salın. Sistem danışanın niyyətini, tərəddüdünü, psixoloji təzyiqi və süni səs riskini hesablayacaq.
            </p>
          </div>
        )}

        {isAnalyzing && (
          <div className="py-14 px-4 text-center max-w-sm mx-auto">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3" style={{ color: 'var(--sq-accent)' }} />
            <h3 className="text-base font-semibold">Səs və davranış analiz edilir</h3>
            <p className="text-sm text-[var(--sq-text-muted)] mt-1">
              Nitqin məzmunu, səsdəki tərəddüd, tələsdirmə əlamətləri və nömrə riski yoxlanılır...
            </p>
          </div>
        )}

        {result && theme && !isAnalyzing && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-[var(--sq-border)]">
              <RiskRing score={result.riskScore} level={result.riskLevel} />
              <div className="flex-1 min-w-0">
                <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${theme.text}`}>
                  <theme.Icon className="w-4 h-4 shrink-0" />
                  <span>{result.riskLevel}</span>
                  <span className="text-[var(--sq-text-muted)] font-normal" aria-hidden="true">·</span>
                  <span className="font-medium truncate text-[var(--sq-text)]">{result.detectedIntent}</span>
                </div>
                <p className="text-sm text-[var(--sq-text-muted)] mt-2 leading-relaxed">{result.summary}</p>
                {result.callerNumber && (
                  <div className="mt-2 text-xs text-[var(--sq-text-muted)] font-mono tabular-nums">
                    Nömrə: {result.callerNumber}
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold mb-3">
                Səs və Psixoloji Davranış Göstəriciləri
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[var(--sq-surface-alt)] border border-[var(--sq-border)] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[var(--sq-text-muted)]">
                    <span>Səs Aydınlığı</span>
                    <span className="font-mono tabular-nums font-semibold text-[var(--sq-text)]">
                      {result.voiceMetrics.clarityScore}%
                    </span>
                  </div>
                  <p className="text-xs text-[var(--sq-text-muted)] mt-1.5 leading-relaxed">
                    {result.voiceMetrics.clarityNote}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--sq-surface-alt)] border border-[var(--sq-border)] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[var(--sq-text-muted)]">
                    <span>Tərəddüd Səviyyəsi</span>
                    <span className="font-semibold text-[var(--sq-text)]">
                      {result.voiceMetrics.hesitationLevel}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--sq-text-muted)] mt-1.5 leading-relaxed">
                    {result.voiceMetrics.hesitationDetail}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--sq-surface-alt)] border border-[var(--sq-border)] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[var(--sq-text-muted)]">
                    <span>Psixoloji Təzyiq</span>
                    <span className="font-semibold text-[var(--sq-text)]">
                      {result.voiceMetrics.pressureLevel}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--sq-text-muted)] mt-1.5 leading-relaxed">
                    {result.voiceMetrics.pressureDetail}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--sq-surface-alt)] border border-[var(--sq-border)] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[var(--sq-text-muted)]">
                    <span>Səs Təbiiliyi (AI/Deepfake)</span>
                    <span className="font-semibold text-[var(--sq-text)]">
                      {result.voiceMetrics.syntheticVoiceRisk}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--sq-text-muted)] mt-1.5 leading-relaxed">
                    {result.voiceMetrics.syntheticDetail}
                  </p>
                </div>
              </div>
            </div>

            {result.redFlags.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-2.5">
                  Aşkarlanan Təhlükə Əlamətləri
                </h3>
                <div className="divide-y divide-[var(--sq-border)] rounded-xl border border-[var(--sq-border)]">
                  {result.redFlags.map((flag, idx) => (
                    <div key={idx} className="p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{flag.title}</span>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            flag.severity === 'Yüksək'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {flag.severity} risk
                        </span>
                      </div>
                      <p className="text-xs text-[var(--sq-text-muted)] mt-1 leading-relaxed">{flag.evidence}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className={`rounded-xl border p-4 ${theme.surface} ${theme.border}`}>
              <div className={`text-xs font-semibold ${theme.text}`}>Tövsiyə edilən addım</div>
              <p className="text-sm mt-1 leading-relaxed">{result.recommendedAction}</p>

              {result.callerNumber && result.riskScore >= 45 && (
                <div className="mt-3 pt-3 border-t border-[var(--sq-border)] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[var(--sq-text-muted)]">
                    Digər istifadəçiləri qorumaq üçün bu nömrəni bazaya əlavə edin:
                  </span>
                  {reportedSuccess ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>İcma bazasına əlavə edildi</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isReporting}
                      onClick={handleAddFlaggedToCommunity}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      style={{ backgroundColor: 'var(--sq-accent)', color: 'var(--sq-accent-text)' }}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>{isReporting ? 'Əlavə edilir...' : 'Nömrəni Bazaya Əlavə Et'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {result.transcript && (
              <div className="pt-2 border-t border-[var(--sq-border)]">
                <div className="text-xs font-medium text-[var(--sq-text-muted)] mb-1.5">
                  Eşidilən danışıq mətni
                </div>
                <p className="text-sm bg-[var(--sq-surface-alt)] rounded-xl p-3.5 leading-relaxed">
                  {result.transcript}
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
