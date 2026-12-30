import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { generateText } from '../providers/gemini.js';
import { setRecord } from '../store.js';
import type { AuthUser } from '../types.js';
import { createZip } from './zip.js';

type SoftwareType = 'website' | 'saas' | 'app';
type SoftwareFile = { path: string; content: string };
type SoftwareStep = { title: string; description: string };

export type SoftwareProject = {
  projectId: string;
  uid: string;
  email: string;
  title: string;
  projectType: SoftwareType;
  objective: string;
  audience: string;
  features: string[];
  stack: string;
  summary: string;
  architecture: string[];
  steps: SoftwareStep[];
  files: SoftwareFile[];
  runInstructions: string[];
  deployInstructions: string[];
  limitations: string[];
  generationMode: 'gemini' | 'demo-template' | 'local-qwen';
  status: 'generated';
  createdAt: number;
  updatedAt: number;
};

function cleanText(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

export function validateSoftwareProjectRequest(rawInput: { title?: unknown; projectType?: unknown; objective?: unknown }) {
  const title = cleanText(rawInput.title, 90);
  const objective = cleanText(rawInput.objective, 5000);
  const projectType = cleanText(rawInput.projectType, 20) as SoftwareType;

  if (!title || !objective) throw Object.assign(new Error('Informe o nome e o objetivo do projeto.'), { status: 400, code: 'INVALID_SOFTWARE_INPUT' });
  if (!['website', 'saas', 'app'].includes(projectType)) throw Object.assign(new Error('Escolha site, SaaS ou aplicativo.'), { status: 400, code: 'INVALID_SOFTWARE_TYPE' });
  if (objective.length < 20) throw Object.assign(new Error('Descreva melhor o que o projeto precisa fazer (mínimo de 20 caracteres).'), { status: 400, code: 'SOFTWARE_OBJECTIVE_TOO_SHORT' });

  return { title, objective, projectType };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
}

function slugify(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'novo-projeto';
}

function createDemoFiles(input: { title: string; projectType: SoftwareType; objective: string; audience: string; features: string[]; stack: string }): SoftwareFile[] {
  const title = escapeHtml(input.title);
  const objective = escapeHtml(input.objective);
  const audience = escapeHtml(input.audience || 'Público a definir');
  const features = input.features.length ? input.features : ['Página inicial responsiva', 'Seção de recursos', 'Contato'];
  const featureMarkup = features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join('\n          ');
  const kind = input.projectType === 'website' ? 'Site' : input.projectType === 'saas' ? 'SaaS' : 'Aplicativo web instalável (PWA)';
  const manifest = input.projectType === 'app' ? `\n  <link rel="manifest" href="manifest.webmanifest">\n  <meta name="theme-color" content="#111827">` : '';
  const manifestFile: SoftwareFile[] = input.projectType === 'app' ? [{
    path: 'manifest.webmanifest',
    content: JSON.stringify({ name: input.title, short_name: input.title.slice(0, 12), start_url: '.', display: 'standalone', background_color: '#0b1220', theme_color: '#111827', icons: [] }, null, 2),
  }, { path: 'service-worker.js', content: `const CACHE = 'starter-${slugify(input.title)}-v1';\nself.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(['./', './index.html', './styles.css', './app.js']))));\nself.addEventListener('fetch', event => event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request))));\n` }] : [];

  return [
    {
      path: 'index.html',
      content: `<!doctype html>\n<html lang="pt-BR">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <meta name="description" content="${objective}">\n  <title>${title}</title>\n  <link rel="stylesheet" href="styles.css">${manifest}\n</head>\n<body>\n  <header class="topbar"><a class="brand" href="#inicio">${title}</a><nav><a href="#recursos">Recursos</a><a href="#sobre">Sobre</a><a href="#contato">Contato</a></nav></header>\n  <main>\n    <section class="hero" id="inicio"><p class="eyebrow">${kind} • PROJETO INICIAL</p><h1>${title}</h1><p>${objective}</p><a class="button" href="#recursos">Conhecer o projeto</a></section>\n    <section class="section" id="recursos"><p class="eyebrow">O QUE VAI TER</p><h2>Funcionalidades principais</h2><ul class="features">\n          ${featureMarkup}\n    </ul></section>\n    <section class="section about" id="sobre"><h2>Feito para você</h2><p>Este projeto foi planejado para: ${audience}.</p><p>Tipo: ${kind}. Stack pretendida: ${escapeHtml(input.stack)}.</p></section>\n    <section class="section contact" id="contato"><h2>Próximo passo</h2><p>Personalize este conteúdo, conecte os serviços necessários e publique em uma hospedagem HTTPS.</p><button class="button" id="contact-button">Testar interação</button><p id="feedback" role="status"></p></section>\n  </main>\n  <footer>Projeto inicial criado com a max IA.</footer>\n  <script src="app.js"></script>${input.projectType === 'app' ? '\n  <script>if("serviceWorker" in navigator) navigator.serviceWorker.register("./service-worker.js");</script>' : ''}\n</body>\n</html>\n`,
    },
    {
      path: 'styles.css',
      content: `:root{font-family:Inter,system-ui,sans-serif;color:#172033;background:#f5f7fb;font-synthesis:none}*{box-sizing:border-box}body{margin:0}.topbar{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;padding:18px clamp(20px,6vw,88px);background:#101827;color:#fff}.brand{font-weight:800;color:#fff;text-decoration:none}.topbar nav{display:flex;gap:22px}.topbar nav a{color:#cbd5e1;text-decoration:none;font-size:14px}.hero{padding:100px 20px;text-align:center;background:linear-gradient(135deg,#111827,#273c61);color:#fff}.hero h1{font-size:clamp(38px,7vw,76px);margin:12px auto;max-width:900px}.hero p:not(.eyebrow){max-width:680px;margin:0 auto 28px;color:#dbeafe;line-height:1.7}.eyebrow{letter-spacing:.16em;font-size:11px;font-weight:800;color:#0e7490}.hero .eyebrow{color:#67e8f9}.button{display:inline-block;border:0;border-radius:10px;padding:13px 19px;background:#06b6d4;color:#04212a;font-weight:800;text-decoration:none;cursor:pointer}.section{max-width:980px;margin:0 auto;padding:64px 24px}.section h2{font-size:30px;margin:8px 0 20px}.features{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;padding:0;list-style:none}.features li{padding:18px;border:1px solid #dbe3ee;border-radius:14px;background:white}.about,.contact{border-top:1px solid #dbe3ee}.contact p{line-height:1.7;color:#475569}footer{text-align:center;padding:24px;background:#101827;color:#cbd5e1;font-size:12px}@media(max-width:600px){.topbar{align-items:flex-start;gap:14px;flex-direction:column}.topbar nav{gap:14px}.hero{padding:72px 20px}}\n`,
    },
    {
      path: 'app.js',
      content: `const button = document.querySelector('#contact-button');\nconst feedback = document.querySelector('#feedback');\nbutton?.addEventListener('click', () => { feedback.textContent = 'A interação inicial está funcionando. Personalize este botão para sua necessidade.'; });\n`,
    },
    {
      path: 'README.md',
      content: `# ${input.title}\n\nProjeto inicial do tipo **${kind}** gerado pela max IA em modo de demonstração.\n\n## Objetivo\n${input.objective}\n\n## Público\n${input.audience || 'A definir'}\n\n## Funcionalidades\n${features.map((feature) => `- ${feature}`).join('\n')}\n\n## Stack sugerida\n${input.stack}\n\n## Executar\nAbra o arquivo \`index.html\` no navegador. Para testar recursos de PWA, use um servidor local e publique em HTTPS.\n\n## Antes de produção\nEste é um starter de demonstração: implemente autenticação, banco de dados, validação, testes, acessibilidade, monitoramento e políticas de segurança antes de receber usuários ou pagamentos.\n`,
    },
    ...manifestFile,
  ];
}

function parseModelJson(text: string): any {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first < 0 || last <= first) throw new Error('A IA não retornou um projeto estruturado. Tente novamente com uma descrição mais simples.');
  return JSON.parse(trimmed.slice(first, last + 1));
}

