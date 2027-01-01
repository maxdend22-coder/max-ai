import { useState } from 'react';
import { Clipboard, Film, ShieldCheck, Link2, Unlink, Sparkles } from 'lucide-react';

type FreeVideoModel = { id: string; name: string; priceLabel: string };
type GenerateInput = { title: string; prompt: string; style: string; aspectRatio: string; duration: number; modelId: string };

type Props = {
  title: string;
  setTitle: (value: string) => void;
  prompt: string;
  setPrompt: (value: string) => void;
  videoStyle: string;
  setVideoStyle: (value: string) => void;
  imaConnected: boolean;
  imaConnecting: boolean;
  imaGenerating: boolean;
  imaModels: FreeVideoModel[];
  selectedImaModelId: string;
  setSelectedImaModelId: (value: string) => void;
  imaNotice: string;
  onConnectIma: () => void;
  onDisconnectIma: () => void;
  onGenerateIma: (input: GenerateInput) => void;
  t: (key: string) => string;
};

const STYLE_LABELS: Record<string, string> = {
  cinematic: 'cinematográfico',
  documentary: 'documentário',
  animation: 'animação',
  commercial: 'comercial',
  minimal: 'minimalista',
};

export default function CloudVideoStudio({
  title, setTitle, prompt, setPrompt, videoStyle, setVideoStyle,
  imaConnected, imaConnecting, imaGenerating, imaModels, selectedImaModelId,
  setSelectedImaModelId, imaNotice, onConnectIma, onDisconnectIma, onGenerateIma, t,
}: Props) {
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [duration, setDuration] = useState('5');
  const [copyNotice, setCopyNotice] = useState('');

  const preparedPrompt = [
    title.trim() ? `Título: ${title.trim()}` : '',
    `Estilo visual: ${STYLE_LABELS[videoStyle] || 'cinematográfico'}`,
    `Formato: ${aspectRatio}`,
    `Duração desejada: ${duration} segundos`,
    prompt.trim(),
  ].filter(Boolean).join('\n\n');

  async function copyPrompt() {
    if (prompt.trim().length < 8) return;
    setCopyNotice('');
    try {
      await navigator.clipboard.writeText(preparedPrompt);
      setCopyNotice(t('Video prompt copied'));
    } catch {
      setCopyNotice(t('Video prompt copy failed'));
    }
  }

  const selectedModel = imaModels.find((model) => model.id === selectedImaModelId) || imaModels[0];
  const canGenerate = imaConnected && Boolean(selectedModel) && prompt.trim().length >= 8 && !imaGenerating;

  return (
    <section className="panel video-studio">
      <div className="panel-heading">
        <div className="icon-tile"><Film size={20} /></div>
        <div>
          <b>{t('Browser video generator')}</b>
          <small>Geração integrada por meio da conexão oficial com o IMA Studio.</small>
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
          onChange={(event) => { setPrompt(event.target.value); setCopyNotice(''); }}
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
        <label>Duração desejada
          <select value={duration} onChange={(event) => setDuration(event.target.value)}>
            <option value="5">5 segundos</option>
            <option value="10">10 segundos</option>
            <option value="15">15 segundos</option>
          </select>
        </label>
      </div>

      <div className="ima-connect-panel">
        <div className="ima-connect-heading">
          <div>
            <b>Conexão com IMA Studio</b>
            <small>{imaConnected ? 'Sua conta IMA está autorizada nesta conta Tavunor.' : 'Conecte sua própria conta IMA para gerar vídeos dentro da Tavunor.'}</small>
          </div>
          <span className={imaConnected ? 'state completed' : 'state proof_sent'}>
            {imaConnected ? 'Conectado' : 'Não conectado'}
          </span>
        </div>

        {!imaConnected ? (
          <button type="button" className="primary" disabled={imaConnecting} onClick={onConnectIma}>
            <Link2 size={16} /> {imaConnecting ? 'Conectando ao IMA...' : 'Conectar minha conta IMA'}
          </button>
        ) : (
          <>
            <label>Modelo de vídeo gratuito
              <select
                value={selectedModel?.id || ''}
                onChange={(event) => setSelectedImaModelId(event.target.value)}
                disabled={imaModels.length === 0 || imaGenerating}
              >
                {imaModels.length === 0 && <option value="">Nenhum modelo de custo zero disponível</option>}
                {imaModels.map((model) => <option key={model.id} value={model.id}>{model.name} · {model.priceLabel}</option>)}
              </select>
            </label>
            <div className="video-options-grid">
              <button type="button" className="primary" disabled={!canGenerate} onClick={() => onGenerateIma({
                title,
                prompt,
                style: videoStyle,
                aspectRatio,
                duration: Number(duration),
                modelId: selectedModel?.id || '',
              })}>
                <Sparkles size={16} /> {imaGenerating ? 'Enviando solicitação...' : 'Gerar vídeo dentro da Tavunor AI'}
              </button>
              <button type="button" className="secondary" disabled={imaGenerating} onClick={onDisconnectIma}>
                <Unlink size={15} /> Desconectar
              </button>
            </div>
            {imaModels.length === 0 && (
              <p className="tiny warning">O IMA não informou nenhum modelo de vídeo com preço explicitamente igual a zero para esta conta. A Tavunor bloqueou a geração para evitar consumo de créditos.</p>
            )}
          </>
        )}
      </div>

      <div className="video-options-grid">
        <button type="button" className="secondary" onClick={copyPrompt} disabled={prompt.trim().length < 8}>
          <Clipboard size={16} /> {t('Copy prompt')}
        </button>
      </div>

      {(imaNotice || copyNotice) && <div className="tiny muted" role="status">{imaNotice || copyNotice}</div>}

      <div className="tiny warning">
        <b>Proteção de custo:</b> a Tavunor só inicia modelos que o IMA informar claramente como 0 créditos. Modelos pagos não são enviados, e a integração nunca define um limite de gasto positivo.
      </div>
      <div className="tiny muted">
        <ShieldCheck size={14} /> Cada cliente conecta sua própria conta IMA por OAuth. O IMA processa o prompt e os arquivos enviados e guarda os resultados no canvas da conta autorizada.
      </div>
      <div className="tiny muted">
        A conexão OAuth é gratuita. O IMA informa que a geração usa os créditos da conta conectada; por isso a Tavunor mantém a trava de custo zero e pode bloquear a criação quando não houver modelo grátis.
      </div>
      <p className="tiny muted">
        <a href="https://www.imastudio.com/privacy-policy" target="_blank" rel="noopener noreferrer">{t('IMA privacy policy link')}</a>
        {' · '}
        <a href="https://www.imastudio.com/terms-and-conditions" target="_blank" rel="noopener noreferrer">{t('IMA terms link')}</a>
      </p>
    </section>
  );
}
