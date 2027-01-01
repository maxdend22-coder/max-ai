// Vercel Express entrypoint. Register diagnostics before importing the application
// so module-initialization failures are captured in the runtime logs.
process.on('uncaughtExceptionMonitor', (error, origin) => {
  console.error('[MAX AI] uncaught exception during API startup:', origin, error instanceof Error ? error.stack : error);
});

process.on('unhandledRejection', (reason) => {
  console.error('[MAX AI] unhandled rejection during API startup:', reason instanceof Error ? reason.stack : reason);
});

let app;
try {
  ({ app } = await import('./dist/app.js'));
} catch (error) {
  console.error('[MAX AI] API bootstrap failed:', error instanceof Error ? error.stack : error);
  throw error;
}

export default app;
