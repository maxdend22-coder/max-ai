import http from 'node:http';
import { randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, mkdir, rename, rm, stat, statfs, access } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const HOST = '127.0.0.1';
const PORT = Number(process.env.MAX_AI_LOCAL_PORT || 4317);
const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
const COMFY_URL = (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').replace(/\/$/, '');
const DEFAULT_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5-coder:7b';
const WORKFLOW_PATH = fileURLToPath(new URL('../workflows/wan22-ti2v-5b.api.json', import.meta.url));
const ALLOWED_ORIGINS = new Set([
  'https://max-ai-cliente.pages.dev',
  'https://feature-local-ai-engines.max-ai-cliente.pages.dev',
  'https://vercel-preview.max-ai-cliente.pages.dev',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
]);
const pairCode = process.env.MAX_AI_PAIR_CODE || String(randomInt(100000, 999999));
let bearerToken = '';
let failedPairAttempts = 0;
let pairBlockedUntil = 0;
const modelPullJobs = new Map();
const wanInstallJobs = new Map();

function json(res, status, data, origin) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...(origin ? {
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'vary': 'Origin'
    } : {})
  });
  res.end(JSON.stringify(data));
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    let bytes = 0;
    req.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        reject(Object.assign(new Error('Corpo da requisição excede o limite.'), { status: 413 }));
        req.destroy();
        return;
      }
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(Object.assign(new Error('JSON inválido.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

async function requestJson(url, options = {}, timeoutMs = 5000) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

async function probe(url, timeoutMs = 1200) {
  try {
    const { response } = await requestJson(url, {}, timeoutMs);
    return { available: response.ok, status: response.status };
  } catch {
    return { available: false };
  }
}

async function hardware() {
  const os = await import('node:os');
  const result = {
    platform: process.platform,
    architecture: process.arch,
    nodeVersion: process.version,
    cpuCores: os.cpus().length,
    totalMemoryBytes: os.totalmem(),
    freeMemoryBytes: os.freemem(),
    nvidia: null
  };
  if (process.platform === 'win32' || process.platform === 'linux') {
    try {
      const { stdout } = await execFileAsync('nvidia-smi', [
        '--query-gpu=name,memory.total,driver_version',
        '--format=csv,noheader,nounits'
      ], { timeout: 2500, windowsHide: true });
      result.nvidia = stdout.trim().split(/\r?\n/).filter(Boolean).map(line => {
        const [name, memoryMiB, driver] = line.split(',').map(part => part.trim());
        return { name, vramMiB: Number(memoryMiB), driver };
      });
    } catch {
      result.nvidia = [];
    }
  }
  return result;
}

async function ollamaModels() {
  try {
    const { response, data } = await requestJson(`${OLLAMA_URL}/api/tags`, {}, 2500);
    return response.ok ? (data.models || []).map(model => model.name) : [];
  } catch { return []; }
}

async function wanModelStatus() {
  const expected = {
    diffusion: 'wan2.2_ti2v_5B_fp16.safetensors',
    textEncoder: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
    vae: 'wan2.2_vae.safetensors'
  };
  try {
    const checks = await Promise.all([
      requestJson(`${COMFY_URL}/object_info/UNETLoader`, {}, 3000),
      requestJson(`${COMFY_URL}/object_info/CLIPLoader`, {}, 3000),
      requestJson(`${COMFY_URL}/object_info/VAELoader`, {}, 3000)
    ]);
    const values = checks.map(({ response, data }) => {
      if (!response.ok) return [];
      const required = data?.[Object.keys(data)[0]]?.input?.required || {};
      const key = Object.keys(required).find(k => ['unet_name','clip_name','vae_name'].includes(k));
      return key ? (required[key]?.[0] || []) : [];
    });
    const found = {
      diffusion: values[0].includes(expected.diffusion),
      textEncoder: values[1].includes(expected.textEncoder),
      vae: values[2].includes(expected.vae)
    };
    return { expected, found, ready: Object.values(found).every(Boolean) };
  } catch {
    return { expected, found: { diffusion:false, textEncoder:false, vae:false }, ready:false };
  }
}

async function status() {
  const [ollamaProbe, comfyProbe, machine, models] = await Promise.all([
    probe(`${OLLAMA_URL}/api/tags`),
    probe(`${COMFY_URL}/system_stats`),
    hardware(),
    ollamaModels()
  ]);
  const wan = comfyProbe.available ? await wanModelStatus() : {
    expected: {
      diffusion: 'wan2.2_ti2v_5B_fp16.safetensors',
      textEncoder: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
      vae: 'wan2.2_vae.safetensors'
    },
    found: { diffusion:false, textEncoder:false, vae:false },
    ready:false
  };
  return {
    ok: true,
    agent: 'max-ai-local',
    version: '0.2.0',
    bind: HOST,
    ollama: { ...ollamaProbe, url: OLLAMA_URL, preferredModel: DEFAULT_MODEL, installedModels: models },
    comfyui: { ...comfyProbe, url: COMFY_URL, directoryConfigured: Boolean(process.env.COMFYUI_DIR), wan22: wan },
    hardware: machine,
    chatReady: models.includes(DEFAULT_MODEL),
    videoReady: wan.ready,
    note: 'Os motores e modelos são locais. A instalação e os downloads devem ser iniciados pelo cliente após conferir espaço e compatibilidade.'
  };
}


function startModelPull(model) {
  const jobId = randomUUID();
  const job = { jobId, model, state: 'downloading', status: 'Iniciando download', completed: 0, total: 0, updatedAt: Date.now() };
  modelPullJobs.set(jobId, job);
  (async () => {
    try {
      const response = await fetch(`${OLLAMA_URL}/api/pull`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, stream: true }),
        signal: AbortSignal.timeout(60 * 60 * 1000)
      });
      if (!response.ok || !response.body) throw new Error(`Ollama HTTP ${response.status}`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const progress = JSON.parse(line);
          job.status = progress.status || job.status;
          job.completed = Number(progress.completed || job.completed);
          job.total = Number(progress.total || job.total);
          job.updatedAt = Date.now();
        }
      }
      job.state = 'completed';
      job.status = 'Modelo baixado e instalado.';
      job.updatedAt = Date.now();
    } catch (error) {
      job.state = 'failed';
      job.status = error.message || 'Falha ao baixar modelo.';
      job.updatedAt = Date.now();
    }
    modelPullJobs.set(jobId, job);
  })();
  while (modelPullJobs.size > 20) modelPullJobs.delete(modelPullJobs.keys().next().value);
  return job;
}

