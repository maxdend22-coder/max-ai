// Netlify Server entrypoint for the existing Express API.
// Use the temporary filesystem only for transient video files; persistent data stays in Supabase.
process.env.VIDEO_STORAGE_DIR ||= "/tmp/tavunor-videos";

const { app } = await import("../../server/dist/app.js");

export default app;
