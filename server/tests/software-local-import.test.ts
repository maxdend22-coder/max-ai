import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { importLocalSoftwareProject } from '../src/services/softwareBuilder.js';
import { getRecord } from '../src/store.js';

test('Qwen local: importa projeto validado e persiste os arquivos na conta', async () => {
  const uid = `local-qwen-${randomUUID()}`;
  const user = { uid, email: 'local-qwen@teste.invalid', role: 'client' as const };
  const generated = JSON.stringify({
    summary: 'Site responsivo gerado no computador do cliente.',
    architecture: ['HTML semântico', 'CSS responsivo', 'JavaScript sem dependências externas'],
    steps: [{ title: 'Revisar', description: 'Revise o conteúdo e valide os links.' }],
    files: [
      { path: 'index.html', content: '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Teste local</title></head><body><h1>Olá</h1><script src="app.js"></script></body></html>' },
      { path: 'styles.css', content: 'body { font-family: sans-serif; }' },
      { path: 'app.js', content: 'console.log("Qwen local");' },
      { path: 'README.md', content: '# Projeto gerado localmente\\n' }
    ],
    runInstructions: ['Abra index.html no navegador.'],
    deployInstructions: ['Publique os arquivos em HTTPS.'],
    limitations: ['Revise e teste antes de produção.']
  });

  const project = await importLocalSoftwareProject(user, {
    title: 'Site de teste local',
    projectType: 'website',
    objective: 'Criar um site responsivo simples para validar a integração local.',
    audience: 'Usuários de teste',
    features: 'Página inicial, navegação e contato',
    stack: 'HTML, CSS e JavaScript',
    generated
  });

  assert.equal(project.uid, uid);
  assert.equal(project.generationMode, 'local-qwen');
  assert.equal(project.status, 'generated');
  assert.ok(project.files.some((file) => file.path === 'index.html'));
  assert.ok(project.files.some((file) => file.path === 'README.md'));

  const saved = await getRecord('softwareProjects', project.projectId);
  assert.equal(saved?.uid, uid);
  assert.equal(saved?.generationMode, 'local-qwen');
  assert.equal(saved?.files?.length, 4);
});

test('Qwen local: rejeita saída sem arquivos válidos ou com caminho fora do projeto', async () => {
  const user = { uid: `local-qwen-invalid-${randomUUID()}`, email: 'invalid@teste.invalid', role: 'client' as const };
  await assert.rejects(() => importLocalSoftwareProject(user, {
    title: 'Projeto inválido',
    projectType: 'website',
    objective: 'Este projeto existe apenas para testar a validação de caminhos.',
    generated: JSON.stringify({ files: [{ path: '../fora-do-projeto.txt', content: 'não deve ser salvo' }] })
  }), /formato permitido/);
});
