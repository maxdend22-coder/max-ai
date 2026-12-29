import { app } from './app.js';
import { env } from './config/env.js';
import { storeMode } from './store.js';
import { startVideoWorker } from './worker.js';

app.listen(env.port, '0.0.0.0', () => {
  console.log(`max IA API ouvindo em http://0.0.0.0:${env.port}`);
  console.log(`Armazenamento: ${storeMode()}`);
  console.log(`Servir frontends estáticos: ${env.serveStatic ? 'sim' : 'não'}`);
  if (env.nodeEnv !== 'production' && env.devAuthEnabled) {
    console.log('Autenticação demo habilitada: somente para teste local.');
  }
  if (env.embeddedWorker) {
    startVideoWorker();
  }
});
