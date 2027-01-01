import { beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/auth/confirm/route";

const h = vi.hoisted(() => ({
  verifyOtp: vi.fn(), exchangeCodeForSession: vi.fn(), signOut: vi.fn(), maybeSingle: vi.fn(),
}));
vi.mock("@/lib/env", () => ({ env: { siteUrl: "https://test.example" } }));
vi.mock("@/lib/auth", () => ({ ALLOWED_ROLES: ["ALLOWED"] }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: async () => ({
    auth: h,
    from: () => ({select: () => ({eq: () => ({maybeSingle: h.maybeSingle})})}),
  }),
}));

const post = (values: Record<string,string>, origin = "https://test.example") =>
  POST(new Request("https://test.example/auth/confirm", {
    method: "POST", headers: {origin}, body: new URLSearchParams(values),
  }));

beforeEach(() => {
  vi.resetAllMocks();
  const success = { data: { session: {}, user: { id:"user" } }, error: null };
  h.verifyOtp.mockResolvedValue(success);
  h.exchangeCodeForSession.mockResolvedValue(success);
  h.maybeSingle.mockResolvedValue({data:{role:"ALLOWED",status:"ACTIVE"}});
});
it("does not consume email credentials on GET", () => {
  expect(GET().headers.get("cache-control")).toContain("no-store");
  expect(h.verifyOtp).not.toHaveBeenCalled();
  expect(h.exchangeCodeForSession).not.toHaveBeenCalled();
});
it.each(["invite","recovery"])("confirms %s on submit", async type => {
  const body = {type,token_hash:"pkce_abcdefgh12345"};
  expect((await post(body)).headers.get("location")).toBe("/set-password");
  expect(h.verifyOtp).toHaveBeenCalledWith(body);
});
it("exchanges PKCE and rejects cross-origin or ambiguous input", async () => {
  const code = "a1b2c3d4e5f6";
  expect((await post({code})).status).toBe(303);
  expect((await post({code}, "https://untrusted.example")).status).toBe(403);
  expect((await post({code,type:"invite"})).headers.get("location")).toBe("/login?error=link");
  expect(h.exchangeCodeForSession).toHaveBeenCalledTimes(1);
});
it("rejects expired links and clears a session for the wrong app",async()=>{
  h.verifyOtp.mockResolvedValueOnce({error:{code:"otp_expired"}});
  const body = {type:"invite",token_hash:"0123456789abcdef"};
  expect((await post(body)).headers.get("location")).toBe("/login?error=link");
  h.maybeSingle.mockResolvedValueOnce({data:{role:"OTHER",status:"ACTIVE"}});
  expect((await post(body)).headers.get("location")).toBe("/login?error=link");
  expect(h.signOut).toHaveBeenCalledWith({scope:"local"});
});
