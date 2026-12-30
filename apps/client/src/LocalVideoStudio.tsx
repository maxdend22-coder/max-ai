import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, Download, ExternalLink, Film, Gauge, HardDrive, Loader2, Play, ShieldCheck, Square, Zap } from 'lucide-react';

const MODEL_ID = 'Wan-AI/Wan2.1-T2V-1.3B-Diffusers';
const MODEL_SIZE_GB = 6.7;

type Profile = 'quick' | 'balanced' | 'quality';
type Phase = 'idle' | 'checking' | 'unsupported' | 'compatible' | 'loading' | 'ready' | 'generating' | 'done' | 'error';

type DeviceReport = {
  platform: string;
  cores: number;
  memoryGb?: number;
  freeStorageGb?: number;
  gpuFeatures: string[];
  gpuName: string;
  dtype: 'float16' | 'float32';
  storageWarning?: string;
};

type DiffusersModule = {
  WanPipeline: {
    checkAvailability: (model: string) => Promise<{ ok: boolean; reason?: string }>;
    from_pretrained: (model: string, options: Record<string, unknown>) => Promise<any>;
  };
  Generator: new () => { manual_seed(seed: number): unknown };
  export_to_video: (frames: unknown[], path?: string, fps?: number) => Promise<Blob>;
};

type Props = {
  title: string;
  setTitle: (value: string) => void;
  prompt: string;
  setPrompt: (value: string) => void;
  videoStyle: string;
  setVideoStyle: (value: string) => void;
  onAuthorize: () => Promise<{ attemptId: string }>;
  onComplete: (attemptId: string) => Promise<unknown>;
  onCancel: (attemptId: string) => Promise<unknown>;
  t: (key: string) => string;
};

const profiles: Record<Profile, { frames: number; seconds: number; label: string }> = {
  quick: { frames: 33, seconds: 2, label: 'Quick' },
  balanced: { frames: 49, seconds: 3, label: 'Balanced' },
  quality: { frames: 81, seconds: 5, label: 'Quality' },
};

const styleDescriptions: Record<string, string> = {
  cinematic: 'cinematic composition, dramatic lighting, smooth camera movement, realistic details',
  documentary: 'documentary cinematography, natural lighting, realistic movement, authentic atmosphere',
  animation: 'high-quality animated film, expressive movement, polished animation, coherent character design',
  commercial: 'premium commercial film, clean art direction, polished product cinematography',
  minimal: 'minimalist visual composition, controlled camera movement, refined lighting, clean background',
};

