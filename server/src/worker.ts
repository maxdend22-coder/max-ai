import { mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { claimNextVideoProject, setRecord } from './store.js';
import { getVideoProvider } from './providers/videoProvider.js';

function run(command: string, args: string[]) {
  return new Promise<void>((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: 'ignore' });
    child.once('error', reject);
    child.once('exit', (code) => code === 0 ? resolvePromise() : reject(new Error(`${command} encerrou com código ${code}.`)));
  });
}

async function processOne(project: any) {
  const provider = getVideoProvider();
  if (!provider) {
    await setRecord('videoProjects', project.id || project.projectId, {
      status: 'waiting_provider', providerWarning: 'Provedor de vídeo não configurado.', updatedAt: Date.now(),
    }, true);
    return;
  }

  const projectId = project.projectId || project.id;
  const storageDir = resolve(process.cwd(), env.videoStorageDir);
  const workDir = join(storageDir, `.work-${projectId}`);
  await mkdir(workDir, { recursive: true });
  try {
    const concatEntries: string[] = [];
    const segmentCount = Number(project.segmentCount || Math.ceil(project.targetDurationSeconds / env.videoSegmentSeconds));
    for (let index = 0; index < segmentCount; index++) {
      const remaining = project.targetDurationSeconds - index * project.segmentSeconds;
      const durationSeconds = Math.min(project.segmentSeconds, remaining);
      const clip = await provider.generateClip({
        prompt: `${project.prompt}\nEstilo visual: ${project.style || 'cinematic'}. Continuidade visual com a cena anterior. Não inclua texto na imagem.`,
        durationSeconds,
        projectId,
        segmentIndex: index,
      });
      const clipPath = join(workDir, `segment-${String(index).padStart(5, '0')}.mp4`);
      await writeFile(clipPath, clip);
      concatEntries.push(`file '${clipPath.replace(/'/g, "'\\''")}'`);
      await setRecord('videoProjects', projectId, {
        progress: Math.round(((index + 1) / segmentCount) * 90),
        completedSegments: index + 1,
        updatedAt: Date.now(),
      }, true);
    }

    const manifest = join(workDir, 'concat.txt');
    await writeFile(manifest, concatEntries.join('\n'), 'utf8');
    const outputName = `${projectId}.mp4`;
    const outputPath = join(storageDir, outputName);
    await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', manifest, '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outputPath]);
    await setRecord('videoProjects', projectId, {
      status: 'completed', progress: 100, completedAt: Date.now(), updatedAt: Date.now(),
    }, true);
  } catch (error: any) {
    await setRecord('videoProjects', projectId, {
      status: 'failed', errorMessage: String(error?.message || 'Falha na geração do vídeo').slice(0, 500),
      failedAt: Date.now(), updatedAt: Date.now(),
    }, true);
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

let workerRunning = false;
export function startVideoWorker() {
  if (workerRunning) return;
  workerRunning = true;
  console.log('max IA video worker iniciado.');
  if (env.videoProviderMode === 'disabled') {
    console.log('VIDEO_PROVIDER_MODE=disabled: projetos serão salvos como aguardando configuração.');
  }
  const loop = async () => {
    while (workerRunning) {
      try {
        const job = await claimNextVideoProject();
        if (job) {
          console.log(`Processando projeto ${job.projectId || job.id}`);
          await processOne(job);
        } else {
          await new Promise((resolvePromise) => setTimeout(resolvePromise, 5000));
        }
      } catch (error) {
        console.error('Erro no worker:', error);
        await new Promise((resolvePromise) => setTimeout(resolvePromise, 5000));
      }
    }
  };
  void loop();
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  startVideoWorker();
}
