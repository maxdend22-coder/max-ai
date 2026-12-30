import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity, AlertTriangle, BadgeCheck, Banknote, Ban, Check, CheckCircle2, Code2,
  CreditCard, Download, Film, KeyRound, LayoutDashboard, LogOut, PlugZap, RefreshCw,
  Save, Search, Shield, Users, X,
} from 'lucide-react';
import { auth, googleProvider, supabase } from './firebase';

type Session = { uid: string; email: string; token?: string; demo?: boolean };
type IntegrationItem = { id: string; name: string; category: string; configured: boolean; mode: string; requiredEnv: string[]; note: string };
type AdminUser = { uid: string; email: string; role: 'owner' | 'client'; disabled: boolean; createdAt: number | null; subscription: { planId: string; status: string; expiresAt?: number | null; trialEndsAt?: number | null } };
type ReceivingAccount = { agency: string; accountNumber: string; accountType: 'corrente'; businessAccountEligible: boolean; pixKey: string; pixKeyType: 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria'; pixAutomaticContracted: boolean; updatedAt?: number; connected?: boolean };

const BASE_URL = import.meta.env.BASE_URL || '/';
const DEFAULT_API = import.meta.env.DEV
  ? 'http://localhost:8080'
  : (typeof window !== 'undefined' ? window.location.origin : 'https://configure-api-url.invalid');
const API = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API).replace(/\/$/, '');
const DEMO_ENABLED = import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE !== 'false';

