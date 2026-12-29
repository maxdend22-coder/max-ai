import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('workflow Wan 2.2 TI2V-5B possui os nós e pesos necessários', async () => {
  const path = new URL('../workflows/wan22-ti2v-5b.api.json', import.meta.url);
  const workflow = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(workflow['37'].class_type, 'UNETLoader');
  assert.equal(workflow['37'].inputs.unet_name, 'wan2.2_ti2v_5B_fp16.safetensors');
  assert.equal(workflow['38'].inputs.clip_name, 'umt5_xxl_fp8_e4m3fn_scaled.safetensors');
  assert.equal(workflow['39'].inputs.vae_name, 'wan2.2_vae.safetensors');
  assert.equal(workflow['55'].class_type, 'Wan22ImageToVideoLatent');
  assert.equal(workflow['58'].class_type, 'SaveVideo');
  assert.deepEqual(workflow['55'].inputs.vae, ['39', 0]);
  assert.deepEqual(workflow['3'].inputs.latent_image, ['55', 0]);
});
