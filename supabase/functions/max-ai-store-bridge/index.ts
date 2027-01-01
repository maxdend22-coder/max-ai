import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const EXPECTED_TOKEN_SHA256 = "4d9196dc29cf33135e1fa784afb3c971225d93aad82a095a14cf73166ab878bc";
const ALLOWED_COLLECTIONS = new Set([
  "users", "subscriptions", "chatSessions", "memories", "videoProjects",
  "videoLocalAttempts", "softwareProjects", "payments", "settings",
  "integrations", "appConfig", "ownerIntegrations",
]);
const ALLOWED_RPCS = new Set([
  "max_ai_upsert_record",
  "max_ai_claim_video_project",
  "max_ai_activate_plan",
  "max_ai_activate_paid_plan",
  "max_ai_consume_usage",
]);

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);

  const bearer = request.headers.get("authorization") || "";
  const token = bearer.startsWith("Bearer ") ? bearer.slice(7).trim() : "";
  if (!token || await sha256Hex(token) !== EXPECTED_TOKEN_SHA256) {
    return json({ error: "UNAUTHORIZED" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) return json({ error: "SUPABASE_SERVICE_ROLE_UNAVAILABLE" }, 503);

  let input: any;
  try {
    input = await request.json();
  } catch {
    return json({ error: "INVALID_JSON" }, 400);
  }

  const rawPath = typeof input?.path === "string" ? input.path : "";
  const method = typeof input?.method === "string" ? input.method.toUpperCase() : "GET";
  if (!rawPath || rawPath.startsWith("/") || rawPath.includes("..") || rawPath.includes("#")) {
    return json({ error: "INVALID_STORAGE_PATH" }, 400);
  }

  const baseUrl = supabaseUrl.endsWith("/") ? supabaseUrl.slice(0, -1) : supabaseUrl;
  let target: URL;
  try {
    target = new URL(rawPath, baseUrl + "/rest/v1/");
  } catch {
    return json({ error: "INVALID_STORAGE_PATH" }, 400);
  }

  const base = new URL(baseUrl);
  if (target.origin !== base.origin || !target.pathname.startsWith("/rest/v1/")) {
    return json({ error: "STORAGE_PATH_OUTSIDE_ALLOWLIST" }, 403);
  }

  const resource = target.pathname.slice("/rest/v1/".length);
  if (resource === "max_ai_records") {
    const filter = target.searchParams.get("collection") || "";
    const collection = filter.startsWith("eq.") ? filter.slice(3) : "";
    if (!ALLOWED_COLLECTIONS.has(collection) || !["GET", "DELETE"].includes(method)) {
      return json({ error: "RECORD_OPERATION_NOT_ALLOWED" }, 403);
    }
  } else if (resource.startsWith("rpc/")) {
    const rpc = resource.slice(4);
    if (!ALLOWED_RPCS.has(rpc) || method !== "POST") {
      return json({ error: "RPC_OPERATION_NOT_ALLOWED" }, 403);
    }
  } else {
    return json({ error: "STORAGE_RESOURCE_NOT_ALLOWED" }, 403);
  }

  const outgoingHeaders = new Headers({
    apikey: serviceKey,
    authorization: "Bearer " + serviceKey,
    "content-type": "application/json",
  });
  const suppliedHeaders = input?.headers && typeof input.headers === "object" ? input.headers : {};
  for (const name of ["prefer", "range", "range-unit"]) {
    const value = suppliedHeaders[name];
    if (typeof value === "string" && value.length <= 200) outgoingHeaders.set(name, value);
  }

  let body: string | undefined;
  if (method !== "GET" && method !== "HEAD" && input?.payload !== undefined) {
    body = JSON.stringify(input.payload);
  }

  try {
    const response = await fetch(target.toString(), { method, headers: outgoingHeaders, body });
    const responseBody = response.status === 204 ? null : await response.arrayBuffer();
    return new Response(responseBody, {
      status: response.status,
      headers: {
        "content-type": response.headers.get("content-type") || "application/json",
        "cache-control": "no-store",
      },
    });
  } catch {
    return json({ error: "SUPABASE_STORAGE_UPSTREAM_FAILED" }, 502);
  }
});
