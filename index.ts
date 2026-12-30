import express from 'express';
import { app } from './server/src/app.js';

// Vercel serves this exported Express app as one function; do not call app.listen() here.
if (typeof app !== 'function' || typeof (app as any).listen !== 'function') {
  throw new Error('MAX AI API failed to initialize the Express application.');
}
void express;
export default app;