async function createWanWorkflow(body) {
  const prompt = String(body.prompt || '').trim();
  if (prompt.length < 5 || prompt.length > 3000) {
    throw Object.assign(new Error('O prompt precisa ter entre 5 e 3000 caracteres.'), { status: 400 });
  }
  const workflow = JSON.parse(await readFile(WORKFLOW_PATH, 'utf8'));
  workflow['6'].inputs.text = prompt;
  workflow['7'].inputs.text = String(body.negativePrompt || workflow['7'].inputs.text).slice(0, 1500);
  const width = Number(body.width || 832);
  const height = Number(body.height || 480);
  const frames = Number(body.frames || 49);
  const steps = Number(body.steps || 20);
  const fps = Number(body.fps || 24);
  if (![512, 640, 832, 1024, 1280].includes(width) ||
      ![384, 480, 512, 576, 640, 704].includes(height) ||
      width % 16 !== 0 || height % 16 !== 0 ||
      ![25, 49, 81].includes(frames) ||
      ![12, 16, 20, 24].includes(steps) ||
      ![12, 16, 24].includes(fps)) {
    throw Object.assign(new Error('Configuração de vídeo não permitida. Use dimensões e duração predefinidas.'), { status: 400 });
  }
  workflow['55'].inputs.width = width;
  workflow['55'].inputs.height = height;
  workflow['55'].inputs.length = frames;
  workflow['3'].inputs.steps = steps;
  workflow['3'].inputs.seed = randomInt(1, 2 ** 31 - 1);
  workflow['57'].inputs.fps = fps;
  return workflow;
}