export function validateLocalSoftwareProjectRequest(rawInput: { title?: unknown; projectType?: unknown; objective?: unknown; generated?: unknown }) {
  validateSoftwareProjectRequest(rawInput);
  let generated: unknown = rawInput.generated;
  if (typeof generated === 'string') {
    try { generated = parseModelJson(generated); }
    catch { throw Object.assign(new Error('O Qwen local não retornou um projeto estruturado válido.'), { status: 400, code: 'INVALID_LOCAL_GENERATION' }); }
  }
  if (!generated || typeof generated !== 'object' || Array.isArray(generated)) {
    throw Object.assign(new Error('O Qwen local não retornou um projeto estruturado válido.'), { status: 400, code: 'INVALID_LOCAL_GENERATION' });
  }
  try { normalizeGenerated(generated); }
  catch { throw Object.assign(new Error('Os arquivos gerados são inválidos. Revise o projeto e tente novamente.'), { status: 400, code: 'INVALID_LOCAL_GENERATION' }); }
}

function normalizeGenerated(data: any): Pick<SoftwareProject, 'summary' | 'architecture' | 'steps' | 'files' | 'runInstructions' | 'deployInstructions' | 'limitations'> {
  const filesRaw = Array.isArray(data.files) ? data.files : [];
  const files: SoftwareFile[] = filesRaw.slice(0, 16)
    .filter((file: any) => file && typeof file === 'object' && !Array.isArray(file))
    .map((file: any) => ({
      path: cleanText(file.path, 120).replace(/\\/g, '/').replace(/^\/+/, ''),
      content: typeof file.content === 'string' ? file.content.slice(0, 60000) : '',
    }))
    .filter((file: SoftwareFile) => file.path && !file.path.includes(':') && !file.path.includes('\0') && !file.path.split('/').some((part) => !part || part === '..' || part === '.') && file.content.length > 0);
  const uniqueFiles: SoftwareFile[] = Array.from(new Map<string, SoftwareFile>(files.map((file: SoftwareFile) => [file.path, file])).values());
  const totalBytes = uniqueFiles.reduce((sum: number, file: SoftwareFile) => sum + Buffer.byteLength(file.content, 'utf8'), 0);
  if (!uniqueFiles.length || totalBytes > 300_000) throw new Error('O projeto gerado excedeu o formato permitido. Reduza o escopo e tente novamente.');
  const asTextArray = (value: unknown, defaultValue: string[]) => Array.isArray(value) ? value.slice(0, 12).map((item) => cleanText(item, 800)).filter(Boolean) : defaultValue;
  const steps = Array.isArray(data.steps) ? data.steps.slice(0, 12).map((step: any) => ({ title: cleanText(step.title, 100), description: cleanText(step.description, 900) })).filter((step: SoftwareStep) => step.title && step.description) : [];
  return {
    summary: cleanText(data.summary, 1800) || 'Projeto inicial estruturado a partir das informações fornecidas.',
    architecture: asTextArray(data.architecture, ['Frontend web responsivo', 'Camada de serviços e dados a conectar conforme os requisitos']),
    steps: steps.length ? steps : [{ title: 'Revisar os arquivos', description: 'Confira o código gerado, ajuste textos e valide as dependências.' }, { title: 'Testar', description: 'Execute testes locais antes de publicar.' }, { title: 'Publicar', description: 'Configure hospedagem HTTPS e variáveis de ambiente.' }],
    files: uniqueFiles,
    runInstructions: asTextArray(data.runInstructions, ['Abra index.html no navegador ou use um servidor de desenvolvimento adequado.']),
    deployInstructions: asTextArray(data.deployInstructions, ['Publique os arquivos em uma hospedagem HTTPS.', 'Configure domínio, variáveis de ambiente e monitoramento antes de produção.']),
    limitations: asTextArray(data.limitations, ['Revise segurança, autenticação, persistência e testes antes de disponibilizar a usuários reais.']),
  };
}

