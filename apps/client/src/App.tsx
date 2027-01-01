import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, confirmPasswordReset, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider, supabase } from './firebase';
import CloudVideoStudio from './CloudVideoStudio';
import { detectBrowserLocale, detectBrowserRegion, getLocalePreference, getRegionLocale, getRegionPreference, LOCALE_OPTIONS, REGION_OPTIONS, translate, type LocalePreference, type RegionPreference } from './i18n';
import {
  Bot, Brain, Check, Clock3, Code2, Copy, CreditCard, Download, Eye, Film, FileCode2,
  Globe, Layers3, LogOut, MessageSquare, Mic, MicOff, Plus, Rocket, Save, Search,
  Send, ShieldCheck, Smartphone, Sparkles, Square, Trash2, UploadCloud, Volume2, Wallet, X, ChevronDown, Languages, RefreshCw,
} from 'lucide-react';

type Session = { uid: string; email: string; token?: string; demo?: boolean };
type Project = { projectId: string; title: string; style?: string; targetDurationSeconds: number; status: string; progress: number; videoUrl?: string; externalUrl?: string; provider?: string; providerWarning?: string; errorMessage?: string; createdAt: number };
type ImaVideoModel = { id: string; name: string; priceLabel: string };
type ImaVideoStatus = { connected: boolean; freeVideoModels: ImaVideoModel[]; billing?: 'zero-cost-only'; canvasReady?: boolean };
type SoftwareFile = { path: string; content: string };
type SoftwareProject = { projectId: string; title: string; projectType: 'website' | 'saas' | 'app'; summary: string; architecture: string[]; steps: Array<{ title: string; description: string }>; files?: SoftwareFile[]; fileCount?: number; runInstructions: string[]; deployInstructions: string[]; limitations: string[]; generationMode: string; createdAt: number };
type ChatMessage = { role: 'user' | 'assistant'; content: string };
type ChatSessionMeta = { id: string; title: string; messageCount: number; createdAt: number; updatedAt: number };
type BrandConfig = { name: string; tagline: string; voiceLang: string; primaryColor: string };

const BASE_URL = import.meta.env.BASE_URL || '/';
const DEFAULT_API = import.meta.env.DEV
  ? 'http://localhost:8080'
  : (typeof window !== 'undefined' ? window.location.origin : 'https://configure-api-url.invalid');
const API = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API).replace(/\/$/, '');
const DEMO_ENABLED = import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE !== 'false';

async function request<T>(path: string, session: Session, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(init.headers as Record<string, string> || {}) };
  if (session.token) headers.authorization = `Bearer ${session.token}`;
  if (session.demo) { headers['x-demo-user'] = session.uid; headers['x-demo-role'] = 'client'; }
  const response = await fetch(`${API}/api${path}`, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || `Erro HTTP ${response.status}`);
  return body as T;
}

function isValidCpf(value: string): boolean {
  const cpf = String(value || '').replace(/\D/g, '');
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digits = cpf.split('').map(Number);
  const first = digits.slice(0, 9).reduce((sum, digit, index) => sum + digit * (10 - index), 0);
  const firstCheck = (first * 10) % 11 % 10;
  const second = digits.slice(0, 10).reduce((sum, digit, index) => sum + digit * (11 - index), 0);
  const secondCheck = (second * 10) % 11 % 10;
  return firstCheck === digits[9] && secondCheck === digits[10];
}

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
  return h ? `${h}h ${m}min` : m ? `${m}min ${s ? `${s}s` : ''}` : `${s}s`;
}

