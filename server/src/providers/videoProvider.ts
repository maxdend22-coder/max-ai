import { env } from '../config/env.js';

export interface ClipRequest {
  prompt: string;
  durationSeconds: number;
  projectId: string;
  segmentIndex: number;
}

export interface VideoProvider {
  generateClip(input: ClipRequest): Promise<Buffer>;
}

class HttpVideoProvider implements VideoProvider {
  async generateClip(input: ClipRequest): Promise<Buffer> {
    if (!env.videoProviderUrl || !env.videoProviderApiKey) {
      throw new Error('Configure VIDEO_PROVIDER_URL e VIDEO_PROVIDER_API_KEY para geração real.');
    }
    const create = await fetch(`${env.videoProviderUrl.replace(/\/$/, '')}/jobs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.videoProviderApiKey}` },
      body: JSON.stringify({
        prompt: input.prompt,
        duration_seconds: input.durationSeconds,
        project_id: input.projectId,
        segment_index: input.segmentIndex,
      }),
    });
    const job: any = await create.json().catch(() => ({}));
    if (!create.ok || !job.id) throw new Error(job.message || `Gateway de vídeo recusou a solicitação (HTTP ${create.status}).`);

    let videoUrl = job.video_url as string | undefined;
    for (let attempt = 0; !videoUrl && attempt < 120; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      const check = await fetch(`${env.videoProviderUrl.replace(/\/$/, '')}/jobs/${encodeURIComponent(job.id)}`, {
        headers: { authorization: `Bearer ${env.videoProviderApiKey}` },
      });
      const state: any = await check.json().catch(() => ({}));
      if (state.status === 'failed') throw new Error(state.message || 'O provedor falhou ao gerar um segmento.');
      if (state.status === 'completed' && state.video_url) videoUrl = state.video_url;
    }
    if (!videoUrl) throw new Error('Tempo limite aguardando o segmento do provedor de vídeo.');
    const media = await fetch(videoUrl);
    if (!media.ok) throw new Error('Não foi possível baixar o segmento gerado.');
    return Buffer.from(await media.arrayBuffer());
  }
}

class MockVideoProvider implements VideoProvider {
  async generateClip(input: ClipRequest): Promise<Buffer> {
    if (input.durationSeconds > env.mockVideoMaxSeconds) {
      throw new Error(`O modo mock só permite segmentos de até ${env.mockVideoMaxSeconds} segundos. Isso é apenas para teste, não é geração por IA.`);
    }
    const { spawn } = await import('node:child_process');
    const { mkdtemp, readFile, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = await mkdtemp(join(tmpdir(), 'maxia-mock-'));
    const output = join(dir, 'clip.mp4');
    const title = `MAX IA - TESTE - CENA ${input.segmentIndex + 1}`;
    const runFfmpeg = (args: string[]) =>
      new Promise<void>((resolve, reject) => {
        const child = spawn('ffmpeg', args, { stdio: 'ignore' });
        child.once('error', reject);
        child.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`FFmpeg encerrou com código ${code}.`))));
      });

    try {
      try {
        await runFfmpeg([
          '-y', '-f', 'lavfi', '-i', 'color=c=0x071526:s=640x360:r=24',
          '-t', String(input.durationSeconds),
          '-vf', `drawtext=text='${title}':fontcolor=white:fontsize=26:x=(w-text_w)/2:y=(h-text_h)/2`,
          '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-movflags', '+faststart', output,
        ]);
      } catch {
        // Fallback when FFmpeg is built without drawtext/fontconfig.
        await runFfmpeg([
          '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24',
          '-t', String(input.durationSeconds),
          '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-movflags', '+faststart', output,
        ]);
      }
      return await readFile(output);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

export function getVideoProvider(): VideoProvider | null {
  if (env.videoProviderMode === 'mock') return new MockVideoProvider();
  if (env.videoProviderMode === 'http') return new HttpVideoProvider();
  return null;
}
