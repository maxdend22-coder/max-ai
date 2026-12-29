const $ = id => document.getElementById(id);
let pairCode = '';

async function refresh() {
  $('chat-state').textContent = 'Verificando…';
  $('video-state').textContent = 'Verificando…';
  try {
    const data = await window.maxAiLocal.getStatus();
    $('chat-state').textContent = data.chatReady ? 'Modelo pronto' : 'Ollama/modelo não pronto';
    $('chat-state').className = data.chatReady ? 'pill ok' : 'pill bad';
    $('chat-detail').textContent = data.ollama.installedModels?.join(', ') || 'Instale o Ollama e baixe o Qwen recomendado.';
    $('video-state').textContent = data.videoReady ? 'Wan 2.2 pronto' : 'ComfyUI/modelos pendentes';
    $('video-state').className = data.videoReady ? 'pill ok' : 'pill bad';
    const missing = Object.entries(data.comfyui.wan22?.found || {}).filter(([, ready]) => !ready).map(([name]) => name);
    $('video-detail').textContent = data.videoReady ? 'Modelos detectados. Geração local habilitada.' : 'Arquivos pendentes: ' + (missing.join(', ') || 'inicie o ComfyUI.');
    const gpu = data.hardware.nvidia?.map(item => item.name + ' · ' + Math.round(item.vramMiB / 1024) + ' GB VRAM').join(' | ') || 'GPU NVIDIA não detectada';
    $('comfy-folder-state').textContent = data.comfyui.directoryConfigured ? 'Pasta ComfyUI configurada neste computador' : 'Selecione a pasta principal do ComfyUI';
    $('hardware').textContent = data.hardware.platform + ' · ' + data.hardware.cpuCores + ' núcleos · ' + Math.round(data.hardware.totalMemoryBytes / 1024 ** 3) + ' GB RAM · ' + gpu;
  } catch (error) {
    $('chat-state').textContent = 'Agente indisponível';
    $('video-state').textContent = 'Agente indisponível';
    $('chat-state').className = 'pill bad';
    $('video-state').className = 'pill bad';
    $('hardware').textContent = error.message;
  }
}

window.addEventListener('DOMContentLoaded', async () => {
  pairCode = await window.maxAiLocal.getPairCode();
  $('pair-code').textContent = pairCode;
  $('copy-code').addEventListener('click', async () => {
    await navigator.clipboard.writeText(pairCode);
    $('copy-code').textContent = 'Copiado!';
  });
  $('refresh').addEventListener('click', refresh);
  $('ollama-docs').addEventListener('click', () => window.open('https://ollama.com/download/windows'));
  $('comfy-docs').addEventListener('click', () => window.open('https://docs.comfy.org/installation'));
  $('select-comfy').addEventListener('click', async () => {
    try {
      const result = await window.maxAiLocal.selectComfyUiFolder();
      if (result.configured) $('comfy-folder-state').textContent = 'Pasta selecionada: ' + result.folderName;
      await refresh();
    } catch (error) { $('comfy-folder-state').textContent = error.message; }
  });
  refresh();
  setInterval(refresh, 15000);
});