export async function importLocalSoftwareProject(user: AuthUser, rawInput: {
  title?: unknown; projectType?: unknown; objective?: unknown; audience?: unknown; features?: unknown; stack?: unknown; generated?: unknown;
}): Promise<SoftwareProject> {
  const title = cleanText(rawInput.title, 90);
  const objective = cleanText(rawInput.objective, 5000);
  const audience = cleanText(rawInput.audience, 600);
  const projectType = cleanText(rawInput.projectType, 20) as SoftwareType;
  const stack = cleanText(rawInput.stack, 100) || 'HTML, CSS e JavaScript';
  const features = Array.isArray(rawInput.features)
    ? rawInput.features.slice(0, 12).map((item) => cleanText(item, 140)).filter(Boolean)
    : cleanText(rawInput.features, 1800).split(/[\n,;]/).map((item) => item.trim()).filter(Boolean).slice(0, 12);

  if (!title || !objective) throw Object.assign(new Error('Informe o nome e o objetivo do projeto.'), { status: 400, code: 'INVALID_SOFTWARE_INPUT' });
  if (!['website', 'saas', 'app'].includes(projectType)) throw Object.assign(new Error('Escolha site, SaaS ou aplicativo.'), { status: 400, code: 'INVALID_SOFTWARE_TYPE' });
  if (objective.length < 20) throw Object.assign(new Error('Descreva melhor o que o projeto precisa fazer (mínimo de 20 caracteres).'), { status: 400, code: 'SOFTWARE_OBJECTIVE_TOO_SHORT' });

  let generated: unknown = rawInput.generated;
  if (typeof generated === 'string') generated = parseModelJson(generated);
  if (!generated || typeof generated !== 'object' || Array.isArray(generated)) {
    throw Object.assign(new Error('O Qwen local não retornou um projeto estruturado válido.'), { status: 400, code: 'INVALID_LOCAL_GENERATION' });
  }

  const normalized = normalizeGenerated(generated);
  const now = Date.now();
  const project: SoftwareProject = {
    projectId: randomUUID(), uid: user.uid, email: user.email, title, projectType, objective, audience, features, stack,
    ...normalized, generationMode: 'local-qwen', status: 'generated', createdAt: now, updatedAt: now,
  };
  await setRecord('softwareProjects', project.projectId, project as any, false);
  return project;
}