const WAN_ASSETS = [
  {
    key: 'diffusion',
    name: 'wan2.2_ti2v_5B_fp16.safetensors',
    directory: 'diffusion_models',
    bytes: 9310000000,
    url: 'https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors'
  },
  {
    key: 'textEncoder',
    name: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
    directory: 'text_encoders',
    bytes: 6270000000,
    url: 'https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_repackaged/resolve/main/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors'
  },
  {
    key: 'vae',
    name: 'wan2.2_vae.safetensors',
    directory: 'vae',
    bytes: 1310000000,
    url: 'https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files/vae/wan2.2_vae.safetensors'
  }
];

async function startWanModelInstall() {
  const configured = process.env.COMFYUI_DIR;
  if (!configured) throw Object.assign(new Error('Selecione primeiro a pasta principal do ComfyUI no aplicativo MAX AI Local.'), { status: 409 });
  const root = path.resolve(configured);
  try { await access(path.join(root, 'main.py')); }
  catch { throw Object.assign(new Error('A pasta selecionada não parece ser a pasta principal do ComfyUI (main.py não encontrado).'), { status: 400 }); }
  let freeBytes;
  try {
    const disk = await statfs(root);
    freeBytes = Number(disk.bavail) * Number(disk.bsize);
  } catch {
    throw Object.assign(new Error('Não foi possível verificar o espaço livre no disco. Verifique manualmente e tente novamente.'), { status: 409 });
  }
  const requiredFreeBytes = 20 * 1024 ** 3;
  if (freeBytes < requiredFreeBytes) {
    throw Object.assign(new Error('São necessários pelo menos 20 GiB livres para baixar os modelos Wan 2.2 com segurança.'), { status: 409 });
  }
  const jobId = randomUUID();
  const job = {
    jobId, state: 'downloading', status: 'Preparando os diretórios do Wan 2.2.',
    completedBytes: 0, totalBytes: WAN_ASSETS.reduce((sum, asset) => sum + asset.bytes, 0),
    currentFile: '', updatedAt: Date.now()
  };
  wanInstallJobs.set(jobId, job);
  (async () => {
    try {
      for (const asset of WAN_ASSETS) {
        job.currentFile = asset.name;
        job.status = `Verificando ${asset.name}`;
        job.updatedAt = Date.now();
        const directory = path.join(root, 'models', asset.directory);
        await mkdir(directory, { recursive: true });
        const target = path.join(directory, asset.name);
        try {
          const existing = await stat(target);
          if (existing.size >= asset.bytes * 0.98) {
            job.completedBytes += asset.bytes;
            continue;
          }
        } catch {}
        const temporary = `${target}.partial-${jobId}`;
        try {
          job.status = `Baixando ${asset.name}`;
          const response = await fetch(asset.url, { redirect: 'follow', signal: AbortSignal.timeout(2 * 60 * 60 * 1000) });
          if (!response.ok || !response.body) throw new Error(`Download de ${asset.name} falhou (HTTP ${response.status}).`);
          const announcedLength = Number(response.headers.get('content-length') || 0);
          if (announcedLength && announcedLength < asset.bytes * 0.9) throw new Error(`O arquivo remoto de ${asset.name} parece incompleto.`);
          await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary));
          const downloaded = await stat(temporary);
          if (downloaded.size < asset.bytes * 0.9) throw new Error(`O arquivo baixado ${asset.name} está incompleto.`);
          await rm(target, { force: true });
          await rename(temporary, target);
          job.completedBytes += asset.bytes;
          job.status = `Concluído: ${asset.name}`;
          job.updatedAt = Date.now();
        } catch (error) {
          await rm(temporary, { force: true }).catch(() => undefined);
          throw error;
        }
      }
      job.state = 'completed';
      job.status = 'Os três arquivos Wan 2.2 foram instalados. Reinicie o ComfyUI para reconhecê-los.';
      job.currentFile = '';
    } catch (error) {
      job.state = 'failed';
      job.status = error.message || 'Falha ao instalar os modelos Wan 2.2.';
    }
    job.updatedAt = Date.now();
    wanInstallJobs.set(jobId, job);
  })();
  while (wanInstallJobs.size > 10) wanInstallJobs.delete(wanInstallJobs.keys().next().value);
  return job;
}