async function request<T>(path: string, session: Session, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(init.headers as Record<string, string> || {}) };
  if (session.token) headers.authorization = `Bearer ${session.token}`;
  if (session.demo) { headers['x-demo-user'] = session.uid; headers['x-demo-role'] = 'owner'; }
  const response = await fetch(`${API}/api${path}`, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || `Erro HTTP ${response.status}`);
  return body as T;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [register, setRegister] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [data, setData] = useState<any>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('max IA');
  const [tagline, setTagline] = useState('Sua inteligência artificial de criação');
  const [primaryColor, setPrimaryColor] = useState('#06b6d4');
  const [voiceLang, setVoiceLang] = useState('pt-BR');
  const [personality, setPersonality] = useState('Analítica, criativa e em português brasileiro.');
  const [view, setView] = useState<'overview' | 'users' | 'payments' | 'projects' | 'integrations' | 'settings'>('overview');
  const [saving, setSaving] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [receivingAccount, setReceivingAccount] = useState<ReceivingAccount>({ agency: '', accountNumber: '', accountType: 'corrente', businessAccountEligible: false, pixKey: '', pixKeyType: 'aleatoria', pixAutomaticContracted: false });

  useEffect(() => {
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function installApp() {
    if (installPrompt) { await installPrompt.prompt(); setInstallPrompt(null); }
    else setNotice('No Chrome: abra o menu do navegador e escolha “Instalar max IA Dono” ou “Adicionar à tela inicial”.');
  }

  useEffect(() => {
    if (supabase) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, authSession) => {
        setFirebaseUser(null);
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

  async function login(e: FormEvent) {
    e.preventDefault(); setAuthError(''); setAuthNotice('');
    try {
      if (supabase) {
        const result = register
          ? await supabase.auth.signUp({
              email: email.trim(),
              password,
              options: { emailRedirectTo: window.location.origin },
            })
          : await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error) throw result.error;
        if (!result.data.session) {
          setAuthNotice('Conta criada. Confira seu e-mail para confirmar o cadastro. Depois volte ao painel e entre com a mesma senha. O acesso OWNER só é concedido pelo servidor ao e-mail autorizado.');
          return;
        }
        setSession({
          uid: result.data.user?.id || result.data.session.user.id,
          email: result.data.user?.email || email,
          token: result.data.session.access_token,
        });
        return;
      }
      if (register) throw new Error('O primeiro cadastro do proprietário exige Supabase Auth configurado no Preview.');
      if (!auth) throw new Error('Configure o Supabase Auth no ambiente Preview ou o Firebase no ambiente legado.');
      const result = await signInWithEmailAndPassword(auth, email, password);
      setSession({ uid: result.user.uid, email: result.user.email || email, token: await result.user.getIdToken() });
    } catch (e: any) { setAuthError(e.message); }
  }
  async function resendConfirmation() {
    if (!supabase) return;
    const targetEmail = email.trim();
    setAuthError(''); setAuthNotice('');
    if (!targetEmail) { setAuthError('Informe o e-mail do proprietário para reenviar a confirmação.'); return; }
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

  function demoLogin() { setSession({ uid: 'demo-owner', email: 'proprietario@demo.local', demo: true }); }

  async function load() {
    if (!session) return;
    setError('');
    try {
      const [overview, userList, receiving] = await Promise.all([
        request<any>('/owner/overview', session),
        request<AdminUser[]>('/owner/users', session),
        request<ReceivingAccount>('/owner/receiving-account-config', session),
      ]);
      setData(overview);
      setUsers(userList);
      setReceivingAccount({
        agency: receiving.agency || '',
        accountNumber: receiving.accountNumber || '',
        accountType: 'corrente',
        businessAccountEligible: receiving.businessAccountEligible === true,
        pixKey: receiving.pixKey || '',
        pixKeyType: receiving.pixKeyType || 'aleatoria',
        pixAutomaticContracted: receiving.pixAutomaticContracted === true,
        updatedAt: receiving.updatedAt,
      });
      setName(overview.config.brand.name);
      setTagline(overview.config.brand.tagline);
      setPrimaryColor(overview.config.brand.primaryColor || '#06b6d4');
      setVoiceLang(overview.config.brand.voiceLang || 'pt-BR');
      setPersonality(overview.config.brand.personality || '');
    } catch (e: any) { setError(e.message); }
  }
  useEffect(() => {
    if (!session) return;
    load();
    const t = window.setInterval(load, 15000);
    return () => window.clearInterval(t);
  }, [session]);

  async function updateUser(uid: string, payload: Record<string, any>, successMessage: string) {
    if (!session) return;
    setSaving(true); setNotice(''); setError('');
    try {
      await request(`/owner/users/${encodeURIComponent(uid)}`, session, { method: 'PATCH', body: JSON.stringify(payload) });
      setNotice(successMessage);
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function downloadFile(urlPath: string, fallbackName: string) {
    if (!session) return;
    try {
      const headers: Record<string, string> = {};
      if (session.token) headers.authorization = `Bearer ${session.token}`;
      if (session.demo) { headers['x-demo-user'] = session.uid; headers['x-demo-role'] = 'owner'; }
      const response = await fetch(`${API}/api${urlPath}`, { headers });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message || `Falha no download (HTTP ${response.status}).`);
      }
      const disposition = response.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      const fileName = match?.[1] || fallbackName;
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e: any) { setError(e.message); }
  }

  async function saveBrand(e: FormEvent) {
    e.preventDefault(); if (!session) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await request('/owner/brand', session, { method: 'PUT', body: JSON.stringify({ name, tagline, primaryColor, voiceLang, personality }) });
      setNotice('Identidade da plataforma atualizada.');
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function saveReceivingAccount(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await request<{ ok: boolean; connected: boolean; config: ReceivingAccount }>('/owner/receiving-account-config', session, {
        method: 'PUT',
        body: JSON.stringify(receivingAccount),
      });
      setReceivingAccount(result.config);
      setNotice('Dados da conta Sicoob salvos. A API ainda não está conectada nem homologada.');
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut();
    else if (firebaseUser && auth) await signOut(auth);
    setSession(null); setData(null); setUsers([]); setError(''); setNotice('');
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.email.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q) || u.role.includes(q));
  }, [users, userSearch]);

  if (!session) {
    return (
      <div className="login-shell">
        <div className="login-card">
          <img className="brand-preview-lockup" src={`${BASE_URL}brand-preview.svg`} alt="MAX AI — Inteligência Artificial" />
          <div className="eyebrow">ACESSO RESTRITO • ADMINISTRAÇÃO</div>
          <h1>max IA <span>OWNER</span></h1>
          <p>{register
            ? 'Crie a conta usando o e-mail autorizado do proprietário. O servidor valida a lista OWNER_EMAILS e só então concede acesso administrativo.'
            : 'Entre com a conta autorizada do proprietário para administrar usuários, planos, pagamentos e integrações do sistema.'}</p>
          <form onSubmit={login}>
            <input type="email" required autoComplete="email" placeholder="E-mail do proprietário" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input type="password" required autoComplete={register ? 'new-password' : 'current-password'} placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} />
            {authError && <div className="alert">{authError}</div>}
            {authNotice && <div className="notice">{authNotice}</div>}
            <button className="primary">{register ? 'Criar conta do proprietário' : 'Entrar no painel'}</button>
          </form>
          {supabase && <button className="secondary" type="button" onClick={() => { setRegister(!register); setAuthError(''); setAuthNotice(''); }}>
            {register ? 'Já tenho conta — voltar ao login' : 'Primeiro acesso? Criar conta'}
          </button>}
          {supabase && <button className="secondary" type="button" onClick={resendConfirmation}>Reenviar confirmação por e-mail</button>}
          {!supabase && auth && <button className="secondary" onClick={() => { if (auth) signInWithPopup(auth, googleProvider).catch((e) => setAuthError(e.message)); }}>Continuar com Google</button>}
          {DEMO_ENABLED && <button className="ghost" onClick={demoLogin}>Abrir demonstração do proprietário</button>}
          <small>O modo demo só funciona em desenvolvimento e não concede acesso em produção.</small>
        </div>
      </div>
    );
  }

  const integrations: IntegrationItem[] = data?.integrations?.items || [];

  return (
    <div className="owner-shell">
      <aside className="owner-sidebar">
        <div className="owner-brand">
          <div className="owner-logo small"><img className="owner-brand-image" src={`${BASE_URL}logo-max-ia.svg`} alt="Logo max IA" /></div>
          <div><b>MAX AI</b><small>CONTROL CENTER</small></div>
        </div>
        <div className="owner-label">GESTÃO</div>
        <nav>
          <button className={view === 'overview' ? 'active' : ''} onClick={() => setView('overview')}><LayoutDashboard size={17} /> Visão geral</button>
          <button className={view === 'users' ? 'active' : ''} onClick={() => setView('users')}><Users size={17} /> Usuários e planos</button>
          <button className={view === 'payments' ? 'active' : ''} onClick={() => setView('payments')}><CreditCard size={17} /> Pagamentos</button>
          <button className={view === 'projects' ? 'active' : ''} onClick={() => setView('projects')}><Film size={17} /> Projetos</button>
          <button className={view === 'integrations' ? 'active' : ''} onClick={() => setView('integrations')}><PlugZap size={17} /> Integrações</button>
          <button className={view === 'settings' ? 'active' : ''} onClick={() => setView('settings')}><KeyRound size={17} /> Configurações</button>
        </nav>
        <div className="owner-account">
          <div className="owner-avatar">{session.email[0]?.toUpperCase() || 'O'}</div>
          <div><b>{session.email}</b><small>PROPRIETÁRIO</small></div>
          <button onClick={logout} title="Sair"><LogOut size={16} /></button>
        </div>
      </aside>

      <main className="owner-main">
        <header className="owner-top">
          <div><span className="live-dot" /> PAINEL DE CONTROLE <span className="slash">/</span> {view.toUpperCase()}</div>
          <div className="owner-top-actions">
            <button className="refresh" onClick={installApp}>Instalar aplicativo</button>
            <button className="refresh" onClick={load}><RefreshCw size={15} /> Atualizar</button>
          </div>
        </header>

        <section className="owner-content">
          <div className="owner-title">
            <div>
              <div className="eyebrow">MAX IA • OWNER SYSTEM</div>
              <h2>
                {view === 'overview' ? 'Visão geral' :
                 view === 'users' ? 'Usuários, permissões e planos' :
                 view === 'payments' ? 'Pagamentos e assinaturas' :
                 view === 'projects' ? 'Projetos de vídeo e software' :
                 view === 'integrations' ? 'Status das integrações' : 'Configurações da plataforma'}
              </h2>
              <p>Console interno privado do proprietário. Não distribuir nem publicar para clientes.</p>
            </div>
            <div className="owner-status"><Activity size={15} /> {data ? 'API conectada' : 'Conectando API'}</div>
          </div>

          {error && <div className="alert"><span>{error}</span><button onClick={() => setError('')}><X size={15} /></button></div>}
          {notice && <div className="notice"><Check size={15} />{notice}<button onClick={() => setNotice('')}><X size={14} /></button></div>}
          {!data && <div className="owner-panel loading">Carregando dados do painel... {error && <button onClick={load}>Tentar novamente</button>}</div>}

          {data && view === 'overview' && (
            <>
              <div className="stat-grid">
                <div className="stat-card"><div className="stat-icon cyan"><Users size={19} /></div><small>CONTAS CADASTRADAS</small><strong>{data.stats.users}</strong><span>{data.stats.activeProUsers || 0} MAX AI Completo • {data.stats.suspendedUsers || 0} suspenso(s)</span></div>
                <div className="stat-card"><div className="stat-icon violet"><Film size={19} /></div><small>PROJETOS DE VÍDEO</small><strong>{data.stats.projects}</strong><span>Projetos registrados</span></div>
                <div className="stat-card"><div className="stat-icon violet"><Code2 size={19} /></div><small>PROJETOS DE SOFTWARE</small><strong>{data.stats.softwareProjects || 0}</strong><span>Sites, SaaS e aplicativos</span></div>
                <div className="stat-card"><div className="stat-icon amber"><Banknote size={19} /></div><small>PAGAMENTOS PENDENTES</small><strong>{data.stats.pendingPayments}</strong><span>{data.stats.configuredIntegrations}/{data.stats.totalIntegrations} integrações ativas</span></div>
              </div>
              <div className="owner-panel">
                <div className="panel-title"><div><b>ÚLTIMOS PAGAMENTOS</b><small>Acompanhamento do status das cobranças Pix.</small></div><button onClick={() => setView('payments')}>Ver todos</button></div>
                <PaymentsTable payments={data.payments.slice(0, 5)} />
              </div>
            </>
          )}

          {data && view === 'users' && (
            <div className="owner-panel">
              <div className="panel-title">
                <div><b>GERENCIAMENTO DE CONTAS</b><small>Altere planos, permissões (cliente/dono) e suspenda ou reative usuários.</small></div>
                <span className="count">{filteredUsers.length} usuário(s)</span>
              </div>
              <div className="owner-search">
                <Search size={14} />
                <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Buscar por e-mail, UID ou papel..." />
              </div>
              {filteredUsers.length === 0 ? (
                <div className="empty">Nenhum usuário encontrado.</div>
              ) : (
                <div className="users-list">
                  {filteredUsers.map((u) => (
                    <article className="user-row" key={u.uid}>
                      <div className="user-info">
                        <b>{u.email || u.uid}</b>
                        <small>UID: {u.uid.slice(0, 20)} • Plano: <strong>{u.subscription?.planId || 'TRIAL'}</strong> ({u.subscription?.status || 'trial'})</small>
                        <div className="user-badges">
                          <span className={`state ${u.role === 'owner' ? 'proof_sent' : ''}`}>{u.role === 'owner' ? 'PROPRIETÁRIO' : 'CLIENTE'}</span>
                          {u.disabled && <span className="state rejected">SUSPENSO</span>}
                        </div>
                      </div>
                      <div className="user-actions">
                        <button disabled={saving} className="action-chip pro" title="Use somente depois de confirmar a liquidação no extrato/Internet Banking Sicoob." onClick={() => updateUser(u.uid, { planId: 'VIDEO_PRO', durationHours: 720 }, `MAX AI Completo (30 dias) ativado após conferência bancária para ${u.email}.`)}>Ativar após conferir Pix</button>
                        <button disabled={saving} className="action-chip" onClick={() => updateUser(u.uid, { planId: 'TRIAL', durationHours: 5 }, `Novo teste grátis de 5h concedido para ${u.email}.`)}>Teste 5h</button>
                        {u.role === 'owner' ? (
                          <button disabled={saving} className="action-chip" onClick={() => updateUser(u.uid, { role: 'client' }, `Permissão atualizada para ${u.email}.`)}>
                            <Shield size={13} /> Tornar cliente
                          </button>
                        ) : (
                          <small className="tiny muted">Proprietário definido somente por OWNER_EMAILS no servidor.</small>
                        )}
                        <button disabled={saving} className={`action-chip ${u.disabled ? 'pro' : 'danger'}`} onClick={() => updateUser(u.uid, { disabled: !u.disabled }, u.disabled ? `Conta ${u.email} reativada.` : `Conta ${u.email} suspensa.`)}>
                          <Ban size={13} /> {u.disabled ? 'Reativar' : 'Suspender'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {data && view === 'payments' && (
            <div className="owner-panel">
              <div className="panel-title"><div><b>HISTÓRICO DE PAGAMENTOS</b><small>O plano será ativado automaticamente após a confirmação bancária.</small></div><span className="count">{data.payments.length} registros</span></div>
              <PaymentsTable payments={data.payments} />
            </div>
          )}

          {data && view === 'projects' && (
            <div className="owner-panel">
              <div className="panel-title"><div><b>FILA E HISTÓRICO DE VÍDEOS</b><small>Status dos projetos de todos os clientes.</small></div><span className="count">{data.projects.length} recentes</span></div>
              {data.projects.length === 0 ? <div className="empty">Nenhum projeto registrado.</div> : (
                <div className="project-list">
                  {data.projects.map((p: any) => (
                    <div className="project-row" key={p.projectId}>
                      <div><b>{p.title}</b><small>{p.email} • {new Date(p.createdAt).toLocaleString('pt-BR')}</small></div>
                      <span className={`state ${p.status}`}>{p.status}</span>
                      <div className="project-row-end">
                        <div className="mini-progress"><span style={{ width: `${p.progress || 0}%` }} /></div>
                        {p.status === 'completed' && <button className="action-chip" onClick={() => downloadFile(`/video/projects/${encodeURIComponent(p.projectId)}/download`, `max-ia-${p.projectId}.mp4`)}><Download size={12} /> MP4</button>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="panel-title software-owner-title"><div><b>PROJETOS DE SOFTWARE</b><small>Sites, SaaS e aplicativos criados pelos clientes.</small></div><span className="count">{data.softwareProjects?.length || 0} recentes</span></div>
              {!data.softwareProjects?.length ? <div className="empty">Nenhum projeto de software registrado.</div> : (
                <div className="project-list">
                  {data.softwareProjects.map((p: any) => (
                    <div className="project-row" key={p.projectId}>
                      <div><b>{p.title}</b><small>{p.email} • {String(p.projectType).toUpperCase()} • {p.fileCount || 0} arq. • {new Date(p.createdAt).toLocaleString('pt-BR')}</small></div>
                      <span className="state completed">{p.generationMode === 'local-qwen' ? 'Qwen local' : 'DEMO'}</span>
                      <button className="action-chip pro" onClick={() => downloadFile(`/software/projects/${encodeURIComponent(p.projectId)}/export`, `max-ia-${p.projectId}.zip`)}><Download size={12} /> ZIP</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {data && view === 'integrations' && (
            <div className="integrations-wrap">
              <div className="owner-panel">
                <div className="panel-title">
                  <div><b>DIAGNÓSTICO DO BACKEND</b><small>Nenhum segredo é exposto aqui — apenas o estado de configuração.</small></div>
                  <span className="count">{data.integrations?.environment?.nodeEnv}</span>
                </div>
                <div className="env-summary">
                  <span><b>Banco:</b> {data.integrations?.environment?.storageMode}</span>
                  <span><b>Worker embutido:</b> {data.integrations?.environment?.embeddedWorker ? 'Ativo' : 'Separado'}</span>
                  <span><b>Modo demo auth:</b> {data.integrations?.environment?.demoAuthEnabled ? 'Ligado (somente dev)' : 'Desligado'}</span>
                </div>
              </div>
              <form className="owner-panel merchant-connection settings-form" onSubmit={saveReceivingAccount}>
                <div className="panel-title">
                  <div>
                    <b>MINHA CONTA DE RECEBIMENTO · SICOOB</b>
                    <small>Informe a conta da sua empresa que receberá as mensalidades da MAX AI.</small>
                  </div>
                  <span className={receivingAccount.agency && receivingAccount.accountNumber && receivingAccount.pixKey ? 'state proof_sent' : 'state rejected'}>
                    {receivingAccount.agency && receivingAccount.accountNumber && receivingAccount.pixKey ? 'Dados informados • banco não conectado' : 'Preencha sua conta'}
                  </span>
                </div>
                <div className="env-summary"><span><b>Destino dos recebimentos:</b> sua conta Sicoob PJ</span><span><b>Plano:</b> R$ 180 / 30 dias</span><span><b>Modalidade:</b> Pix Automático</span></div>
                <p className="tiny muted">Preencha os dados da conta que receberá o dinheiro. Eles ficam protegidos no painel Owner e não aparecem no perfil público do cliente. A liquidação do Pix Automático é creditada pelo Sicoob diretamente na conta recebedora cadastrada no banco.</p>
                <label>Agência Sicoob / cooperativa (recebimento)
                  <input required maxLength={20} value={receivingAccount.agency} onChange={(e) => setReceivingAccount((old) => ({ ...old, agency: e.target.value }))} placeholder="Agência da sua conta Sicoob PJ" />
                </label>
                <label>Número da conta
                  <input required maxLength={30} value={receivingAccount.accountNumber} onChange={(e) => setReceivingAccount((old) => ({ ...old, accountNumber: e.target.value }))} placeholder="Conta que receberá os pagamentos" />
                </label>
                <label>Tipo de conta
                  <input value="Conta corrente empresarial (PJ)" readOnly aria-readonly="true" />
                </label>
                <label className="check"><input type="checkbox" checked={receivingAccount.businessAccountEligible} onChange={(e) => setReceivingAccount((old) => ({ ...old, businessAccountEligible: e.target.checked }))} /> Confirmo que esta é uma conta corrente empresarial (PJ), vinculada a CNPJ ativo e elegível ao Pix Automático no Sicoob.</label>
                <label>Chave Pix da conta recebedora
                  <input required maxLength={140} value={receivingAccount.pixKey} onChange={(e) => setReceivingAccount((old) => ({ ...old, pixKey: e.target.value }))} placeholder="CPF/CNPJ, e-mail, telefone ou chave aleatória" />
                </label>
                <label>Tipo da chave Pix
                  <select value={receivingAccount.pixKeyType} onChange={(e) => setReceivingAccount((old) => ({ ...old, pixKeyType: e.target.value as ReceivingAccount['pixKeyType'] }))}>
                    <option value="aleatoria">Chave aleatória</option><option value="cpf">CPF</option><option value="cnpj">CNPJ</option><option value="email">E-mail</option><option value="telefone">Telefone</option>
                  </select>
                </label>
                <label className="check"><input type="checkbox" checked={receivingAccount.pixAutomaticContracted} onChange={(e) => setReceivingAccount((old) => ({ ...old, pixAutomaticContracted: e.target.checked }))} /> Já contratei/ativei o Pix Automático no Internet Banking Empresarial para esta conta PJ.</label>
                <button className="primary" disabled={saving || !receivingAccount.agency.trim() || !receivingAccount.accountNumber.trim() || !receivingAccount.pixKey.trim() || !receivingAccount.businessAccountEligible}><Banknote size={16} /> Salvar conta de recebimento</button>
                <div className="owner-panel" style={{ marginTop: 12 }}>
                  <b>Como habilitar o recebimento recorrente sem API</b>
                  <ol className="tiny muted">
                    <li>Acesse o Internet Banking Empresarial do Sicoob e abra Pix → Pix Automático.</li>
                    <li>Contrate/ative o serviço para sua conta PJ.</li>
                    <li>Crie um contrato de cobrança de R$ 180 a cada 30 dias e envie ao cliente o QR Code ou Pix Copia e Cola gerado pelo próprio Sicoob.</li>
                    <li>O cliente precisa autorizar a recorrência no aplicativo do banco dele. Só depois a cobrança pode ocorrer.</li>
                    <li>Confira a liquidação no Internet Banking Sicoob antes de ativar ou renovar os 30 dias no painel de usuários.</li>
                  </ol>
                  <p className="tiny muted">Este é o caminho operacional do Internet Banking, sem API. O painel MAX AI ainda não recebe notificações automáticas do Sicoob; a confirmação e a ativação continuam manuais até a homologação de uma integração oficial.</p>
                </div>
                <p className="tiny muted">Não informe senha do Internet Banking, Client Secret, certificado A1/PFX, chave privada ou senha do certificado aqui. A agência, conta e chave Pix são apenas dados de identificação; salvar o formulário não cria cobranças nem conecta o banco.</p>
                <p className="tiny muted"><a href="https://www.sicoob.com.br/web/sicoob/pix-empresa/-/asset_publisher/WK8NR0J8ZKeS/content/id/303835498" target="_blank" rel="noreferrer">Passos oficiais para contratar o Pix Automático</a> · <a href="https://www.sicoob.com.br/documents/20128/263767294/Guia%2Bdo%2BPix%2BAutom%C3%A1tico.pdf/a3495011-e838-8d29-9503-34ca58384c47?download=true&t=1756901551161&version=1.0" target="_blank" rel="noreferrer">Guia oficial do Internet Banking (PDF)</a> · <a href="https://developers.sicoob.com.br/portal/" target="_blank" rel="noreferrer">Portal Developers Sicoob</a></p>
              </form>
              <div className="integration-grid">
                {integrations.map((item) => {
                  const perDevice = item.mode === 'per-device' || item.mode === 'browser-local-webgpu';
                  return (
                  <article className={`owner-panel integration-card ${item.configured ? 'ok' : 'pending'}`} key={item.id}>
                    <div className="integration-head">
                      <div>
                        <small>{item.category}</small>
                        <h3>{item.name}</h3>
                      </div>
                      <span className={`state ${perDevice ? 'proof_sent' : item.configured ? 'completed' : 'rejected'}`}>
                        {perDevice ? <Activity size={12} /> : item.configured ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                        {perDevice ? 'No dispositivo' : item.configured ? 'Configurado' : 'Pendente'}
                      </span>
                    </div>
                    <p>{item.note}</p>
                    <small className="integration-mode">Modo: <code>{item.mode}</code></small>
                    {item.requiredEnv.length > 0 && (
                      <div className="env-tags">
                        {item.requiredEnv.map((key) => <code key={key}>{key}</code>)}
                      </div>
                    )}
                  </article>
                  );
                })}
              </div>
            </div>
          )}

          {data && view === 'settings' && (
            <div className="settings-grid">
              <form className="owner-panel settings-form" onSubmit={saveBrand}>
                <div className="panel-title"><div><b>IDENTIDADE DA MARCA</b><small>Nome, slogan, cor e voz exibidos no aplicativo do cliente.</small></div></div>
                <label>Nome da plataforma<input value={name} onChange={(e) => setName(e.target.value)} /></label>
                <label>Descrição curta<input value={tagline} onChange={(e) => setTagline(e.target.value)} /></label>
                <label>Idioma de voz (SpeechRecognition / TTS)<input value={voiceLang} onChange={(e) => setVoiceLang(e.target.value)} placeholder="pt-BR" /></label>
                <label>Cor principal (Hex)<input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} placeholder="#06b6d4" /></label>
                <label>Personalidade do assistente<input value={personality} onChange={(e) => setPersonality(e.target.value)} /></label>
                <button className="primary" disabled={saving}><Save size={16} /> Salvar identidade</button>
              </form>
              <div className="owner-panel settings-info">
                <div className="stat-icon violet"><KeyRound size={20} /></div>
                <h3>Chaves e integrações</h3>
                <p>A MAX AI não usa chave de API de IA: conversa e programação podem usar Qwen/Ollama no MAX AI Local; o Estúdio de Vídeos usa Wan 2.1 + WebGPU diretamente no navegador. As credenciais oficiais do Sicoob, quando liberadas, ficam somente nos Secrets do backend.</p>
                <p>Nunca salve chaves privadas no frontend ou no GitHub. Acesse a aba <b>Integrações</b> para conferir exatamente quais variáveis ainda faltam.</p>
                <div className="secure-note"><BadgeCheck size={16} /> Segredos mantidos no backend</div>
              </div>
            </div>
          )}

          <footer className="owner-footer"><span>MAX AI OWNER • CONSOLE PRIVADO</span><span>Uso exclusivo do proprietário • Não distribuir</span></footer>
        </section>
      </main>
    </div>
  );
}

function PaymentsTable({ payments }: { payments: any[] }) {
  if (!payments.length) return <div className="empty">Nenhum pagamento encontrado.</div>;
  return (
    <div className="payments-list">
      {payments.map((p: any) => (
        <article className="payment-row" key={p.paymentId}>
          <div className="payment-id">
            <small>COBRANÇA #{p.paymentId.slice(0, 8)}</small>
            <b>{p.email}</b>
            <span>R$ {Number(p.amount).toFixed(2).replace('.', ',')} • {new Date(p.createdAt).toLocaleString('pt-BR')}</span>
            {p.provider === 'sicoob' && <em>Sicoob • Pix automático</em>}
            {p.proofReference && <em>Comprovante: {p.proofReference}</em>}
          </div>
          <div className="payment-status">
            <span className={`state ${p.status === 'REVIEW_REQUIRED' ? 'rejected' : p.status.toLowerCase()}`}>{p.status === 'APPROVED' ? 'Aprovado' : p.status === 'REJECTED' ? 'Recusado' : p.status === 'PROOF_SENT' ? 'Comprovante enviado' : p.status === 'REVIEW_REQUIRED' ? 'Exige revisão' : 'Pendente'}</span>
          </div>
          {p.status !== 'APPROVED' && p.status !== 'REJECTED' && (
            <small className="tiny muted">Aguardando confirmação automática do Sicoob; não aprove comprovantes manualmente.</small>
          )}
        </article>
      ))}
    </div>
  );
}