function buildPreviewHtml(files: SoftwareFile[]): string | null {
  const htmlFile = files.find((f) => f.path.toLowerCase() === 'index.html' || f.path.toLowerCase().endsWith('/index.html'));
  if (!htmlFile) return null;
  let html = htmlFile.content;
  // Inline local CSS and JS references when available so the sandboxed preview renders accurately.
  for (const file of files) {
    if (file.path.endsWith('.css')) {
      const escapedPath = file.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const linkRegex = new RegExp(`<link[^>]+href=["'](?:\\./)?${escapedPath}["'][^>]*>`, 'gi');
      html = html.replace(linkRegex, `<style>\n${file.content}\n</style>`);
    }
    if (file.path.endsWith('.js') && file.path !== 'service-worker.js') {
      const escapedPath = file.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const scriptRegex = new RegExp(`<script[^>]+src=["'](?:\\./)?${escapedPath}["'][^>]*>\\s*</script>`, 'gi');
      html = html.replace(scriptRegex, `<script>\n${file.content}\n</script>`);
    }
  }
  return html;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [localePreference, setLocalePreference] = useState<LocalePreference>(() => getLocalePreference());
  const [regionPreference, setRegionPreference] = useState<RegionPreference>(() => getRegionPreference());
  const regionCode = regionPreference === 'auto' ? detectBrowserRegion() : regionPreference;
  const region = REGION_OPTIONS.find((option) => option.value === regionCode) || REGION_OPTIONS[0];
  const locale = localePreference === 'auto' ? getRegionLocale(regionCode) || detectBrowserLocale() : localePreference;
  const deviceTimeZone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' : 'UTC';
  const localTime = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: deviceTimeZone }).format(Date.now());
  const t = (key: string) => translate(locale, key);
  const updateRegionPreference = (nextRegion: RegionPreference) => {
    setRegionPreference(nextRegion);
    setLocalePreference(nextRegion === 'auto' ? 'auto' : getRegionLocale(nextRegion));
  };
  const [brand, setBrand] = useState<BrandConfig>({ name: 'Tavunor AI', tagline: 'Sua inteligência artificial de criação', voiceLang: 'pt-BR', primaryColor: '#06b6d4' });
  const [cloudVideoEnabled, setCloudVideoEnabled] = useState(false);
  const [desktopInstallerAvailable, setDesktopInstallerAvailable] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mode') === 'resetPassword');
  const [register, setRegister] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('cadastro') === '1');
  const [accepted, setAccepted] = useState(false);
  const [recoveryEmailSent, setRecoveryEmailSent] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [view, setView] = useState<'chat' | 'video' | 'software' | 'memory' | 'plans'>(() =>
    new URLSearchParams(window.location.search).get('view') === 'video' ? 'video' : 'chat'
  );
  const [billing, setBilling] = useState<any>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatSessions, setChatSessions] = useState<ChatSessionMeta[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [chatSearch, setChatSearch] = useState('');
  const chatSearchRef = useRef<HTMLInputElement | null>(null);
  const refreshDataRef = useRef<(() => Promise<void>) | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [listening, setListening] = useState(false);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [imaStatus, setImaStatus] = useState<ImaVideoStatus>({ connected: false, freeVideoModels: [] });
  const [imaBusy, setImaBusy] = useState(false);
  const [imaAction, setImaAction] = useState<'connect' | 'generate' | ''>('');
  const [imaNotice, setImaNotice] = useState('');
  const [selectedImaModelId, setSelectedImaModelId] = useState('');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [videoStyle, setVideoStyle] = useState('cinematic');
  const [charge, setCharge] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<any>(null);
  const [payerCpf, setPayerCpf] = useState('');
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [useMemory, setUseMemory] = useState(false);
  const [memories, setMemories] = useState<any[]>([]);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [softwareProjects, setSoftwareProjects] = useState<SoftwareProject[]>([]);
  const [softwareSearch, setSoftwareSearch] = useState('');
  const [softwareType, setSoftwareType] = useState<'website' | 'saas' | 'app'>('website');
  const [softwareTitle, setSoftwareTitle] = useState('');
  const [softwareObjective, setSoftwareObjective] = useState('');
  const [softwareAudience, setSoftwareAudience] = useState('');
  const [softwareFeatures, setSoftwareFeatures] = useState('');
  const [softwareStack, setSoftwareStack] = useState('HTML, CSS e JavaScript');
  const [activeSoftware, setActiveSoftware] = useState<SoftwareProject | null>(null);
  const [selectedSoftwareFile, setSelectedSoftwareFile] = useState('');
  const [fileDraft, setFileDraft] = useState('');
  const [softwareTab, setSoftwareTab] = useState<'code' | 'preview'>('code');
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setView('chat');
        window.setTimeout(() => chatSearchRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const imaResult = params.get('ima');
    if (imaResult) {
      setView('video');
      setImaNotice(imaResult === 'connected' ? 'Conta IMA conectada. Consultando os modelos de vídeo com custo zero.' : 'Não foi possível concluir a conexão IMA. Tente novamente pelo Estúdio de vídeos.');
      params.delete('ima');
      const query = params.toString();
      window.history.replaceState({}, document.title, query ? `${window.location.pathname}?${query}` : window.location.pathname);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar-SA' ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem('max-ai-language', localePreference);
      window.localStorage.setItem('max-ai-region', regionPreference);
    } catch { /* armazenamento opcional */ }
  }, [locale, localePreference, regionPreference]);

  useEffect(() => {
    fetch(`${BASE_URL}downloads/TavunorAI-Windows-Setup.exe`, { method: 'HEAD', cache: 'no-store' })
      .then((response) => {
        const contentType = response.headers.get('content-type') || '';
        setDesktopInstallerAvailable(response.ok && !contentType.includes('text/html'));
      })
      .catch(() => setDesktopInstallerAvailable(false));
  }, []);

  useEffect(() => {
    fetch(`${API}/api/public-config`)
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg?.brand?.name) setBrand(cfg.brand);
        setCloudVideoEnabled(Boolean(cfg?.capabilities?.video || cfg?.capabilities?.externalVideo));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (supabase) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, authSession) => {
        setFirebaseUser(null);
        if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
        const user = authSession?.user;
        setSession(authSession && user
          ? { uid: user.id, email: user.email || '', token: authSession.access_token }
          : null);
      });
      return () => subscription.unsubscribe();
    }
    if (!auth) return;
    return onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) setSession({ uid: user.uid, email: user.email || '', token: await user.getIdToken() });
      else setSession(null);
    });
  }, []);

  useEffect(() => {
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);


  useEffect(() => {
    const tick = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function passwordMeetsBasicPolicy(value: string) {
    return value.length >= 8
      && /[a-z]/.test(value)
      && /[A-Z]/.test(value)
      && /[0-9]/.test(value)
      && /[^A-Za-z0-9]/.test(value);
  }

  async function login(e: FormEvent) {
    e.preventDefault(); setAuthError(''); setAuthNotice('');
    try {
      if (register && !accepted) throw new Error('Aceite a política de privacidade para criar sua conta.');
      if (register && !passwordMeetsBasicPolicy(password)) {
        throw new Error('Use uma senha com pelo menos 8 caracteres, incluindo maiúscula, minúscula, número e símbolo.');
      }
      if (supabase) {
        const result = register
          ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } })
          : await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error) throw result.error;
        if (!result.data.session) {
          setAuthNotice('Conta criada. Confira seu e-mail para confirmar o cadastro. Se o link antigo abrir localhost, use “Reenviar confirmação” depois que a URL do projeto for corrigida.');
          return;
        }
        setSession({
          uid: result.data.user?.id || result.data.session.user.id,
          email: result.data.user?.email || email,
          token: result.data.session.access_token,
        });
        return;
      }
      if (!auth) throw new Error('Configure o Supabase Auth no ambiente Preview ou o Firebase no ambiente legado.');
      const result = register ? await createUserWithEmailAndPassword(auth, email, password) : await signInWithEmailAndPassword(auth, email, password);
      setSession({ uid: result.user.uid, email: result.user.email || email, token: await result.user.getIdToken() });
    } catch (e: any) { setAuthError(e.message); }
  }
  async function requestPasswordReset() {
    setAuthError('');
    setAuthNotice('');
    setRecoveryEmailSent(false);
    const targetEmail = email.trim();
    if (!targetEmail) {
      setAuthError('Informe seu e-mail para receber o link de recuperação.');
      return;
    }
    try {
      if (supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
      } else if (auth) {
        await sendPasswordResetEmail(auth, targetEmail, { url: window.location.origin, handleCodeInApp: false });
      } else {
        throw new Error('O serviço de recuperação de senha não está configurado.');
      }
      setRecoveryEmailSent(true);
      setAuthNotice('Se o endereço estiver cadastrado, você receberá um link para criar uma nova senha. Confira também a caixa de spam.');
    } catch (error: any) {
      setAuthError(error.message || 'Não foi possível solicitar a recuperação de senha.');
    }
  }

  async function finishPasswordRecovery(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    if (!passwordMeetsBasicPolicy(newPassword)) {
      setAuthError('Use pelo menos 8 caracteres, incluindo maiúscula, minúscula, número e símbolo.');
      return;
    }
    try {
      if (supabase) {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
      } else if (auth) {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('oobCode');
        if (!code) throw new Error('O link de redefinição do Firebase está inválido ou expirou. Solicite outro.');
        await confirmPasswordReset(auth, code, newPassword);
        window.history.replaceState({}, document.title, window.location.pathname);
      } else {
        throw new Error('O serviço de autenticação não está configurado.');
      }
      setRecoveryMode(false);
      setRegister(false);
      setPassword('');
      setNewPassword('');
      setAuthNotice('Senha alterada com sucesso. Entre novamente usando sua nova senha.');
      if (supabase) await supabase.auth.signOut();
      setSession(null);
    } catch (error: any) {
      setAuthError(error.message || 'Não foi possível alterar a senha. Solicite um novo link de recuperação.');
    }
  }

  async function resendConfirmation() {
    if (!supabase) return;
    const targetEmail = email.trim();
    setAuthError(''); setAuthNotice('');
    if (!targetEmail) { setAuthError('Informe seu e-mail para reenviar a confirmação.'); return; }
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setAuthNotice('Novo e-mail de confirmação enviado. Abra o link mais recente; ele deve retornar a este endereço HTTPS.');
    } catch (error: any) { setAuthError(error.message || 'Não foi possível reenviar a confirmação.'); }
  }

  function demoLogin() {
    setSession({ uid: `demo-client-${Math.random().toString(36).slice(2, 8)}`, email: 'cliente@demo.local', demo: true });
  }

  useEffect(() => {
    if (!session) return;
    let active = true;
    const refresh = async () => {
      try {
        const [status, list, savedMemories, softwareList, chats, method, ima] = await Promise.all([
          request<any>('/billing/status', session),
          request<Project[]>('/video/projects', session),
          request<any[]>('/memory', session),
          request<SoftwareProject[]>('/software/projects', session),
          request<ChatSessionMeta[]>('/chat/sessions', session),
          request<any>('/billing/payment-method', session),
          request<ImaVideoStatus>('/video/ima/status', session).catch(() => ({ connected: false, freeVideoModels: [] })),
        ]);
        if (active) {
          setBilling(status);
          setPaymentMethod(method);
          setProjects(list);
          setImaStatus(ima);
          setSelectedImaModelId((current) => ima.freeVideoModels?.some((model) => model.id === current) ? current : ima.freeVideoModels?.[0]?.id || '');
          setMemories(savedMemories);
          setSoftwareProjects(softwareList);
          setChatSessions(chats);
        }
      } catch (e: any) { if (active) setError(e.message); }
    };
    // Sincroniza uma vez ao entrar. Nada busca dados em segundo plano enquanto
    // a pessoa escreve no chat ou preenche qualquer formulário.
    refreshDataRef.current = refresh;
    void refresh();
    return () => {
      active = false;
      if (refreshDataRef.current === refresh) refreshDataRef.current = null;
    };
  }, [session]);

  function toggleVoiceInput() {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Seu navegador não suporta reconhecimento de voz nativo. Use Chrome ou Edge para comandos por voz.');
      return;
    }
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }
    setError('');
    const recognition = new SpeechRecognition();
    recognition.lang = locale;
    recognition.interimResults = true;
    recognition.continuous = false;
    const baseText = message.trim() ? `${message.trim()} ` : '';
    recognition.onstart = () => setListening(true);
    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setMessage(`${baseText}${transcript}`);
    };
    recognition.onerror = (event: any) => {
      setListening(false);
      if (event.error === 'not-allowed') setError('Permissão do microfone negada no navegador.');
      else if (event.error !== 'aborted') setError(`Falha no comando por voz: ${event.error}`);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
  }

  function speakText(text: string, index: number) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Seu navegador não suporta leitura em voz alta.');
      return;
    }
    if (speakingIndex === index) {
      window.speechSynthesis.cancel();
      setSpeakingIndex(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/\[Modo demonstração\]/g, '').slice(0, 3000));
    utterance.lang = locale;
    utterance.onend = () => setSpeakingIndex(null);
    utterance.onerror = () => setSpeakingIndex(null);
    setSpeakingIndex(index);
    window.speechSynthesis.speak(utterance);
  }

  async function openChatSession(id: string) {
    if (!session) return;
    setError('');
    try {
      const full = await request<{ id: string; messages: ChatMessage[] }>(`/chat/sessions/${encodeURIComponent(id)}`, session);
      setActiveChatId(full.id);
      setMessages(full.messages || []);
    } catch (e: any) { setError(e.message); }
  }

  async function deleteChatSession(id: string) {
    if (!session) return;
    try {
      await request(`/chat/sessions/${encodeURIComponent(id)}`, session, { method: 'DELETE' });
      setChatSessions((old) => old.filter((s) => s.id !== id));
      if (activeChatId === id) { setActiveChatId(''); setMessages([]); }
    } catch (e: any) { setError(e.message); }
  }

  function startNewChat() {
    setActiveChatId('');
    setMessages([]);
    setMessage('');
    setError('');
  }

  async function sendMessage(e?: FormEvent) {
    e?.preventDefault();
    if (!session || !message.trim() || busy) return;
    if (listening) { recognitionRef.current?.stop?.(); setListening(false); }
    const current = message.trim();
    const history = messages;
    setMessage('');
    setBusy(true);
    setError('');
    try {
      const memoryContext = useMemory
        ? (await request<Array<{ content?: string }>>('/memory', session))
            .slice(0, 12)
            .map((entry) => String(entry.content || '').trim())
            .filter(Boolean)
        : [];
      const result = await request<{ sessionId: string; text: string; provider: string; model: string }>('/ai/chat', session, {
        method: 'POST',
        body: JSON.stringify({
          message: current,
          history: history.slice(-16),
          sessionId: activeChatId || undefined,
          mode: 'general',
          locale,
          useMemory,
          memoryContext,
        }),
      });
      setMessages([...history, { role: 'user', content: current }, { role: 'assistant', content: result.text }]);
      if (result.sessionId) {
        setActiveChatId(result.sessionId);
        const updatedList = await request<ChatSessionMeta[]>('/chat/sessions', session).catch(() => null);
        if (updatedList) setChatSessions(updatedList);
      }
    } catch (cause: any) {
      setMessages(history);
      setMessage(current);
      setError(cause?.message || 'Não foi possível enviar a mensagem para a IA na nuvem.');
    } finally {
      setBusy(false);
    }
  }

  async function refreshImaStatus() {
    if (!session) return;
    const status = await request<ImaVideoStatus>('/video/ima/status', session);
    setImaStatus(status);
    setSelectedImaModelId((current) => status.freeVideoModels.some((model) => model.id === current) ? current : status.freeVideoModels[0]?.id || '');
    return status;
  }

  async function connectImaAccount() {
    if (!session || imaBusy) return;
    setImaBusy(true); setImaAction('connect'); setError('');
    setImaNotice('Abrindo a autorização segura do IMA...');
    try {
      const result = await request<{ connected: boolean; authorizationUrl?: string }>('/integrations/ima/connect', session, { method: 'POST' });
      if (result.authorizationUrl) { window.location.assign(result.authorizationUrl); return; }
      const status = await refreshImaStatus();
      setImaNotice(status?.connected ? 'Conta IMA conectada. Modelos gratuitos carregados.' : 'O IMA não retornou um endereço de autorização.');
    } catch (e: any) { setImaNotice(''); setError(e.message || 'Não foi possível conectar ao IMA Studio.'); }
    finally { setImaBusy(false); setImaAction(''); }
  }

  async function disconnectImaAccount() {
    if (!session || imaBusy) return;
    if (!window.confirm('Desconectar sua conta IMA desta conta Tavunor? Os vídeos no IMA Canvas não serão apagados.')) return;
    setImaBusy(true); setImaAction('connect');
    try {
      await request('/video/ima/connection', session, { method: 'DELETE' });
      setImaStatus({ connected: false, freeVideoModels: [] }); setSelectedImaModelId('');
      setImaNotice('Sua conta IMA foi desconectada da Tavunor.');
    } catch (e: any) { setError(e.message || 'Não foi possível desconectar a conta IMA.'); }
    finally { setImaBusy(false); setImaAction(''); }
  }

  async function generateImaVideo(input: { title: string; prompt: string; style: string; aspectRatio: string; duration: number; modelId: string }) {
    if (!session || imaBusy) return;
    if (!imaStatus.connected) { setImaNotice('Conecte sua conta IMA antes de gerar.'); return; }
    if (!imaStatus.freeVideoModels.some((model) => model.id === input.modelId)) { setImaNotice('Este modelo não foi confirmado como gratuito. A Tavunor bloqueou o envio.'); return; }
    setImaBusy(true); setImaAction('generate'); setError(''); setImaNotice('Enviando a solicitação ao IMA...');
    try {
      const project = await request<Project>('/video/ima/projects', session, { method: 'POST', body: JSON.stringify(input) });
      setProjects((current) => [project, ...current.filter((item) => item.projectId !== project.projectId)]);
      setImaNotice(project.status === 'completed' ? 'Vídeo concluído e salvo no histórico desta conta.' : 'Pedido enviado. O andamento será atualizado no histórico desta conta.');
    } catch (e: any) { setImaNotice(''); setError(e.message || 'Não foi possível gerar o vídeo pelo IMA.'); await refreshImaStatus().catch(() => undefined); }
    finally { setImaBusy(false); setImaAction(''); }
  }

  useEffect(() => {
    if (!session || view !== 'video') return;
    const pending = projects.filter((project) => project.provider === 'IMA Studio • MCP' && ['queued', 'processing'].includes(project.status));
    if (!pending.length) return;
    let active = true;
    const timer = window.setInterval(() => {
      for (const project of pending) {
        void request<Project>(`/video/ima/projects/${encodeURIComponent(project.projectId)}/status`, session)
          .then((updated) => { if (active) setProjects((current) => current.map((item) => item.projectId === updated.projectId ? updated : item)); })
          .catch((e: any) => { if (active) setImaNotice(e.message || 'O vídeo continua em processamento.'); });
      }
    }, 12000);
    return () => { active = false; window.clearInterval(timer); };
  }, [session, view, projects]);

  async function deleteVideoProject(projectId: string) {
    if (!session) return;
    try {
      await request(`/video/projects/${encodeURIComponent(projectId)}`, session, { method: 'DELETE' });
      setProjects((old) => old.filter((p) => p.projectId !== projectId));
    } catch (e: any) { setError(e.message); }
  }

  async function downloadProject(project: Project) {
    if (project.videoUrl && /^https:\/\//i.test(project.videoUrl)) {
      window.open(project.videoUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    setError('O endereço deste vídeo antigo não está disponível. Gere um novo vídeo pelo Estúdio na nuvem.');
  }

  async function generateSoftwareWithCloudAI(input: {
    title: string; projectType: 'website' | 'saas' | 'app'; objective: string;
    audience: string; features: string; stack: string;
  }): Promise<SoftwareProject> {
    if (!session) throw new Error('Entre na sua conta para criar um projeto.');
    return request<SoftwareProject>('/software/projects', session, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async function createSoftware(e: FormEvent) {
    e.preventDefault(); if (!session || busy) return;
    setBusy(true); setError(''); setNotice(''); setActiveSoftware(null); setSelectedSoftwareFile(''); setFileDraft('');
    try {
      const projectInput = {
        title: softwareTitle, projectType: softwareType, objective: softwareObjective,
        audience: softwareAudience, features: softwareFeatures, stack: softwareStack,
      };
      const project = await generateSoftwareWithCloudAI(projectInput);
      setSoftwareProjects((old) => [project, ...old.filter((item) => item.projectId !== project.projectId)]);
      setActiveSoftware(project);
      const firstFile = project.files?.[0];
      setSelectedSoftwareFile(firstFile?.path || '');
      setFileDraft(firstFile?.content || '');
      setSoftwareTab('code');
      setNotice('Projeto gerado pelo Qwen no seu computador, salvo na conta e pronto para edição e exportação em ZIP.');
    } catch (e: any) { setError(e.message); if (e.message.toLowerCase().includes('teste') || e.message.toLowerCase().includes('plano')) setView('plans'); }
    finally { setBusy(false); }
  }

  async function openSoftwareProject(project: SoftwareProject) {
    if (!session) return;
    setError('');
    try {
      const full = await request<SoftwareProject>(`/software/projects/${encodeURIComponent(project.projectId)}`, session);
      setActiveSoftware(full);
      const firstFile = full.files?.[0];
      setSelectedSoftwareFile(firstFile?.path || '');
      setFileDraft(firstFile?.content || '');
      setSoftwareTab('code');
    } catch (e: any) { setError(e.message); }
  }

  function selectSoftwareFile(file: SoftwareFile) {
    setSelectedSoftwareFile(file.path);
    setFileDraft(file.content);
  }

  async function saveSoftwareFile() {
    if (!session || !activeSoftware || !selectedSoftwareFile) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await request<{ ok: boolean; files: SoftwareFile[] }>(
        `/software/projects/${encodeURIComponent(activeSoftware.projectId)}/files`,
        session,
        { method: 'PUT', body: JSON.stringify({ path: selectedSoftwareFile, content: fileDraft }) },
      );
      setActiveSoftware({ ...activeSoftware, files: result.files });
      setNotice(`Arquivo ${selectedSoftwareFile} salvo. O ZIP já incluirá suas alterações.`);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function deleteSoftwareProject(projectId: string) {
    if (!session) return;
    try {
      await request(`/software/projects/${encodeURIComponent(projectId)}`, session, { method: 'DELETE' });
      setSoftwareProjects((old) => old.filter((p) => p.projectId !== projectId));
      if (activeSoftware?.projectId === projectId) { setActiveSoftware(null); setSelectedSoftwareFile(''); setFileDraft(''); }
    } catch (e: any) { setError(e.message); }
  }

  async function copyCurrentCode() {
    try {
      await navigator.clipboard.writeText(fileDraft);
      setNotice(`Código de ${selectedSoftwareFile} copiado.`);
    } catch {
      setError('Não foi possível copiar automaticamente.');
    }
  }

  async function downloadSoftware(project: SoftwareProject) {
    if (!session) return;
    try {
      const headers: Record<string, string> = {};
      if (session.token) headers.authorization = `Bearer ${session.token}`;
      if (session.demo) { headers['x-demo-user'] = session.uid; headers['x-demo-role'] = 'client'; }
      const response = await fetch(`${API}/api/software/projects/${encodeURIComponent(project.projectId)}/export`, { headers });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || `Falha ao exportar (HTTP ${response.status}).`); }
      const disposition = response.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const fileName = match?.[1] || `max-ia-${project.projectId}.zip`;
      const blob = await response.blob(); const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = fileName;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch (e: any) { setError(e.message); }
  }

  async function addMemory(e: FormEvent) {
    e.preventDefault(); if (!session || !memoryDraft.trim()) return;
    try { const saved = await request<any>('/memory', session, { method: 'POST', body: JSON.stringify({ content: memoryDraft }) }); setMemories((old) => [saved, ...old]); setMemoryDraft(''); }
    catch (e: any) { setError(e.message); }
  }
  async function deleteMemory(id: string) {
    if (!session) return;
    try { await request(`/memory/${encodeURIComponent(id)}`, session, { method: 'DELETE' }); setMemories((old) => old.filter((item) => item.id !== id)); }
    catch (e: any) { setError(e.message); }
  }

  async function startPayment(planId: string) {
    if (!session) return;
    setError(''); setNotice('');
    if (paymentMethod?.requiresPayerIdentification && !isValidCpf(payerCpf)) {
      setError('Informe um CPF válido para gerar o Pix.');
      return;
    }
    setPaymentBusy(true);
    try {
      const payload: Record<string, unknown> = { planId };
      if (paymentMethod?.requiresPayerIdentification) {
        payload.payerIdentification = { type: 'CPF', number: payerCpf.replace(/\D/g, '') };
      }
      const created = await request<any>('/billing/create-charge', session, { method: 'POST', body: JSON.stringify(payload) });
      setCharge(created);
      setNotice(created.provider === 'sicoob_bank_transfer'
        ? 'Dados para transferência gerados. Faça a TED e avise quando concluir; a assinatura será ativada após a conferência do crédito pelo proprietário.'
        : 'Solicitação de pagamento criada. Siga as instruções exibidas abaixo.');
    } catch (e: any) { setError(e.message); }
    finally { setPaymentBusy(false); }
  }
  async function checkPaymentStatus() {
    if (!session || !charge?.paymentId) return;
    setPaymentBusy(true); setError('');
    try {
      const result = await request<any>(`/billing/payments/${encodeURIComponent(charge.paymentId)}`, session);
      setCharge((old: any) => ({ ...old, ...result }));
      if (result.status === 'APPROVED') {
        const status = await request<any>('/billing/status', session);
        setBilling(status);
        setNotice('Transferência confirmada! Sua assinatura Tavunor AI está ativa por 30 dias.');
      } else if (result.status === 'REJECTED') {
        setNotice('O pagamento foi recusado. Entre em contato com o suporte antes de gerar outra cobrança.');
      } else if (result.status === 'REVIEW_REQUIRED') {
        setNotice('Seu aviso foi enviado. O proprietário está conferindo a entrada do dinheiro no extrato Sicoob.');
      } else {
        setNotice('Ainda aguardando a transferência bancária.');
      }
    } catch (e: any) { setError(e.message); }
    finally { setPaymentBusy(false); }
  }
  async function copyBankTransferDetails() {
    const bank = charge?.bankDetails;
    if (!bank) return;
    const details = [
      'Tavunor AI — dados para transferência bancária',
      `Banco: ${bank.bankName} (${bank.bankCode})`,
      `Agência: ${bank.agency}`,
      `Conta: ${bank.accountNumber} · ${bank.accountType}`,
      `Titular: ${bank.accountHolderName}`,
      `CPF/CNPJ: ${bank.accountHolderDocument}`,
      `Valor: R$ ${Number(charge.amount).toFixed(2).replace('.', ',')}`,
      `Referência: ${charge.reference || charge.paymentId}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(details);
      setNotice('Dados bancários copiados. Faça a transferência pelo seu banco.');
    } catch {
      setError('Não foi possível copiar automaticamente. Selecione os dados bancários exibidos na tela.');
    }
  }

  async function notifyTransferMade() {
    if (!session || !charge?.paymentId || charge.status !== 'AWAITING_BANK_TRANSFER') return;
    setPaymentBusy(true);
    setError('');
    try {
      const result = await request<any>(`/billing/payments/${encodeURIComponent(charge.paymentId)}/submit-transfer`, session, { method: 'POST' });
      setCharge((old: any) => ({ ...old, status: result.status }));
      setNotice('Aviso enviado. A assinatura será ativada somente depois que o proprietário confirmar o crédito no extrato.');
    } catch (e: any) {
      setError(e.message || 'Não foi possível avisar sobre a transferência.');
    } finally {
      setPaymentBusy(false);
    }
  }

  async function copyPixCode() {
    if (!charge?.qrCode) return;
    try {
      await navigator.clipboard.writeText(charge.qrCode);
      setNotice('Código Pix Copia e Cola copiado.');
    } catch {
      setError('Não foi possível copiar automaticamente. Selecione o código Pix e copie manualmente.');
    }
  }
  async function logout() {
    if (supabase) await supabase.auth.signOut();
    else if (firebaseUser && auth) await signOut(auth);
    setSession(null); setBilling(null); setProjects([]); setMessages([]); setChatSessions([]); setActiveChatId('');
    setMemories([]); setCharge(null); setSoftwareProjects([]); setActiveSoftware(null); setSelectedSoftwareFile(''); setFileDraft('');
    setError(''); setNotice('');
  }
  async function installApp() {
    if (installPrompt) { await installPrompt.prompt(); setInstallPrompt(null); }
    else setNotice('No Chrome/Android: abra o menu do navegador e escolha “Instalar aplicativo” ou “Adicionar à tela inicial”.');
  }

  const subscription = billing?.subscription;
  const trialRemaining = useMemo(
    () => (subscription?.planId === 'TRIAL' && Number(subscription.trialEndsAt) > 0 ? Math.max(0, Math.ceil((subscription.trialEndsAt - nowTick) / 60000)) : 0),
    [subscription, nowTick],
  );
  const filteredChatSessions = useMemo(() => {
    const query = chatSearch.trim().toLocaleLowerCase(locale);
    if (!query) return chatSessions;
    return chatSessions.filter((item) => item.title.toLocaleLowerCase(locale).includes(query));
  }, [chatSessions, chatSearch, locale]);
  const filteredSoftware = useMemo(() => {
    const q = softwareSearch.trim().toLowerCase();
    if (!q) return softwareProjects;
    return softwareProjects.filter((p) => p.title.toLowerCase().includes(q) || p.projectType.toLowerCase().includes(q));
  }, [softwareProjects, softwareSearch]);
  const previewHtml = useMemo(() => (activeSoftware?.files ? buildPreviewHtml(activeSoftware.files) : null), [activeSoftware]);

  if (!session) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <img className="brand-preview-lockup" src={`${BASE_URL}brand-banner.webp`} alt="Tavunor AI — Inteligência Artificial" />
          <div className="eyebrow">INTELIGÊNCIA ARTIFICIAL MULTIFUNCIONAL</div>
          <h1>{brand.name}</h1>
          <p className="muted">{t('Sua central de criação')}</p>
          <div className="auth-preferences">
            <label className="region-picker auth-region-picker" title={t('Localização detectada pelo fuso horário e idioma do dispositivo. Sem GPS.')}>
              <Globe size={15} />
              <select aria-label={t('Região')} value={regionPreference} onChange={(e) => updateRegionPreference(e.target.value as RegionPreference)}>
                <option value="auto">{t('Região automática')} · {region.flag} {region.label}</option>
                {REGION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.flag} {option.label}</option>)}
              </select>
            </label>
            <label className="language-picker auth-language-picker"><Languages size={15} /><select aria-label={t('Idioma')} value={localePreference} onChange={(e) => setLocalePreference(e.target.value as LocalePreference)}><option value="auto">{t('Automático (dispositivo)')}</option>{LOCALE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          </div>
          <div className="launch-offer-card auth-launch-offer">
            <div className="launch-offer-kicker"><Sparkles size={13} /> OFERTA DE LANÇAMENTO</div>
            <b>5 HORAS GRÁTIS · CHAT E PROGRAMAÇÃO</b>
            <p>Teste o assistente e a Fábrica de Projetos da Tavunor AI, sem cartão e sem cobrança. O período começa apenas após a primeira tarefa real concluída.</p>
            <small>Uma oferta por conta elegível. O relógio só começa na primeira tarefa real concluída.</small>
          </div>
          {recoveryMode ? (
            <form onSubmit={finishPasswordRecovery} className="stack">
              <p className="muted">Crie uma senha com pelo menos 8 caracteres, incluindo maiúscula, minúscula, número e símbolo.</p>
              <input type="password" placeholder="Nova senha (mínimo 8 caracteres)" minLength={8} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
              {authError && <p className="error">{authError}</p>}
              {authNotice && <p className="notice">{authNotice}</p>}
              <button className="primary" type="submit">Salvar nova senha</button>
            </form>
          ) : (
            <>
              <form onSubmit={login} className="stack">
                <input type="email" placeholder={t('Seu e-mail')} required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                <input type="password" placeholder={register ? "Senha forte (8+ caracteres)" : t('Senha')} minLength={register ? 8 : 6} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={register ? "new-password" : "current-password"} />
                {register && <label className="check"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /> {t('Aceito a política de privacidade')}</label>}
                {authError && <p className="error">{authError}</p>}
                {authNotice && <p className="notice">{authNotice}</p>}
                <button className="primary" type="submit">{register ? t('Criar minha conta') : t('Entrar')}</button>
              </form>
              {!register && <button className="link" type="button" onClick={requestPasswordReset}>Esqueci minha senha</button>}
              {supabase && register && <button className="secondary" type="button" onClick={resendConfirmation}>{t('Reenviar confirmação por e-mail')}</button>}
              {!supabase && auth && <button className="secondary" type="button" onClick={() => { if (auth) signInWithPopup(auth, googleProvider).catch((e) => setAuthError(e.message)); }}>{t('Continuar com Google')}</button>}
              {DEMO_ENABLED && <button className="ghost" type="button" onClick={demoLogin}>{t('Entrar em modo de demonstração')}</button>}
              <button className="link" type="button" onClick={() => { setRegister(!register); setAuthError(''); setAuthNotice(''); }}>{register ? t('Já tenho conta? Entrar') : t('Criar conta gratuita')}</button>
              {desktopInstallerAvailable && <a className="secondary desktop-installer-download" href={`${BASE_URL}downloads/TavunorAI-Windows-Setup.exe`} download>Baixar aplicativo para Windows</a>}
            </>
          )}
          <p className="tiny muted">Sua central de criação: inteligência, voz, chat, programação, sites, SaaS e aplicativos.</p>
        </div>
      </div>
    );
  }

  const planName = billing?.plan?.name || (subscription?.planId === 'VIDEO_PRO' || subscription?.planId === 'DIAMOND' ? 'Diamante' : subscription?.planId === 'TRIAL' ? 'Oferta de lançamento' : 'Plano expirado');
  const availablePlans = Array.isArray(billing?.availablePlans) ? billing.availablePlans : [];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark small"><img className="brand-image" src={`${BASE_URL}logo-max-ia.svg`} alt={`Logo ${brand.name}`} /></div>
          <div><b>{brand.name}</b><small className="brand-caption">{t('Seu espaço inteligente')}</small></div>
        </div>
        <button type="button" className="new-chat-primary" onClick={startNewChat}><Plus size={16} /> {t('Nova conversa')}</button>
        <label className="sidebar-search">
          <Search size={15} />
          <input ref={chatSearchRef} value={chatSearch} onChange={(e) => setChatSearch(e.target.value)} placeholder={t('Buscar conversas')} aria-label={t('Buscar conversas')} />
          <kbd>Ctrl K</kbd>
        </label>
        <nav className="primary-navigation" aria-label={t('Conversar e criar')}>
          <div className="nav-section-label">{t('Conversar e criar')}</div>
          <button className={view === 'chat' ? 'active' : ''} onClick={() => setView('chat')}><MessageSquare size={17} /> {t('Assistente IA')}</button>
          <button className={view === 'video' ? 'active' : ''} onClick={() => setView('video')}><Film size={17} /> {t('Estúdio de vídeos')}</button>
          <button className={view === 'software' ? 'active' : ''} onClick={() => setView('software')}><Code2 size={17} /> {t('Fábrica de projetos')}</button>
          <div className="nav-section-label nav-section-spaced">{t('Biblioteca')}</div>
          <button className={view === 'memory' ? 'active' : ''} onClick={() => setView('memory')}><Brain size={17} /> {t('Memória')}</button>
          <div className="nav-section-label nav-section-spaced">{t('Sua conta')}</div>
          <button className={view === 'plans' ? 'active' : ''} onClick={() => setView('plans')}><CreditCard size={17} /> {t('Planos e assinatura')}</button>
        </nav>
        {view === 'chat' && (
          <section className="sidebar-conversations" aria-label={t('Conversas recentes')}>
            <div className="sidebar-section-head">
              <span>{t('Conversas recentes')}</span>
              <button type="button" className="sidebar-new-chat" onClick={startNewChat} title={t('Nova conversa')}><Plus size={15} /></button>
            </div>
            <div className="sidebar-conversation-list">
              {filteredChatSessions.length === 0 ? (
                <p className="sidebar-empty">{t('Suas conversas aparecerão aqui.')}</p>
              ) : (
                filteredChatSessions.map((s) => (
                  <div key={s.id} className={`chat-session-item ${activeChatId === s.id ? 'active' : ''}`}>
                    <button type="button" onClick={() => openChatSession(s.id)}>
                      <b>{s.title}</b>
                      <small>{s.messageCount} {locale === 'pt-BR' ? 'mensagens' : 'messages'}</small>
                    </button>
                    <button type="button" className="icon-danger" title="Excluir conversa" onClick={() => deleteChatSession(s.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
        <div className="sidebar-bottom">
          <div className="user-mini">
            <div className="avatar">{(session.email[0] || 'C').toUpperCase()}</div>
            <div><b>{session.email}</b><small>{planName}</small></div>
          </div>
          <button className="nav-button" onClick={logout}><LogOut size={16} /> Sair</button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button type="button" className="model-switcher" onClick={() => setView('chat')} aria-label={t('Assistente inteligente')}>
            <span className="model-switcher-mark"><img src={`${BASE_URL}logo-max-ia.svg`} alt="" /></span>
            <span className="model-switcher-copy"><b>{brand.name}</b><small>{t('IA na nuvem')}</small></span>
            <ChevronDown size={14} />
          </button>
          <div className="top-actions">
            <button className="install-button" onClick={() => void refreshDataRef.current?.()} title={t('Atualizar dados')}><RefreshCw size={15} /> {t('Atualizar dados')}</button>
            <button className="install-button" onClick={installApp}><UploadCloud size={15} /> {t('Instalar aplicativo')}</button>
            <label className="region-picker" title={t('Localização detectada pelo fuso horário e idioma do dispositivo. Sem GPS.')}>
              <Globe size={15} />
              <select
                className="region-select"
                aria-label={t('Região')}
                value={regionPreference}
                onChange={(e) => updateRegionPreference(e.target.value as RegionPreference)}
              >
                <option value="auto">{t('Região automática')} · {region.flag} {region.label}</option>
                {REGION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.flag} {option.label}</option>)}
              </select>
              <span className="region-clock" title={`${t('Hora local')} · ${deviceTimeZone}`}>{localTime}</span>
            </label>
            <label className="language-picker" title={t('Idioma')}>
              <Languages size={15} />
              <select className="language-select" aria-label={t('Idioma')} value={localePreference} onChange={(e) => setLocalePreference(e.target.value as LocalePreference)}>
                <option value="auto">{t('Automático (dispositivo)')} · {LOCALE_OPTIONS.find((option) => option.value === locale)?.label}</option>
                {LOCALE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <div className="top-user-avatar" title={session.email}>{(session.email[0] || 'M').toUpperCase()}</div>
            <button className="mobile-logout" onClick={logout} title={t('Sair')}><LogOut size={15} /></button>
          </div>
        </header>

        <section className={view === 'chat' ? 'content content-chat' : 'content'}>
          <div className="welcome-row">
            <div>
              <div className="eyebrow">CENTRAL DE CRIAÇÃO</div>
              <h2>{view === 'chat' ? 'Assistente inteligente' : view === 'video' ? 'Estúdio de vídeos' : view === 'software' ? 'Fábrica de projetos' : view === 'memory' ? 'Memória autorizada' : 'Planos e assinatura'}</h2>
              <p className="muted">
                {view === 'chat' ? 'Converse por texto ou voz com a IA e mantenha seu histórico salvo.' : view === 'video' ? 'Transforme uma descrição em um projeto audiovisual real.' : view === 'software' ? 'Crie, edite, visualize e exporte em ZIP sites, SaaS e aplicativos PWA.' : view === 'memory' ? 'Guarde informações que a IA só usa quando você autorizar.' : 'Acompanhe seu acesso e escolha quando continuar.'}
              </p>
            </div>
            <div className="plan-chip"><ShieldCheck size={15} /><span>{planName}</span></div>
          </div>

          {subscription && (
            <div className="usage-strip">
              <div>
                <Clock3 size={17} />
                <span>
                  {subscription.planId === 'TRIAL'
                    ? subscription.status === 'not_started'
                      ? t('A contagem começa quando uma tarefa real termina com sucesso.')
                      : `Teste grátis: aproximadamente ${trialRemaining} min restantes`
                    : ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND', 'VIDEO_PRO'].includes(subscription.planId)
                      ? `Assinatura ativa até ${new Date(subscription.expiresAt).toLocaleString(locale)}`
                      : 'Período de acesso encerrado'}
                </span>
              </div>
              <button onClick={() => setView('plans')}>{['BRONZE', 'SILVER', 'GOLD', 'DIAMOND', 'VIDEO_PRO'].includes(subscription.planId) ? 'Ver assinatura' : 'Ver planos'}</button>
            </div>
          )}

          {error && <div className="alert"><span>{error}</span><button onClick={() => setError('')}><X size={16} /></button></div>}
          {notice && <div className="notice-banner"><span>{notice}</span><button onClick={() => setNotice('')}><X size={16} /></button></div>}

          {view === 'chat' && (
            <div className="chat-layout chat-layout-single">
              <div className="chat-panel panel">
                <div className="panel-heading">
                  <div className="icon-tile"><Bot size={20} /></div>
                  <div><b>{brand.name.toUpperCase()}</b><small>{t('Assistente inteligente')} · {locale}</small></div>
                  <label className="memory-toggle"><input type="checkbox" checked={useMemory} onChange={(e) => setUseMemory(e.target.checked)} /> {t('Usar memória')}</label>
                  <span className="memory-toggle">IA processada online</span>
                  <span className="live-pill">{t('Conectado à nuvem')}</span>
                </div>
                <div className="chat-messages">
                  {messages.length === 0 && (
                    <div className="empty-state">
                      <div className="orb"><Sparkles size={28} /></div>
                      <h3>{t('Como posso ajudar você hoje?')}</h3>
                      <p>{t('Converse, crie e transforme suas ideias em realidade.')}</p>
                      <div className="suggestions suggestion-grid">
                        <button onClick={() => setMessage('Ajude-me a planejar um vídeo profissional.')}><Film size={16} /><span>{t('Planejar um vídeo')}</span></button>
                        <button onClick={() => setView('software')}><Code2 size={16} /><span>{t('Criar um site ou aplicativo')}</span></button>
                        <button onClick={() => setMessage('Organize minhas ideias em um projeto passo a passo.')}><Brain size={16} /><span>{t('Organizar minhas ideias')}</span></button>
                      </div>
                    </div>
                  )}
                  {messages.map((m, i) => (
                    <div key={i} className={`bubble ${m.role}`}>
                      <div className="bubble-head">
                        <small>{m.role === 'user' ? t('Você').toUpperCase() : brand.name.toUpperCase()}</small>
                        {m.role === 'assistant' && (
                          <button type="button" className="speak-btn" onClick={() => speakText(m.content, i)} title={speakingIndex === i ? 'Parar leitura' : 'Ouvir resposta'}>
                            {speakingIndex === i ? <Square size={12} /> : <Volume2 size={13} />}
                          </button>
                        )}
                      </div>
                      <p>{m.role === 'assistant' ? m.content.replace(/MAX AI/gi, 'Tavunor AI') : m.content}</p>
                    </div>
                  ))}
                  {busy && <div className="typing">{brand.name} {t('está pensando...')}</div>}
                </div>
                <form className="composer" onSubmit={sendMessage}>
                  <div className="composer-tool-wrap">
                    <button type="button" className="composer-add" aria-label={t('Ferramentas')} aria-expanded={toolsOpen} onClick={() => setToolsOpen(!toolsOpen)}>
                      <Plus size={19} />
                    </button>
                    {toolsOpen && (
                      <div className="composer-tools-menu">
                        <button type="button" onClick={() => { setView('video'); setToolsOpen(false); }}><Film size={16} /> {t('Criar vídeo')}</button>
                        <button type="button" onClick={() => { setView('software'); setToolsOpen(false); }}><Code2 size={16} /> {t('Criar site ou app')}</button>
                        <button type="button" onClick={() => { setUseMemory(true); setToolsOpen(false); }}><Brain size={16} /> {t('Ativar memória nesta conversa')}</button>
                      </div>
                    )}
                  </div>
                  <input
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={listening ? t('Ouvindo... fale agora em português') : t('Escreva uma mensagem para a Tavunor AI...')}
                    aria-label={t('Enviar mensagem')}
                  />
                  <button
                    type="button"
                    className={`round-action ${listening ? 'listening' : ''}`}
                    title={listening ? t('Parar gravação') : t('Falar por voz')}
                    aria-label={listening ? t('Parar gravação') : t('Falar por voz')}
                    onClick={toggleVoiceInput}
                  >
                    {listening ? <MicOff size={18} /> : <Mic size={18} />}
                  </button>
                  <button className="send-button" aria-label={t('Enviar mensagem')} title={t('Enviar mensagem')} disabled={busy || !message.trim()}><Send size={17} /></button>
                </form>
              </div>
            </div>
          )}

          {view === 'video' && (
            <div className="video-layout">
              <CloudVideoStudio
                title={title}
                setTitle={setTitle}
                prompt={prompt}
                setPrompt={setPrompt}
                videoStyle={videoStyle}
                setVideoStyle={setVideoStyle}
                t={t}
                imaConnected={imaStatus.connected}
                imaConnecting={imaBusy && imaAction === 'connect'}
                imaGenerating={imaBusy && imaAction === 'generate'}
                imaModels={imaStatus.freeVideoModels}
                selectedImaModelId={selectedImaModelId}
                setSelectedImaModelId={setSelectedImaModelId}
                imaNotice={imaNotice}
                onConnectIma={connectImaAccount}
                onDisconnectIma={disconnectImaAccount}
                onGenerateIma={generateImaVideo}
              />

              <div className="panel projects-panel">
                <div className="panel-heading">
                  <div><b>{t('Previous videos')}</b><small>{t('Previously saved projects')}</small></div>
                  <span className="count-pill">{projects.length}</span>
                </div>
                {projects.length === 0 ? (
                  <div className="empty-small">
                    <Film size={26} />
                    <p>{t('Your videos appear here')}</p>
                    <small>{t('Connect IMA and generate from this studio to save videos to this account.')}</small>
                  </div>
                ) : (
                  projects.map((p) => (
                    <article className="project-card" key={p.projectId}>
                      <div className="project-line">
                        <b>{p.title}</b>
                        <div className="project-line-actions">
                          <span className={`state ${p.status}`}>
                            {p.status === 'completed' ? t('Concluído') : p.status === 'processing' ? t('Processando') : p.status === 'queued' ? t('Na fila') : p.status === 'failed' ? t('Falhou') : t('Aguardando provedor')}
                          </span>
                          <button type="button" className="icon-danger" title={t('Excluir projeto')} onClick={() => deleteVideoProject(p.projectId)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <div className="progress"><span style={{ width: `${p.progress || 0}%` }} /></div>
                      <small>{formatTime(p.targetDurationSeconds)} • {p.style || 'cinematic'} • {p.progress || 0}%</small>
                      {p.providerWarning && <p className="tiny warning">{p.providerWarning}</p>}
                      {p.errorMessage && <p className="tiny error">{p.errorMessage}</p>}
                      {p.videoUrl && <><video className="project-video-preview" controls playsInline preload="metadata" src={p.videoUrl} /><button className="download-video" type="button" onClick={() => downloadProject(p)}><Download size={14} /> {t('Abrir / baixar vídeo')}</button></>}
                      {p.externalUrl && <a className="download-video" href={p.externalUrl} target="_blank" rel="noopener noreferrer">{t('Open IMA Canvas')}</a>}
                    </article>
                  ))
                )}
              </div>
            </div>
          )}

          {view === 'software' && (
            <div className="software-layout">
              <form className="panel software-builder" onSubmit={createSoftware}>
                <div className="panel-heading">
                  <div className="icon-tile"><Code2 size={20} /></div>
                  <div><b>{t('Fábrica de projetos').toUpperCase()}</b><small>{t('Crie sites, SaaS e aplicativos web com arquivos editáveis e exportação ZIP.')}</small></div>
                  <span className="live-pill">{t('GUIADO')}</span>
                </div>
                <div className="software-type-grid">
                  <button type="button" className={softwareType === 'website' ? 'selected' : ''} onClick={() => setSoftwareType('website')}><Globe size={20} /><b>{t('Site')}</b><small>{t('Institucional, landing page ou portfólio')}</small></button>
                  <button type="button" className={softwareType === 'saas' ? 'selected' : ''} onClick={() => setSoftwareType('saas')}><Layers3 size={20} /><b>SaaS</b><small>{t('Plataforma, painel e produto por assinatura')}</small></button>
                  <button type="button" className={softwareType === 'app' ? 'selected' : ''} onClick={() => setSoftwareType('app')}><Smartphone size={20} /><b>{t('Aplicativo')}</b><small>{t('Aplicativo web instalável (PWA)')}</small></button>
                </div>
                <label>{t('Nome do projeto')}<input required maxLength={90} value={softwareTitle} onChange={(e) => setSoftwareTitle(e.target.value)} placeholder={t('Ex.: Minha loja, sistema de agendamento...')} /></label>
                <label>{t('O que esse projeto precisa fazer?')}<textarea required minLength={20} maxLength={5000} rows={4} value={softwareObjective} onChange={(e) => setSoftwareObjective(e.target.value)} placeholder={t('Explique o problema que resolve, como será usado e quais telas ou funções precisa ter...')} /></label>
                <label>{t('Quem vai usar?')}<input maxLength={600} value={softwareAudience} onChange={(e) => setSoftwareAudience(e.target.value)} placeholder={t('Ex.: clientes, equipe interna, profissionais autônomos')} /></label>
                <label>{t('Funcionalidades desejadas')}<textarea rows={3} maxLength={1800} value={softwareFeatures} onChange={(e) => setSoftwareFeatures(e.target.value)} placeholder={t('Uma por linha: cadastro, painel, busca, relatórios, agendamento...')} /></label>
                <label>{t('Preferência de tecnologia')}
                  <select value={softwareStack} onChange={(e) => setSoftwareStack(e.target.value)}>
                    <option>HTML, CSS e JavaScript</option>
                    <option>React e TypeScript</option>
                    <option>Next.js e TypeScript</option>
                    <option>Vue e TypeScript</option>
                  </select>
                </label>
                <p className="tiny success">{t('A Fábrica envia a tarefa com segurança para os modelos de programação hospedados na nuvem da Tavunor AI. Nada precisa ser instalado no computador.')}</p>
                <div className="software-guidance">
                  <b><Rocket size={16} /> {t('Fluxo da Fábrica')}</b>
                  <ol>
                    <li>{t('Descreva o site, SaaS ou aplicativo desejado.')}</li>
                    <li>{t('Revise e edite os arquivos diretamente no navegador.')}</li>
                    <li>{t('Visualize a prévia ao vivo (quando houver')} <code>index.html</code>).</li>
                    <li>{t('Exporte o projeto completo em ZIP pronto para publicar.')}</li>
                  </ol>
                </div>
                <button className="primary" disabled={busy || softwareTitle.trim().length < 2 || softwareObjective.trim().length < 20}><Sparkles size={17} />{busy ? t('Preparando seu projeto...') : t('Criar projeto de software')}</button>
              </form>

              <div className="panel software-results">
                <div className="panel-heading"><div><b>{t('Meus projetos de software').toUpperCase()}</b><small>{t('Histórico, editor, prévia e exportação ZIP')}</small></div><span className="count-pill">{softwareProjects.length}</span></div>
                {softwareProjects.length > 0 && (
                  <>
                    <div className="software-search">
                      <Search size={14} />
                      <input value={softwareSearch} onChange={(e) => setSoftwareSearch(e.target.value)} placeholder={t('Filtrar projetos por nome ou tipo...')} />
                    </div>
                    <div className="software-history">
                      {filteredSoftware.map((project) => (
                        <div key={project.projectId} className={`software-history-row ${activeSoftware?.projectId === project.projectId ? 'active' : ''}`}>
                          <button type="button" className="software-history-select" onClick={() => openSoftwareProject(project)}>
                            <span>{project.projectType === 'website' ? <Globe size={15} /> : project.projectType === 'saas' ? <Layers3 size={15} /> : <Smartphone size={15} />}</span>
                            <b>{project.title}</b>
                            <small>{new Date(project.createdAt).toLocaleDateString(locale)}</small>
                          </button>
                          <button type="button" className="icon-danger" title="Excluir projeto" onClick={() => deleteSoftwareProject(project.projectId)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {!activeSoftware ? (
                  <div className="empty-small"><FileCode2 size={28} /><p>{t('Depois de criar ou selecionar um projeto, os arquivos, prévia e ZIP aparecerão aqui.')}</p></div>
                ) : (
                  <div className="software-output">
                    <div className="software-output-head">
                      <div>
                        <span className="eyebrow">PROJETO GERADO • {activeSoftware.projectType.toUpperCase()}</span>
                        <h3>{activeSoftware.title}</h3>
                        <p>{activeSoftware.summary}</p>
                      </div>
                      <button className="download-video" type="button" onClick={() => downloadSoftware(activeSoftware)}><Download size={15} /> {t('Baixar ZIP')}</button>
                    </div>
                    {activeSoftware.generationMode === 'demo-template' && <p className="tiny warning">Este é um projeto demonstrativo antigo. Novos projetos são gerados pela IA na nuvem da Tavunor AI.</p>}
                    {activeSoftware.generationMode === 'cloud-ai' && <p className="tiny muted">Gerado pela IA na nuvem da Tavunor AI. Os arquivos foram salvos na sua conta.</p>}

                    <div className="software-tabs">
                      <button type="button" className={softwareTab === 'code' ? 'active' : ''} onClick={() => setSoftwareTab('code')}><FileCode2 size={14} /> {t('Arquivos & Editor')}</button>
                      {previewHtml && <button type="button" className={softwareTab === 'preview' ? 'active' : ''} onClick={() => setSoftwareTab('preview')}><Eye size={14} /> {t('Prévia ao vivo')}</button>}
                    </div>

                    {softwareTab === 'preview' && previewHtml ? (
                      <div className="software-preview-wrap">
                        <iframe title="Prévia do projeto" className="software-preview-frame" sandbox="allow-scripts" srcDoc={previewHtml} />
                      </div>
                    ) : (
                      <div className="software-section" style={{ marginTop: 10, borderTop: 0, paddingTop: 0 }}>
                        <div className="software-file-browser">
                          <div className="software-file-list">
                            {activeSoftware.files?.map((file) => (
                              <button type="button" key={file.path} className={selectedSoftwareFile === file.path ? 'active' : ''} onClick={() => selectSoftwareFile(file)}>
                                <FileCode2 size={14} />{file.path}
                              </button>
                            ))}
                          </div>
                          <div className="software-editor-col">
                            <div className="software-editor-bar">
                              <span>{selectedSoftwareFile || 'Nenhum arquivo selecionado'}</span>
                              <div>
                                <button type="button" onClick={copyCurrentCode} disabled={!selectedSoftwareFile}><Copy size={13} /> Copiar</button>
                                <button type="button" onClick={saveSoftwareFile} disabled={busy || !selectedSoftwareFile}><Save size={13} /> Salvar</button>
                              </div>
                            </div>
                            <textarea
                              className="software-code-editor"
                              value={fileDraft}
                              onChange={(e) => setFileDraft(e.target.value)}
                              spellCheck={false}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="software-section"><b>{t('Arquitetura')}</b><ul>{activeSoftware.architecture?.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
                    <div className="software-section"><b>{t('Passo a passo')}</b><ol className="software-steps">{activeSoftware.steps?.map((step, index) => <li key={index}><b>{index + 1}. {step.title}</b><span>{step.description}</span></li>)}</ol></div>
                    <div className="software-section"><b>{t('Como executar')}</b><ul>{activeSoftware.runInstructions?.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
                    <div className="software-section"><b>{t('Como publicar')}</b><ol>{activeSoftware.deployInstructions?.map((item, index) => <li key={index}>{item}</li>)}</ol></div>
                    {activeSoftware.limitations?.length > 0 && <div className="software-notes"><b>{t('Antes de colocar no ar')}</b><ul>{activeSoftware.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
                  </div>
                )}
              </div>
            </div>
          )}

          {view === 'memory' && (
            <div className="panel memory-panel">
              <div className="panel-heading"><div className="icon-tile"><Brain size={20} /></div><div><b>{t('Memória autorizada').toUpperCase()}</b><small>{t('Você controla o que fica salvo e quando a IA pode usar.')}</small></div></div>
              <form onSubmit={addMemory} className="memory-form">
                <textarea rows={3} value={memoryDraft} onChange={(e) => setMemoryDraft(e.target.value)} placeholder="Ex.: Prefiro respostas em tópicos e vídeos em formato horizontal." />
                <button className="primary" disabled={!memoryDraft.trim()}><Check size={16} /> {t('Salvar memória')}</button>
              </form>
              <div className="memory-list">
                {memories.length === 0 ? <div className="empty-small">{t('Nenhuma memória salva ainda.')}</div> : memories.map((item) => (
                  <article className="memory-item" key={item.id}>
                    <p>{item.content}</p>
                    <button onClick={() => deleteMemory(item.id)} title="Excluir memória"><Trash2 size={15} /></button>
                  </article>
                ))}
              </div>
              <p className="tiny muted">A memória fica vinculada à sua conta. Marque “Usar memória” no chat para autorizar seu uso naquela solicitação.</p>
            </div>
          )}


                    {view === 'plans' && (
            <div className="plans-page">
              <div className="panel current-plan-panel">
                <div>
                  <div className="eyebrow">{t('Plano atual').toUpperCase()}</div>
                  <h3>{planName}</h3>
                  <p className="muted">
                    {subscription?.planId === 'TRIAL'
                      ? subscription.status === 'not_started'
                        ? 'Sua oferta de lançamento está disponível. As cinco horas começam na primeira tarefa real.'
                        : 'Chat e programação gratuitos por cinco horas. Restam aproximadamente ' + trialRemaining + ' minuto(s).'
                      : ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND', 'VIDEO_PRO'].includes(subscription?.planId)
                        ? 'Assinatura ativa até ' + (subscription?.expiresAt ? new Date(subscription.expiresAt).toLocaleString(locale) : '—')
                        : 'Seu período de avaliação terminou. Escolha um dos planos para continuar.'}
                  </p>
                </div>
                <div className="current-plan-usage">
                  <span><b>Interações:</b> {billing?.subscription?.usage?.interactions || 0}{billing?.plan?.interactionLimit === null ? ' · ilimitado' : ' / ' + (billing?.plan?.interactionLimit ?? 0)}</span>
                  {cloudVideoEnabled && <span><b>Vídeos:</b> {billing?.subscription?.usage?.videos || 0}{billing?.plan?.videoLimit === null ? ' · ilimitado' : ' / ' + (billing?.plan?.videoLimit ?? 0)}</span>}
                  <span><b>Projetos ativos:</b> {billing?.plan?.maxActiveProjects === null ? 'ilimitados' : billing?.plan?.maxActiveProjects ?? '—'}</span>
                </div>
              </div>

              <section className="launch-offer-card plan-launch-offer">
                <div className="launch-offer-kicker"><Sparkles size={14} /> OFERTA ESPECIAL DE LANÇAMENTO</div>
                <div className="launch-offer-heading">
                  <div><h3>Experimente a Tavunor AI sem pagar nada</h3><p>É como experimentar o Diamante por cinco horas.</p></div>
                  <strong>R$ 0,00</strong>
                </div>
                <div className="launch-offer-benefits">
                  <span><Check size={15} /> Chat e programação completos</span>
                  <span><Check size={15} /> Fábrica de sites, SaaS e aplicativos</span>
                  <span><Check size={15} /> Chat e programação sem limite de interações durante o teste</span>
                  <span><Check size={15} /> Sem cartão e sem cobrança</span>
                </div>
                <small>
                  {subscription?.planId === 'TRIAL' && subscription.status === 'not_started'
                    ? 'Sua oferta está liberada. O prazo começa quando você concluir a primeira tarefa real.'
                    : subscription?.planId === 'TRIAL' && subscription.status === 'trial'
                      ? 'Seu período gratuito termina em ' + (subscription.trialEndsAt ? new Date(subscription.trialEndsAt).toLocaleString(locale) : 'cinco horas após o início') + '.'
                      : 'Disponível uma única vez por conta elegível; contas que já utilizaram o teste não recebem um novo período.'}
                </small>
              </section>

              <section className="paid-plans-section">
                <div className="plans-section-heading">
                  <div><div className="eyebrow">PLANOS PAGOS · 30 DIAS</div><h3>Escolha o nível ideal para você</h3></div>
                  <span>Todos incluem chat e programação na nuvem. Vídeos aparecem quando o motor for ativado.</span>
                </div>
                <div className="paid-plans-grid">
                  {availablePlans.map((plan: any) => (
                    <article className={'paid-plan-card ' + (plan.id === 'DIAMOND' ? 'diamond-plan' : '')} key={plan.id}>
                      {plan.id === 'DIAMOND' && <span className="plan-featured-label">PLANO COMPLETO</span>}
                      <div className="paid-plan-name">{plan.name}</div>
                      <div className="paid-plan-price">
                        {Number(plan.priceBRL).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                        <small>/ 30 dias</small>
                      </div>
                      <div className="paid-plan-limits">
                        <span><b>Interações:</b> {plan.interactionLimit?.toLocaleString('pt-BR') ?? 'Ilimitadas'}</span>
                        {cloudVideoEnabled && <span><b>Vídeos:</b> {plan.videoLimit ?? 'Ilimitados'}</span>}
                        <span><b>Projetos ativos:</b> {plan.maxActiveProjects ?? 'Ilimitados'}</span>
                      </div>
                      <ul>
                        {(plan.features || []).filter((feature: string) => cloudVideoEnabled || !/vídeo/i.test(feature)).map((feature: string) => <li key={feature}><Check size={14} /> {feature}</li>)}
                      </ul>
                      <button
                        className="primary"
                        type="button"
                        onClick={() => startPayment(plan.id)}
                        disabled={paymentBusy || paymentMethod?.available !== true}
                      >
                        <Wallet size={15} /> {paymentBusy ? 'Preparando...' : 'Pagar por transferência'}
                      </button>
                      {paymentMethod?.available !== true && <small className="plan-payment-note">{paymentMethod?.message || 'O recebimento por transferência ainda não foi configurado pelo proprietário.'}</small>}
                    </article>
                  ))}
                </div>
              </section>

              {charge && (
                <div className="charge-box">
                  <b>Solicitação #{charge.paymentId?.slice(0, 8)}</b>
                  <p>Plano: {charge.planName || charge.planId} · Valor: R$ {Number(charge.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                  <p>Status: <strong>{charge.status === 'APPROVED' ? 'Pago e assinatura ativada' : charge.status === 'REJECTED' ? 'Recusado' : charge.status === 'REVIEW_REQUIRED' ? 'Aviso enviado • aguardando conferência' : charge.status === 'AWAITING_BANK_TRANSFER' ? 'Aguardando transferência' : 'Pendente'}</strong></p>
                  <p>{charge.instructions}</p>
                  {charge.provider === 'sicoob_bank_transfer' && charge.bankDetails && (
                    <div className="bank-transfer-details">
                      <h4>Dados da conta para transferência</h4>
                      <p><b>Banco:</b> {charge.bankDetails.bankName} · código {charge.bankDetails.bankCode}</p>
                      <p><b>Agência:</b> {charge.bankDetails.agency}</p>
                      <p><b>Conta:</b> {charge.bankDetails.accountNumber} · {charge.bankDetails.accountType}</p>
                      <p><b>Titular:</b> {charge.bankDetails.accountHolderName}</p>
                      <p><b>CPF/CNPJ:</b> {charge.bankDetails.accountHolderDocument}</p>
                      <p><b>Referência:</b> {charge.reference || charge.paymentId}</p>
                      <button type="button" className="secondary" onClick={copyBankTransferDetails}><Copy size={14} /> Copiar dados bancários</button>
                      {charge.status === 'AWAITING_BANK_TRANSFER' && (
                        <button type="button" className="primary" disabled={paymentBusy} onClick={notifyTransferMade}>
                          {paymentBusy ? 'Enviando aviso...' : 'Já fiz a transferência'}
                        </button>
                      )}
                      {charge.status === 'REVIEW_REQUIRED' && <p className="tiny muted">Seu aviso já foi recebido. Aguarde o proprietário conferir o crédito no extrato.</p>}
                      {charge.status !== 'APPROVED' && (
                        <button type="button" className="secondary" disabled={paymentBusy} onClick={checkPaymentStatus}>Verificar confirmação da transferência</button>
                      )}
                      {charge.status === 'APPROVED' && <p className="tiny success">Pagamento confirmado. Sua assinatura de 30 dias está ativa.</p>}
                    </div>
                  )}
                </div>
              )}

              <div className="panel plan-info">
                <div className="icon-tile"><CreditCard size={20} /></div>
                <h3>Como funciona</h3>
                <p>O teste grátis de lançamento dura cinco horas e libera as funções e franquias do Diamante. Criar conta, entrar ou consultar seu plano não inicia nem consome esse período.</p>
                <p>As assinaturas previstas duram 30 dias. Os planos e limites serão ativados somente para os recursos efetivamente disponíveis.</p>
                <p>Os vídeos são solicitados dentro da Tavunor AI. Cada cliente conecta a própria conta IMA; a plataforma só inicia modelos explicitamente listados com custo zero e salva o andamento no histórico desta conta. Se o IMA não apresentar modelo gratuito, a geração fica bloqueada.</p>
                <p>As mensalidades podem ser pagas por transferência bancária para a conta Sicoob. Não há cobrança automática: o cliente transfere a cada renovação e o proprietário confirma o crédito no extrato para liberar 30 dias.</p>
              </div>
            </div>
          )}

          <footer className="footer"><span>{brand.name} • versão 1.1.0</span><span>Dados e pagamentos protegidos no backend</span></footer>
        </section>
      </main>
    </div>
  );
}
