// Hosted Postgres (Supabase, Neon) needs an encrypted connection; a local database doesn't.
export function sslFor(url: string | undefined) {
  if (!url) return undefined;
  const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
  return host === "localhost" || host === "127.0.0.1" ? undefined : { rejectUnauthorized: false };
}