export async function createSoftwareProject(user: AuthUser, rawInput: {
  title?: unknown; projectType?: unknown; objective?: unknown; audience?: unknown; features?: unknown; stack?: unknown;
}): Promise<SoftwareProject> {
  const title = cleanText(rawInput.title, 90);
  const objective = cleanText(rawInput.objective, 5000);
  const audience = cleanText(rawInput.audience, 600);
  const projectType = cleanText(rawInput.projectType, 20) as SoftwareType;
  const stack = cleanText(rawInput.stack, 100) || 'HTML, CSS e JavaScript';
  const features = Array.isArray(rawInput.features) ? rawInput.features.slice(0, 12).map((item) => cleanText(item, 140)).filter(Boolean) : cleanText(rawInput.features, 1800).split(/[\n,;]/).map((item) => item.trim()).filter(Boolean).slice(0, 12);

  if (!title || !objective) throw Object.assign(new Error('Informe o nome e o objetivo do projeto.'), { status: 400, code: 'INVALID_SOFTWARE_INPUT' });
  if (!['website', 'saas', 'app'].includes(projectType)) throw Object.assign(new Error('Escolha site, SaaS ou aplicativo.'), { status: 400, code: 'INVALID_SOFTWARE_TYPE' });
  if (objective.length < 20) throw Object.assign(new Error('Descreva melhor o que o projeto precisa fazer (mínimo de 20 caracteres).'), { status: 400, code: 'SOFTWARE_OBJECTIVE_TOO_SHORT' });

  const input = { title, projectType, objective, audience, features, stack };
  const demoFiles = createDemoFiles(input);
  let normalized: ReturnType<typeof normalizeGenerated>;
  let generationMode: SoftwareProject['generationMode'] = 'gemini';

  const requestPrompt = `Você é arquiteto e desenvolvedor full-stack da max IA. Crie um projeto inicial de software útil e coerente. NÃO crie uma inteligência artificial, modelo de IA, chatbot ou treinamento de modelos. O tipo é: ${projectType}. Nome: ${title}. Objetivo: ${objective}. Público: ${audience || 'não informado'}. Funcionalidades: ${features.join('; ') || 'proponha o conjunto mínimo adequado'}. Stack preferida: ${stack}.\n\nRetorne SOMENTE JSON válido, sem markdown, neste formato: {"summary":"...","architecture":["..."],"steps":[{"title":"...","description":"..."}],"files":[{"path":"index.html","content":"..."}],"runInstructions":["..."],"deployInstructions":["..."],"limitations":["..."]}. Inclua de 4 a 10 arquivos coerentes, completos e executáveis para um starter. Gere código real, não apenas pseudocódigo. Para site/SaaS use frontend web; para aplicativo priorize PWA instalável via HTTPS, explicando que não é APK nativo. Para SaaS, indique claramente os pontos que precisam de backend, autenticação, banco e pagamentos, e não invente credenciais nem implemente cobrança falsa. Inclua README.md e arquivos de configuração adequados à stack. Mantenha os arquivos juntos e não use caminhos absolutos ou '..'. Não diga que testes foram executados se não foram.`;

  try {
    const generated = await generateText(requestPrompt, [], '', env.geminiSoftwareModel, true);
    if (generated.demo) {
      generationMode = 'demo-template';
      normalized = {
        summary: `Starter demonstrativo criado para ${title}. O modo demo não chamou um modelo externo; use GEMINI_API_KEY para geração assistida por IA.`,
        architecture: [projectType === 'saas' ? 'Frontend web de SaaS; backend, autenticação, banco de dados e pagamentos devem ser conectados' : projectType === 'app' ? 'Aplicativo web responsivo com estrutura PWA' : 'Site responsivo estático', `Stack inicial: ${stack}`, 'Código editável entregue em arquivos exportáveis'],
        steps: [
          { title: 'Escolher o escopo final', description: 'Revise o objetivo e confirme as funcionalidades prioritárias antes de adicionar integrações.' },
          { title: 'Personalizar o visual', description: 'Ajuste textos, cores, imagens, navegação e componentes para a identidade do produto.' },
          { title: 'Conectar os serviços', description: projectType === 'saas' ? 'Implemente backend, banco de dados, autenticação, permissões, pagamentos e logs. Não use dados fictícios em produção.' : 'Conecte formulários, APIs ou serviços que o projeto realmente precise.' },
          { title: 'Testar e revisar segurança', description: 'Teste dispositivos, navegadores, acessibilidade, validação de dados e falhas de rede.' },
          { title: 'Publicar', description: 'Hospede em HTTPS, configure domínio e monitore erros após a publicação.' },
        ],
        files: demoFiles,
        runInstructions: ['Abra index.html no navegador para visualizar o starter.', 'Para testar PWA/service worker, use um servidor local; service workers exigem localhost ou HTTPS.'],
        deployInstructions: ['Publique os arquivos em uma hospedagem web estática com HTTPS.', 'Configure domínio, analytics e formulários reais conforme a necessidade.'],
        limitations: ['Esta versão demo entrega um starter funcional de interface, não um produto SaaS pronto para produção.', 'Autenticação, banco de dados, painel multiusuário e pagamento precisam ser implementados e testados quando aplicáveis.', 'O aplicativo gerado é PWA web; publicação em lojas Android/iOS requer empacotamento e revisão próprios.'],
      };
    } else {
      normalized = normalizeGenerated(parseModelJson(generated.text));
    }
  } catch (error: any) {
    if (error.status === 503 && env.nodeEnv !== 'production' && env.devMockAi) {
      generationMode = 'demo-template';
      normalized = {
        summary: `Starter demonstrativo criado para ${title}.`, architecture: ['Frontend web responsivo', `Stack inicial: ${stack}`],
        steps: [{ title: 'Revisar e personalizar', description: 'Adapte o código à identidade e aos requisitos do seu produto.' }, { title: 'Testar', description: 'Teste localmente em diferentes telas.' }, { title: 'Publicar', description: 'Publique em HTTPS e configure os serviços necessários.' }],
        files: demoFiles, runInstructions: ['Abra index.html no navegador.'], deployInstructions: ['Publique em uma hospedagem HTTPS.'], limitations: ['Starter demonstrativo; revise e complete as integrações antes de produção.'],
      };
    } else throw error;
  }

  const now = Date.now();
  const project: SoftwareProject = {
    projectId: randomUUID(), uid: user.uid, email: user.email, title, projectType, objective, audience, features, stack,
    ...normalized, generationMode, status: 'generated', createdAt: now, updatedAt: now,
  };
  await setRecord('softwareProjects', project.projectId, project as any, false);
  return project;
}

export function exportSoftwareProject(project: SoftwareProject): Buffer {
  const files = project.files.map((file) => ({ path: file.path, content: file.content }));
  files.push({ path: 'MAX-IA-PROJETO.json', content: JSON.stringify({
    projectId: project.projectId, title: project.title, projectType: project.projectType,
    objective: project.objective, architecture: project.architecture, steps: project.steps,
    runInstructions: project.runInstructions, deployInstructions: project.deployInstructions,
    limitations: project.limitations, generatedAt: new Date(project.createdAt).toISOString(),
    generationMode: project.generationMode,
  }, null, 2) });
  return createZip(files);
}
