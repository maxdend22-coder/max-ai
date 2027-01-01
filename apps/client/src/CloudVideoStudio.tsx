import { useState } from 'react';
import { Clipboard, ExternalLink, Film, ShieldCheck } from 'lucide-react';

type Props = {
  title: string;
  setTitle: (value: string) => void;
  prompt: string;
  setPrompt: (value: string) => void;
  videoStyle: string;
  setVideoStyle: (value: string) => void;
  t: (key: string) => string;
};

const IMA_VIDEO_URL = 'https://www.imastudio.com/pt/ai-video-generator';

const STYLE_LABELS: Record<string, string> = {
  cinematic: 'cinematográfico',
  documentary: 'documentário',
  animation: 'animação',
  commercial: 'comercial',
  minimal: 'minimalista',
};

export default function CloudVideoStudio({ title, setTitle, prompt, setPrompt, videoStyle, setVideoStyle, t }: Props) {
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [notice, setNotice] = useState('');

  const preparedPrompt = [
    title.trim() ? `Título: ${title.trim()}` : '',
    `Estilo visual: ${STYLE_LABELS[videoStyle] || 'cinematográfico'}`,
    `Formato: ${aspectRatio}`,
    prompt.trim(),
  ].filter(Boolean).join('\n\n');

  async function copyPrompt() {
    if (prompt.trim().length < 8) return;
    setNotice('');
    try {
      await navigator.clipboard.writeText(preparedPrompt);
      setNotice(t('Video prompt copied'));
    } catch {
      setNotice(t('Video prompt copy failed'));
    }
  }

  function openImaVideo() {
    if (prompt.trim().length < 8) return;
    // Open synchronously from the click so the browser does not block the new tab.
    window.open(IMA_VIDEO_URL, '_blank', 'noopener,noreferrer');
    void navigator.clipboard.writeText(preparedPrompt).then(() => {
      setNotice(t('IMA opened and prompt copied'));
    }).catch(() => {
      setNotice(t('IMA opened; copy prompt manually'));
    });
  }

  return (
    <section className="panel video-studio">
      <div className="panel-heading">
        <div className="icon-tile"><Film size={20} /></div>
        <div>
          <b>{t('Browser video generator')}</b>
          <small>{t('IMA browser generator explanation')}</small>
        </div>
      </div>

      <label>{t('Nome do vídeo')}
        <input maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('Ex.: Campanha de lançamento')} />
      </label>

      <label>{t('Descreva o vídeo que deseja criar')}
        <textarea
          rows={5}
          maxLength={8000}
          value={prompt}
          onChange={(event) => { setPrompt(event.target.value); setNotice(''); }}
          placeholder={t('Descreva a cena, personagens, ação, ambiente, iluminação e movimento de câmera...')}
        />
      </label>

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

      <div className="video-options-grid">
        <button type="button" className="secondary" onClick={copyPrompt} disabled={prompt.trim().length < 8}>
          <Clipboard size={16} /> {t('Copy prompt')}
        </button>
        <button
          type="button"
          className="primary"
          disabled={prompt.trim().length < 8}
          onClick={openImaVideo}
        >
          <ExternalLink size={16} /> {t('Open IMA Video')}
        </button>
      </div>

      {notice && <div className="tiny muted" role="status">{notice}</div>}

      <div className="tiny warning">
        <b>{t('IMA free eligibility notice')}</b>
      </div>

      <div className="tiny muted">
        <b>{t('IMA privacy warning title')}</b> {t('IMA privacy warning body')}
      </div>
      <div className="tiny muted">
        <ShieldCheck size={14} /> {t('No automatic upload to IMA')}
      </div>

      <p className="tiny muted">
        <a href="https://www.imastudio.com/privacy-policy" target="_blank" rel="noopener noreferrer">{t('IMA privacy policy link')}</a>
        {' · '}
        <a href="https://www.imastudio.com/terms-and-conditions" target="_blank" rel="noopener noreferrer">{t('IMA terms link')}</a>
      </p>
    </section>
  );
}
