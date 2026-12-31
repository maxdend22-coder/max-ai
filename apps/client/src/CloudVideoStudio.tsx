import { useState } from 'react';
import { AlertCircle, Film, Loader2, Sparkles } from 'lucide-react';

type GeneratedVideo = {
  projectId: string;
  title: string;
  status: string;
  videoUrl: string;
  resolution?: string;
  provider?: string;
  targetDurationSeconds: number;
};

type Props = {
  title: string;
  setTitle: (value: string) => void;
  prompt: string;
  setPrompt: (value: string) => void;
  videoStyle: string;
  setVideoStyle: (value: string) => void;
  onGenerate: (input: { title: string; prompt: string; style: string; targetDurationSeconds: number; aspectRatio: string }) => Promise<GeneratedVideo>;
  enabled: boolean;
  t: (key: string) => string;
};

export default function CloudVideoStudio({ title, setTitle, prompt, setPrompt, videoStyle, setVideoStyle, onGenerate, enabled, t }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [video, setVideo] = useState<GeneratedVideo | null>(null);
  const [aspectRatio, setAspectRatio] = useState('16:9');

  async function generate() {
    if (busy || !enabled || prompt.trim().length < 8) return;
    setBusy(true);
    setError('');
    setVideo(null);
    try {
      const result = await onGenerate({
        title: title.trim() || 'Meu vídeo',
        prompt: prompt.trim(),
        style: videoStyle,
        targetDurationSeconds: 2,
        aspectRatio,
      });
      setVideo(result);
    } catch (cause: any) {
      setError(cause?.message || 'Não foi possível gerar o vídeo pela nuvem.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel video-studio">
      <div className="panel-heading">
        <div className="icon-tile"><Film size={20} /></div>
        <div><b>{t('Estúdio de vídeos na nuvem').toUpperCase()}</b><small>{t('A Tavunor AI processa a geração em servidores online.')}</small></div>
      </div>
      <label>{t('Nome do vídeo')}<input maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('Ex.: Campanha de lançamento')} /></label>
      <label>{t('Descreva o vídeo que deseja criar')}<textarea rows={5} maxLength={8000} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={t('Descreva a cena, personagens, ação, ambiente, iluminação e movimento de câmera...')} /></label>
      <div className="video-options-grid">
        <label>{t('Estilo')}
          <select value={videoStyle} onChange={(event) => setVideoStyle(event.target.value)}>
            <option value="cinematic">{t('Cinematográfico')}</option>
            <option value="documentary">{t('Documentário')}</option>
            <option value="animation">{t('Animação')}</option>
            <option value="commercial">{t('Comercial')}</option>
            <option value="minimal">{t('Minimalista')}</option>
          </select>
        </label>
        <label>{t('Formato')}
          <select value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value)}>
            <option value="16:9">16:9 · Paisagem</option>
            <option value="9:16">9:16 · Retrato</option>
            <option value="1:1">1:1 · Quadrado</option>
            <option value="4:3">4:3</option>
            <option value="3:4">3:4</option>
          </select>
        </label>
      </div>
      <button type="button" className="primary" onClick={generate} disabled={!enabled || busy || prompt.trim().length < 8}>
        {busy ? <><Loader2 size={17} className="spin" /> {t('Gerando na nuvem...')}</> : <><Sparkles size={17} /> {t('Gerar vídeo')}</>}
      </button>
      {!enabled && <div className="tiny warning">{t('O motor de vídeo na nuvem está preparado, mas o proprietário ainda precisa ativar os créditos de infraestrutura. Nenhum download, instalação ou chave é solicitado ao cliente.')}</div>}
      {error && <div className="error video-error"><AlertCircle size={16} /> {error}</div>}
      {video?.videoUrl && (
        <div className="cloud-video-result">
          <video controls playsInline preload="metadata" src={video.videoUrl} />
          <div className="video-result-meta">
            <span>{video.resolution || '540p'} · {video.targetDurationSeconds}s · {t('Gerado na nuvem')}</span>
            <a className="primary" href={video.videoUrl} target="_blank" rel="noreferrer" download>{t('Abrir / baixar vídeo')}</a>
          </div>
        </div>
      )}
      <p className="tiny muted">{t('Nada é instalado no computador do cliente. A geração é executada online e utiliza a franquia de vídeos do plano quando concluída.')}</p>
    </section>
  );
}
