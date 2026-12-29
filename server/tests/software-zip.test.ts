import test from 'node:test';
import assert from 'node:assert/strict';
import { createZip, crc32 } from '../src/services/zip.js';

test('CRC32 calcula o checksum conhecido de uma string', () => {
  assert.equal(crc32(Buffer.from('123456789', 'utf8')), 0xcbf43926);
});

test('createZip gera um arquivo ZIP válido com nomes UTF-8', () => {
  const zip = createZip([
    { path: 'index.html', content: '<h1>Olá mundo</h1>' },
    { path: 'src/app.js', content: 'console.log("max IA");' },
    { path: '../fora.txt', content: 'não deve entrar' },
  ]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
});
