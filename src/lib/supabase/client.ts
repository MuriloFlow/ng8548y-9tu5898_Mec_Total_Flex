import { createClient } from "@supabase/supabase-js";

const VPS_URL = "https://mecanica.db.flwdesk.com";
const VPS_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzkwMDI5NjAwLCJleHAiOjE5NDc3MDk2MDB9.yPgutsfUlQPS6mjSegQU8MRTaPNK9cKqJiSopVh0GDA";

function isLegacySupabaseHost(url?: string) {
  if (!url) return true;
  return url.includes("supabase.co") || url.includes("2.25.237.179");
}

function resolvedBrowserEnv() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const rawAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const url = isLegacySupabaseHost(rawUrl) ? VPS_URL : rawUrl;
  const anonKey = !rawAnon || isLegacySupabaseHost(rawUrl) ? VPS_ANON_KEY : rawAnon;
  return { url, anonKey };
}

export function isSupabaseBrowserConfigured() {
  const { url, anonKey } = resolvedBrowserEnv();
  return Boolean(url && anonKey);
}

export function createSupabaseBrowserClient() {
  const { url, anonKey } = resolvedBrowserEnv();

  if (!url || !anonKey) return null;

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
