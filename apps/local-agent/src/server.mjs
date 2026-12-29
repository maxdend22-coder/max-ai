import http from 'node:http';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const HOST = '127.0.0.1';
const PORT = Number(process.env.MAX_AI_LOCAL_PORT || 4317);
const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
const COMFY_URL = (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').replace(/\/$/, '');
const DEFAULT_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5-coder:7b';
const ALLOWED_ORIGINS = new Set([
  'https://max-ai-cliente.pages.dev',
  'https://vercel-preview.max-ai-cliente.pages.dev',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
]);
const pairCode = String(randomInt(100000, 999999));
let bearerToken = '';
let failedPairAttempts = 0;
let pairBlockedUntil = 0;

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

async function probe(url, timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return { available: response.ok, status: response.status };
  } catch {
    return { available: false };
  } finally {
    clearTimeout(timer);
  }
}

async function hardware() {
  const result = {
    platform: process.platform,
    architecture: process.arch,
    nodeVersion: process.version,
    cpuCores: (await import('node:os')).cpus().length,
    totalMemoryBytes: (await import('node:os')).totalmem(),
    freeMemoryBytes: (await import('node:os')).freemem(),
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

async function status() {
  const [ollama, comfy, machine] = await Promise.all([
    probe(`${OLLAMA_URL}/api/tags`),
    probe(`${COMFY_URL}/system_stats`),
    hardware()
  ]);
  return {
    ok: true,
    agent: 'max-ai-local',
    version: '0.1.0',
    bind: HOST,
    ollama: { ...ollama, url: OLLAMA_URL, preferredModel: DEFAULT_MODEL },
    comfyui: { ...comfy, url: COMFY_URL },
    hardware: machine,
    videoReady: false,
    note: 'Diagnóstico inicial. A geração Wan 2.2 será habilitada após instalação e validação do workflow local.'
  };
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

    if (req.method === 'POST' && url.pathname === '/v1/chat') {
      const body = await readBody(req, 256 * 1024);
      const messages = Array.isArray(body.messages) ? body.messages.slice(-30) : [];
      if (!messages.length || messages.some(m => !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || m.content.length > 30000)) {
        return json(res, 400, { error: 'INVALID_MESSAGES' }, origin);
      }
      const response = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: DEFAULT_MODEL,
          messages,
          stream: false,
          options: { temperature: 0.4 }
        }),
        signal: AbortSignal.timeout(10 * 60 * 1000)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return json(res, 502, { error: 'OLLAMA_ERROR', message: data.error || `Ollama HTTP ${response.status}` }, origin);
      return json(res, 200, {
        text: data.message?.content || '',
        model: data.model || DEFAULT_MODEL,
        provider: 'ollama-local'
      }, origin);
    }

    if (req.method === 'GET' && url.pathname === '/v1/status') {
      return json(res, 200, await status(), origin);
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