function outputVideo(history) {
  const outputs = history?.outputs || {};
  for (const nodeOutput of Object.values(outputs)) {
    for (const key of ['videos', 'gifs']) {
      const item = nodeOutput?.[key]?.find(file => file?.filename && file?.type === 'output');
      if (item) return item;
    }
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  const host = String(req.headers.host || '');
  if (!['127.0.0.1:' + PORT, 'localhost:' + PORT].includes(host)) {
    return json(res, 403, { error: 'HOST_NOT_ALLOWED' });
  }
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return json(res, 403, { error: 'ORIGIN_NOT_ALLOWED' });
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...(origin ? {
        'access-control-allow-origin': origin,
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-private-network': 'true',
        'vary': 'Origin'
      } : {})
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      return json(res, 200, await status(), origin);
    }

    if (req.method === 'POST' && url.pathname === '/v1/pair') {
      if (Date.now() < pairBlockedUntil) return json(res, 429, { error: 'PAIR_TEMPORARILY_BLOCKED' }, origin);
      const body = await readBody(req, 4096);
      if (!safeEqual(body.code || '', pairCode)) {
        failedPairAttempts += 1;
        if (failedPairAttempts >= 5) {
          pairBlockedUntil = Date.now() + 5 * 60 * 1000;
          failedPairAttempts = 0;
        }
        return json(res, 401, { error: 'INVALID_PAIR_CODE' }, origin);
      }
      failedPairAttempts = 0;
      bearerToken = randomBytes(32).toString('hex');
      return json(res, 200, { token: bearerToken, expiresOnAgentRestart: true }, origin);
    }

    const suppliedToken = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!bearerToken || !safeEqual(suppliedToken, bearerToken)) {
      return json(res, 401, { error: 'PAIRING_REQUIRED' }, origin);
    }

    if (req.method === 'GET' && url.pathname === '/v1/status') {
      return json(res, 200, await status(), origin);
    }

    if (req.method === 'POST' && url.pathname === '/v1/chat') {
      const body = await readBody(req, 256 * 1024);
      const messages = Array.isArray(body.messages) ? body.messages.slice(-30) : [];
      if (!messages.length || messages.some(m => !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || m.content.length > 30000)) {
        return json(res, 400, { error: 'INVALID_MESSAGES' }, origin);
      }
      const response = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: DEFAULT_MODEL, messages, stream: false, options: { temperature: 0.4 } }),
        signal: AbortSignal.timeout(10 * 60 * 1000)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return json(res, 502, { error: 'OLLAMA_ERROR', message: data.error || `Ollama HTTP ${response.status}` }, origin);
      return json(res, 200, { text: data.message?.content || '', model: data.model || DEFAULT_MODEL, provider: 'ollama-local' }, origin);
    }


    if (req.method === 'POST' && url.pathname === '/v1/models/pull') {
      const body = await readBody(req, 4096);
      const model = String(body.model || '');
      if (model !== 'qwen2.5-coder:7b') {
        return json(res, 400, { error: 'MODEL_NOT_ALLOWED', message: 'Este perfil inicial permite baixar apenas qwen2.5-coder:7b.' }, origin);
      }
      const installed = await ollamaModels();
      if (installed.includes(model)) return json(res, 200, { state: 'completed', model, message: 'Modelo já está instalado.' }, origin);
      const job = startModelPull(model);
      return json(res, 202, { jobId: job.jobId, state: job.state, model }, origin);
    }

    const pullMatch = url.pathname.match(/^\/v1\/models\/pull\/([a-f0-9-]{36})$/i);
    if (req.method === 'GET' && pullMatch) {
      const job = modelPullJobs.get(pullMatch[1]);
      if (!job) return json(res, 404, { error: 'PULL_JOB_NOT_FOUND' }, origin);
      return json(res, 200, job, origin);
    }


    if (req.method === 'POST' && url.pathname === '/v1/video/models/install') {
      const body = await readBody(req, 4096);
      if (body.confirm !== true) return json(res, 400, { error: 'EXPLICIT_CONFIRMATION_REQUIRED' }, origin);
      const job = await startWanModelInstall();
      return json(res, 202, { jobId: job.jobId, state: job.state, totalBytes: job.totalBytes }, origin);
    }

    const wanInstallMatch = url.pathname.match(/^\/v1\/video\/models\/install\/([a-f0-9-]{36})$/i);
    if (req.method === 'GET' && wanInstallMatch) {
      const job = wanInstallJobs.get(wanInstallMatch[1]);
      if (!job) return json(res, 404, { error: 'WAN_INSTALL_JOB_NOT_FOUND' }, origin);
      return json(res, 200, job, origin);
    }

    if (req.method === 'POST' && url.pathname === '/v1/video') {
      const current = await wanModelStatus();
      if (!current.ready) return json(res, 409, { error: 'WAN22_MODELS_NOT_READY', message: 'ComfyUI ou os três arquivos Wan 2.2 ainda não estão prontos.', modelStatus: current }, origin);
      const body = await readBody(req, 16 * 1024);
      const workflow = await createWanWorkflow(body);
      const { response, data } = await requestJson(`${COMFY_URL}/prompt`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: workflow, client_id: 'max-ai-local' })
      }, 15000);
      if (!response.ok || !data.prompt_id) return json(res, 502, { error: 'COMFY_QUEUE_FAILED', details: data }, origin);
      return json(res, 202, { promptId: data.prompt_id, state: 'queued', provider: 'wan22-local', message: 'Geração enviada ao ComfyUI local.' }, origin);
    }

    const videoMatch = url.pathname.match(/^\/v1\/video\/([a-f0-9-]{8,80})(\/file)?$/i);
    if (req.method === 'GET' && videoMatch) {
      const promptId = videoMatch[1];
      const { response, data } = await requestJson(`${COMFY_URL}/history/${encodeURIComponent(promptId)}`, {}, 5000);
      if (!response.ok) return json(res, 502, { error: 'COMFY_HISTORY_FAILED' }, origin);
      const history = data[promptId];
      if (!history) return json(res, 200, { promptId, state: 'processing' }, origin);
      const statusText = history.status?.status_str || '';
      if (statusText === 'error') return json(res, 200, { promptId, state: 'failed', details: history.status?.messages || [] }, origin);
      const file = outputVideo(history);
      if (!file) return json(res, 200, { promptId, state: 'processing' }, origin);
      if (videoMatch[2] === '/file') {
        const params = new URLSearchParams({
          filename: file.filename,
          subfolder: file.subfolder || '',
          type: file.type || 'output'
        });
        const upstream = await fetch(`${COMFY_URL}/view?${params.toString()}`, { signal: AbortSignal.timeout(120000) });
        if (!upstream.ok) return json(res, 502, { error: 'COMFY_VIDEO_DOWNLOAD_FAILED' }, origin);
        res.writeHead(200, {
          'content-type': upstream.headers.get('content-type') || 'video/mp4',
          'cache-control': 'no-store',
          'content-disposition': 'attachment; filename="max-ai-video.mp4"',
          ...(origin ? { 'access-control-allow-origin': origin, 'vary': 'Origin' } : {})
        });
        return upstream.body.pipeTo(new WritableStream({
          write(chunk) { if (!res.write(Buffer.from(chunk))) return new Promise(resolve => res.once('drain', resolve)); },
          close() { res.end(); },
          abort() { res.destroy(); }
        }));
      }
      return json(res, 200, { promptId, state: 'completed', video: { filename: file.filename, subfolder: file.subfolder || '', downloadPath: `/v1/video/${promptId}/file` } }, origin);
    }

    return json(res, 404, { error: 'NOT_FOUND' }, origin);
  } catch (error) {
    return json(res, Number(error.status) || 500, { error: 'LOCAL_AGENT_ERROR', message: error.message || 'Erro local.' }, origin);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`MAX AI Local iniciado em http://${HOST}:${PORT}`);
  console.log(`Código de pareamento de uso único: ${pairCode}`);
  console.log('Não compartilhe este código. O agente aceita conexões apenas de origens autorizadas.');
});

server.on('error', error => {
  console.error('Não foi possível iniciar o MAX AI Local:', error.message);
  process.exitCode = 1;
});
