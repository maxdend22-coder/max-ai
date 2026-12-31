import { useState, type FormEvent } from 'react';
import { Download, Film, Loader2, Play, Sparkles } from 'lucide-react';
type GeneratedVideo = { projectId: string; title: string; status: string; videoUrl: string; targetDurationSeconds: number; provider?: string; resolution?: string };
type Props = { title:string; setTitle:(v:string)=>void; prompt:string; setPrompt:(v:string)=>void; videoStyle:string; setVideoStyle:(v:string)=>void; onGenerate:(input:{title:string;prompt:string;style:string;targetDurationSeconds:number;aspectRatio:string})=>Promise<GeneratedVideo>; t:(key:string)=>string };
export default function CloudVideoStudio({title,setTitle,prompt,setPrompt,videoStyle,setVideoStyle,onGenerate,t}:Props) {
 const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [result,setResult]=useState<GeneratedVideo|null>(null);
 async function submit(event:FormEvent){event.preventDefault();if(!prompt.trim()||busy)return;setBusy(true);setError('');setResult(null);try{setResult(await onGenerate({title:title.trim()||'Novo vídeo',prompt:prompt.trim(),style:videoStyle,targetDurationSeconds:2,aspectRatio:'16:9'}));}catch(e:any){setError(e?.message||'Não foi possível gerar o vídeo na nuvem.');}finally{setBusy(false);}}
 return <section className="panel video-studio-cloud">
  <div className="panel-heading"><div className="icon-tile"><Film size={20}/></div><div><b>{t('Estúdio de vídeos').toUpperCase()}</b><small>Geração hospedada na nuvem da MAX AI</small></div><span className="live-pill">CLOUD AI</span></div>
  <form className="memory-form" onSubmit={submit}>
   <label>Título<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={90} placeholder="Ex.: Campanha da minha agência"/></label>
   <label>Descreva o vídeo<textarea rows={5} value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={5000} placeholder="Descreva a cena, movimentos de câmera, ambiente e estilo visual."/></label>
   <label>Estilo visual<select value={videoStyle} onChange={e=>setVideoStyle(e.target.value)}><option value="cinematic">Cinematográfico</option><option value="documentary">Documental</option><option value="animation">Animação</option><option value="commercial">Publicidade</option><option value="realistic">Realista</option></select></label>
   <div className="usage-strip"><span>2 segundos · 540p · 16:9 · Processamento na nuvem</span><span>Sem downloads ou chaves do cliente</span></div>
   <button className="primary" disabled={busy||!prompt.trim()}>{busy?<><Loader2 size={16}/> Gerando...</>:<><Sparkles size={16}/> Gerar vídeo na nuvem</>}</button>
  </form>
  {error&&<p className="error">{error}</p>}
  {result?.videoUrl&&<div className="video-result"><video controls playsInline src={result.videoUrl}/><div className="usage-strip"><span>{result.resolution||'540p'} · {result.targetDurationSeconds}s · {result.provider||'MAX AI Cloud'}</span><a className="secondary" href={result.videoUrl} target="_blank" rel="noreferrer"><Play size={14}/> Abrir vídeo</a><a className="secondary" href={result.videoUrl} download><Download size={14}/> Baixar MP4</a></div></div>}
  {!result&&<p className="tiny muted">O vídeo é gerado nos servidores da MAX AI. Não é necessário baixar ou instalar modelos no dispositivo.</p>}
 </section>;
}
