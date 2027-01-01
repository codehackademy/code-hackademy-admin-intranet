import { getSupabase } from "@/lib/supabase";
import { env } from "@/lib/env";
import { ALLOWED_ROLES } from "@/lib/auth";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

function destination(path: "/login?error=link" | "/set-password") {
  return new Response(null, { status: 303, headers: { ...headers, Location: path } });
}

// A link preview must never redeem an invitation. New email templates keep
// the credential in the fragment, outside HTTP request URLs and access logs.
export function GET() {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Confirm your email | Code Hackademy</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;background:#f8f7f2;color:#10181b;font:16px/1.55 Arial,sans-serif}
main{max-width:490px;margin:9vh auto;padding:20px}section{padding:32px;border:2px solid;border-radius:20px;background:white}
img{display:block;width:210px;margin:0 auto 28px}h1{font-size:27px;line-height:1.2;margin:0}
button{font:inherit;font-weight:bold;border:2px solid;border-radius:12px;background:#ff5900;color:#10181b;padding:12px 18px;cursor:pointer}
a{color:inherit}small{display:block;margin-top:22px;color:#485359}
</style></head><body><main><img src="/brand/logo.png" alt="Code Hackademy">
<section><h1 id="title">Confirm your email</h1>
<p id="note">Only continue if this email was sent to you.</p>
<form method="post" action="/auth/confirm" hidden><button>Continue to password setup</button></form>
<noscript>Enable JavaScript and reopen the email link.</noscript>
<small>Need a new link? <a href="/forgot-password">Request a password reset</a> or contact your administrator for an invitation.</small>
</section></main>
<script nonce="${nonce}">
const query = new URLSearchParams(location.search);
const fragment = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, "", "/auth/confirm");
const params = fragment.has("token_hash") ? fragment : query;
const form = document.querySelector("form");
const type = params.get("type");
const direct = params.get("token_hash") && (type === "invite" || type === "recovery");
const code = query.get("code");
if (!query.has("error") && !fragment.has("error") && (direct || code)) {
  document.getElementById("title").textContent = type === "invite" ? "Accept your invitation" : "Choose a new password";
  for (const key of direct ? ["token_hash","type"] : ["code"]) {
    const field = document.createElement("input");
    field.type = "hidden"; field.name = key; field.value = params.get(key);
    form.appendChild(field);
  }
  form.hidden = false;
  form.addEventListener("submit", () => { form.querySelector("button").disabled = true; });
} else {
  document.getElementById("title").textContent = "This link cannot be used";
  document.getElementById("note").textContent = "Open the newest email. Older links can expire or may have already been used.";
}
</script></body></html>`, { headers: {
    ...headers, "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": `default-src 'none'; img-src 'self'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  } });
}

export async function POST(request: Request) {
  const failed = () => destination("/login?error=link");
  if (request.headers.get("origin") !== new URL(env.siteUrl).origin ||
      request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded" ||
      Number(request.headers.get("content-length")) > 4096) {
    return new Response("Invalid request", { status: 403, headers });
  }
  try {
    const data = new URLSearchParams(await request.text());
    const type = data.get("type");
    const hash = data.get("token_hash");
    const code = data.get("code");
    const keys = [...data.keys()].sort().join(",");
    const valid = (v: string | null): v is string => !!v && /^[a-zA-Z0-9._~-]{10,1024}$/.test(v);
    const sb = await getSupabase();
    const result = keys === "code" && valid(code)
      ? await sb.auth.exchangeCodeForSession(code)
      : keys === "token_hash,type" && valid(hash) && (type === "invite" || type === "recovery")
        ? await sb.auth.verifyOtp({ type, token_hash: hash })
        : null;
    if (!result || result.error || !result.data.session || !result.data.user) return failed();
    const { data: profile } = await sb.from("profiles").select("role, status")
      .eq("id", result.data.user.id).maybeSingle();
    if (!profile || !ALLOWED_ROLES.includes(profile.role) || profile.status !== "ACTIVE") {
      await sb.auth.signOut({ scope: "local" });
      return failed();
    }
    return destination("/set-password");
  } catch {
    return failed();
  }
}