function formatGb(value?: number) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(1)} GB` : '—';
}

export default function LocalVideoStudio({
  title, setTitle, prompt, setPrompt, videoStyle, setVideoStyle,
  onAuthorize, onComplete, onCancel, t,
}: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [deviceReport, setDeviceReport] = useState<DeviceReport | null>(null);
  const [profile, setProfile] = useState<Profile>('balanced');
  const [statusText, setStatusText] = useState('');
  const [progress, setProgress] = useState(0);
  const [errorText, setErrorText] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoName, setVideoName] = useState('');
  const [pendingBilling, setPendingBilling] = useState(false);
  const pipeRef = useRef<any>(null);
  const moduleRef = useRef<DiffusersModule | null>(null);
  const loadAbortRef = useRef<AbortController | null>(null);
  const runAbortRef = useRef<AbortController | null>(null);
  const attemptRef = useRef('');
  const videoUrlRef = useRef('');
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    videoUrlRef.current = videoUrl;
  }, [videoUrl]);

  useEffect(() => () => {
    loadAbortRef.current?.abort();
    runAbortRef.current?.abort();
    if (attemptRef.current) void onCancelRef.current(attemptRef.current).catch(() => undefined);
    if (pipeRef.current) void pipeRef.current.dispose().catch(() => undefined);
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
  }, []);

  function recommendProfile(memoryGb?: number, cores = 8): Profile {
    if ((memoryGb && memoryGb <= 4) || cores <= 4) return 'quick';
    if ((memoryGb && memoryGb >= 8) && cores >= 8) return 'quality';
    return 'balanced';
  }

  async function checkDevice() {
    setPhase('checking');
    setErrorText('');
    setStatusText(t('Checking WebGPU and local video support'));
    try {
      if (!window.isSecureContext) {
        throw new Error(t('Local generation requires HTTPS'));
      }
      const gpu = (navigator as any).gpu;
      if (!gpu || typeof gpu.requestAdapter !== 'function') {
        throw new Error(t('This browser does not expose WebGPU'));
      }
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw new Error(t('No compatible GPU adapter was found'));

      const encoder = (window as any).VideoEncoder;
      if (!encoder || typeof encoder.isConfigSupported !== 'function') {
        throw new Error(t('This browser cannot encode the local MP4 result'));
      }
      const codecs = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.640033'];
      let mp4Supported = false;
      for (const codec of codecs) {
        try {
          const result = await encoder.isConfigSupported({
            codec, width: 832, height: 480, bitrate: 4_000_000, framerate: 16,
          });
          if (result?.supported) { mp4Supported = true; break; }
        } catch { /* try the next H.264 profile */ }
      }
      if (!mp4Supported) throw new Error(t('No supported H264 encoder was found'));

      setStatusText(t('Checking whether this device can run Wan 2.1'));
      const library = await import('@huggingface/diffusers') as unknown as DiffusersModule;
      const availability = await library.WanPipeline.checkAvailability(MODEL_ID);
      if (!availability.ok) throw new Error(availability.reason || t('This device cannot run the local video model'));

      const storage = await navigator.storage?.estimate?.().catch(() => undefined);
      const quota = Number(storage?.quota || 0);
      const usage = Number(storage?.usage || 0);
      const freeStorageGb = quota > 0 ? Math.max(0, quota - usage) / (1024 ** 3) : undefined;
      const memoryGb = Number((navigator as any).deviceMemory) || undefined;
      const cores = Number(navigator.hardwareConcurrency) || 8;
      const shaderF16 = adapter.features?.has?.('shader-f16') === true;
      const gpuInfo = adapter.info || {};
      const gpuName = String(gpuInfo.description || [gpuInfo.vendor, gpuInfo.architecture].filter(Boolean).join(' ') || '').trim();
      const report: DeviceReport = {
        platform: navigator.platform || t('Current device'),
        cores,
        memoryGb,
        freeStorageGb,
        gpuFeatures: Array.from(adapter.features || []).map(String),
        gpuName: gpuName || t('GPU detected through WebGPU'),
        dtype: shaderF16 ? 'float16' : 'float32',
        storageWarning: freeStorageGb !== undefined && freeStorageGb < 7.5
          ? t('Browser storage may be insufficient for the 6.7 GB model')
          : undefined,
      };
      setDeviceReport(report);
      setProfile(recommendProfile(memoryGb, cores));
      moduleRef.current = library;
      setPhase('compatible');
      setStatusText(t('This device passed the initial WebGPU check'));
    } catch (error: any) {
      setPhase('unsupported');
      setErrorText(error?.message || t('Local video is not available on this device'));
      setStatusText(t('Local generation is not available in this browser'));
    }
  }

  async function loadModel() {
    if (!window.confirm(t('Confirm model download consent'))) return;
    if (!moduleRef.current) {
      await checkDevice();
      if (!moduleRef.current) return;
    }
    const library = moduleRef.current;
    const controller = new AbortController();
    loadAbortRef.current = controller;
    setPhase('loading');
    setProgress(0);
    setErrorText('');
    setStatusText(t('Loading the Wan 2.1 model'));
    try {
      const options: Record<string, unknown> = {
        progress_callback: (event: any) => {
          if (event?.phase === 'download' && Number(event.total) > 0) {
            const percent = Math.round((Number(event.loaded || 0) / Number(event.total)) * 100);
            setProgress(Math.min(99, Math.max(0, percent)));
            setStatusText(`${t('Downloading model')}: ${percent}%`);
          } else if (event?.component) {
            setStatusText(`${t('Loading model component')}: ${event.component}`);
          }
        },
        signal: controller.signal,
        device_map: 'cpu',
      };
      if (deviceReport?.dtype === 'float16') options.dtype = 'float16';
      const pipe = await library.WanPipeline.from_pretrained(MODEL_ID, options);
      pipe.enable_model_cpu_offload();
      pipeRef.current = pipe;
      setProgress(100);
      setPhase('ready');
      setStatusText(t('The local model is ready on this device'));
    } catch (error: any) {
      if (error?.name === 'AbortError') {
        setPhase('compatible');
        setStatusText(t('Model download cancelled'));
      } else {
        setPhase('error');
        setErrorText(error?.message || t('Could not load the local model'));
      }
    } finally {
      loadAbortRef.current = null;
    }
  }

  async function generateVideo() {
    if (!pipeRef.current || !moduleRef.current || !prompt.trim()) return;
    const controller = new AbortController();
    runAbortRef.current = controller;
    let attemptId = '';
    setPhase('generating');
    setProgress(0);
    setErrorText('');
    setPendingBilling(false);
    setStatusText(t('Authorizing local task'));
    try {
      const authorization = await onAuthorize();
      attemptId = authorization.attemptId;
      attemptRef.current = attemptId;
      const selected = profiles[profile];
      const promptText = [
        title.trim() ? `Project title: ${title.trim()}.` : '',
        prompt.trim(),
        styleDescriptions[videoStyle] || styleDescriptions.cinematic,
        'One continuous coherent shot. Consistent subject identity, natural motion, physically plausible movement, no cuts, no subtitles, no watermarks.',
      ].filter(Boolean).join('\n');
      const { Generator, export_to_video } = moduleRef.current;
      setStatusText(t('Generating on this device'));
      const result = await pipeRef.current({
        prompt: promptText,
        height: 480,
        width: 832,
        num_frames: selected.frames,
        num_inference_steps: 30,
        guidance_scale: 5,
        generator: new Generator().manual_seed(Math.floor(Math.random() * 2_147_483_647)),
        signal: controller.signal,
        progress_callback: (stage: string, step?: number, total?: number) => {
          if (stage === 'denoise' && typeof step === 'number' && typeof total === 'number' && total > 0) {
            const percent = Math.round((step / total) * 90);
            setProgress(percent);
            setStatusText(`${t('Generating on this device')}: ${step}/${total}`);
          } else {
            setStatusText(`${t('Processing video stage')}: ${stage}`);
          }
        },
      });
      setStatusText(t('Encoding MP4 on this device'));
      const blob = await export_to_video(result.frames[0], undefined, 16);
      const nextUrl = URL.createObjectURL(blob);
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = nextUrl;
      setVideoUrl(nextUrl);
      setVideoName(`${(title.trim() || 'max-ai-video').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60)}.mp4`);
      setProgress(100);
      try {
        await onComplete(attemptId);
        attemptRef.current = '';
        setPendingBilling(false);
        setPhase('done');
        setStatusText(t('Video generated and trial usage recorded'));
      } catch (error: any) {
        setPendingBilling(true);
        setPhase('done');
        setErrorText(error?.message || t('Video is ready but usage confirmation failed'));
        setStatusText(t('Video ready; reconnect to confirm usage'));
      }
    } catch (error: any) {
      if (attemptId) {
        await onCancel(attemptId).catch(() => undefined);
        attemptRef.current = '';
      }
      if (error?.name === 'AbortError') {
        setPhase('ready');
        setStatusText(t('Video generation cancelled'));
      } else {
        setPhase('error');
        setErrorText(error?.message || t('Local video generation failed'));
        setStatusText(t('Local video generation failed'));
      }
    } finally {
      runAbortRef.current = null;
    }
  }

  async function retryUsageConfirmation() {
    const attemptId = attemptRef.current;
    if (!attemptId) return;
    setErrorText('');
    try {
      await onComplete(attemptId);
      attemptRef.current = '';
      setPendingBilling(false);
      setStatusText(t('Video generated and trial usage recorded'));
    } catch (error: any) {
      setErrorText(error?.message || t('Video is ready but usage confirmation failed'));
    }
  }

  function cancelCurrentTask() {
    if (phase === 'loading') loadAbortRef.current?.abort();
    else if (phase === 'generating') runAbortRef.current?.abort();
  }

  function downloadVideo() {
    if (!videoUrl) return;
    const anchor = document.createElement('a');
    anchor.href = videoUrl;
    anchor.download = videoName || 'max-ai-video.mp4';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  const isBusy = phase === 'checking' || phase === 'loading' || phase === 'generating';

  return (
    <section className="panel create-panel local-video-studio">
      <div className="panel-heading">
        <div className="icon-tile"><Film size={20} /></div>
        <div>
          <b>{t('Local video generator').toUpperCase()}</b>
          <small>{t('Generate with your own device GPU')}</small>
        </div>
      </div>

      <div className="local-engine-note">
        <b>{t('Runs on your device')}:</b> {t('Local video privacy explanation')}
      </div>

      <label>{t('Project title')}
        <input maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('Example: Ocean documentary')} />
      </label>
      <label>{t('Visual style')}
        <select value={videoStyle} onChange={(event) => setVideoStyle(event.target.value)}>
          <option value="cinematic">{t('Cinematic')}</option>
          <option value="documentary">{t('Documentary')}</option>
          <option value="animation">{t('Animation')}</option>
          <option value="commercial">{t('Commercial')}</option>
          <option value="minimal">{t('Minimalist')}</option>
        </select>
      </label>
      <label>{t('Describe the video')}
        <textarea required maxLength={2600} rows={6} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={t('Describe the scene, action, camera and atmosphere')} />
      </label>

      <div className="local-engine-note">
        <b>{t('Local model')}:</b> Wan 2.1 1.3B · 6.7 GB · Apache 2.0. {t('No ComfyUI, local agent or AI API key is required.')}
        <br />
        {t('The model is downloaded from Hugging Face with your consent; prompts and generated frames stay in this browser.')}
      </div>
      <p className="tiny warning">{t('WebGPU check is preliminary')}</p>

      <div className="local-video-device">
        <div><Cpu size={16} /><span>{deviceReport ? deviceReport.platform : t('Device not checked')}</span></div>
        {deviceReport && <div><Gauge size={16} /><span>{deviceReport.cores} {t('CPU threads')}{deviceReport.memoryGb ? ` · ${deviceReport.memoryGb} GB RAM (approx.)` : ''}</span></div>}
        {deviceReport && <div><HardDrive size={16} /><span>{t('Estimated browser space')}: {formatGb(deviceReport.freeStorageGb)}</span></div>}
        {deviceReport && <div><Zap size={16} /><span>{deviceReport.gpuName} · WebGPU · {deviceReport.dtype}</span></div>}
      </div>

      {deviceReport?.storageWarning && <p className="tiny warning">{deviceReport.storageWarning}</p>}
      {statusText && <p className="tiny muted">{statusText}</p>}
      {isBusy && (
        <div className="local-video-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <span style={{ width: `${progress}%` }} />
        </div>
      )}
      {errorText && <p className="tiny error">{errorText}</p>}

      {phase === 'idle' && (
        <button type="button" className="secondary" onClick={checkDevice} disabled={!prompt.trim()}>
          <Cpu size={16} /> {t('Check this device')}
        </button>
      )}
      {phase === 'checking' && <button type="button" className="secondary" disabled><Loader2 size={16} /> {t('Checking compatibility')}</button>}
      {phase === 'compatible' && (
        <div className="local-video-actions">
          <p className="tiny muted">{t('The first download is approximately 6.7 GB and is cached by the browser for later visits.')}</p>
          <button type="button" className="primary" onClick={loadModel}>
            <Download size={16} /> {t('Download model to this device (6.7 GB)')}
          </button>
        </div>
      )}
      {phase === 'loading' && (
        <button type="button" className="secondary" onClick={cancelCurrentTask}>
          <Square size={15} /> {t('Cancel model download')}
        </button>
      )}
      {phase === 'ready' && (
        <div className="local-video-actions">
          <label>{t('Clip length / device profile')}
            <select value={profile} onChange={(event) => setProfile(event.target.value as Profile)}>
              <option value="quick">{t('Quick')} · 2 {t('seconds')}</option>
              <option value="balanced">{t('Balanced')} · 3 {t('seconds')}</option>
              <option value="quality">{t('High detail')} · 5 {t('seconds')}</option>
            </select>
          </label>
          <p className="tiny muted">{t('Local video render time note')}</p>
          <p className="tiny muted">{t('The commercial-use base model runs without the non-commercial CausVid speed adapter. This keeps the model license compatible with a paid product, but takes more steps and time.')}</p>
          <button type="button" className="primary" onClick={generateVideo} disabled={!prompt.trim()}>
            <Play size={17} /> {t('Generate on this device')}
          </button>
        </div>
      )}
      {phase === 'generating' && (
        <button type="button" className="secondary" onClick={cancelCurrentTask}>
          <Square size={15} /> {t('Cancel generation')}
        </button>
      )}
      {phase === 'unsupported' && (
        <div className="local-engine-note warning">
          <b>{t('This device cannot generate locally with the current browser')}</b>
          <p>{t('Use a current WebGPU browser and a compatible GPU, or open the optional external generator below.')}</p>
          <p><b>{t('External video privacy notice')}</b> {t('External video privacy explanation')}</p>
          <p><a href="https://www.imastudio.com/pt/protocol/privacy" target="_blank" rel="noopener noreferrer">{t('IMA privacy policy link')}</a></p>
          <a href="https://www.imastudio.com/ai-video-generator" target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> {t('Open external IMA video generator')}</a>
        </div>
      )}
      {phase === 'error' && (
        <div className="local-engine-note warning">
          <b>{t('Local generation failed')}</b>
          <p>{t('The external IMA fallback is a separate third-party service. If you send a prompt or upload media there, it leaves this device and is handled under IMA privacy terms. Do not send sensitive information.')}</p>
          <p><a href="https://www.imastudio.com/pt/protocol/privacy" target="_blank" rel="noopener noreferrer">{t('IMA privacy policy link')}</a></p>
          <div className="local-video-actions">
            <button type="button" className="secondary" onClick={checkDevice}>{t('Check compatibility again')}</button>
            <a href="https://www.imastudio.com/ai-video-generator" target="_blank" rel="noopener noreferrer" className="tiny"><ExternalLink size={14} /> {t('Open external IMA video generator')}</a>
          </div>
        </div>
      )}
      {videoUrl && (
        <div className="local-video-result">
          <h3><CheckCircle2 size={17} /> {t('Video generated on this device')}</h3>
          <video src={videoUrl} controls playsInline preload="metadata" />
          <button type="button" className="primary" onClick={downloadVideo}><Download size={16} /> {t('Download MP4')}</button>
          {pendingBilling && <button type="button" className="secondary" onClick={retryUsageConfirmation}>{t('Retry usage confirmation')}</button>}
        </div>
      )}

      <div className="local-engine-note warning">
        <b><ShieldCheck size={15} /> {t('Privacy and resource notice')}:</b> {t('This generation uses the device GPU and may heat the device, consume battery and memory. Keep the browser open. Stop if the device becomes hot. The video is not uploaded to MAX AI. The account API only checks plan access and records successful completion.')}
      </div>
    </section>
  );
}
