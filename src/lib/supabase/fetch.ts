import "server-only";

const FETCH_TIMEOUT_MS = 20_000;

export function supabaseFetch(input: RequestInfo | URL, init?: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  const signals = [controller.signal];
  if (init?.signal) signals.push(init.signal);

  return fetch(input, {
    ...init,
    signal: signals.length > 1 ? mergeSignals(signals) : controller.signal,
  }).finally(() => clearTimeout(timeout));
}

function mergeSignals(signals: AbortSignal[]) {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort();
      break;
    }
    signal.addEventListener("abort", () => controller.abort(), { once: true });
  }
  return controller.signal;
}

const VPS_URL = "https://mecanica.db.flwdesk.com";
const VPS_SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3OTAwMjk2MDAsImV4cCI6MTk0NzcwOTYwMH0.DiNtBP8vUMyrYwv2A_j0TYN8AwbpY3tlIEnVABNrRAw";

function isLegacySupabaseHost(url?: string) {
  if (!url) return true;
  return url.includes("supabase.co") || url.includes("2.25.237.179");
}

export function getSupabaseEnv() {
  const rawUrl = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL)?.replace(/\/$/, "");
  const rawKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const url = isLegacySupabaseHost(rawUrl) ? VPS_URL : rawUrl;
  const serviceRoleKey = !rawKey || isLegacySupabaseHost(rawUrl) ? VPS_SERVICE_ROLE_KEY : rawKey;
  return { url, serviceRoleKey };
}

function cleanEnv(value?: string) {
  if (!value) return undefined;
  return value.trim().replace(/^["']|["']$/g, "");
}

export function supabaseRestHeaders(serviceRoleKey: string) {
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    Accept: "application/json",
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
}
