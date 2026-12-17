import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.resetModules(); });

describe("signed media across request lifetimes", () => {
  it("does not make a second request await an unfinished first key import", async () => {
    vi.stubGlobal("crypto", webcrypto);
    vi.stubEnv("ADMIN_SESSION_SECRET", "test-only-media-signing-secret-32-characters");
    const original = crypto.subtle.importKey.bind(crypto.subtle);
    const spy = vi.spyOn(crypto.subtle, "importKey");
    spy.mockImplementationOnce(() => new Promise<CryptoKey>(() => {}));
    spy.mockImplementation(original);
    const { proxyPath, encodeHeaders, verifyProxy } = await import("@/lib/hls-proxy.server");
    void proxyPath("https://example.com/unfinished.mp4", encodeHeaders({}));
    const path = await proxyPath("https://example.com/video.mp4", encodeHeaders({ Referer: "https://example.com/" }));
    const params = new URL(path, "https://example.com").searchParams;
    expect((await verifyProxy(params))?.url).toBe("https://example.com/video.mp4");
    expect(spy).toHaveBeenCalledTimes(2);
    params.set("u", "tampered");
    expect(await verifyProxy(params)).toBeNull();
  });
});

describe("upstream retries", () => {
  it("retries a temporary upstream failure twice before giving up", async () => {
    const { fetchUpstream } = await import("@/lib/hls-proxy.server");
    const f = vi.fn().mockRejectedValueOnce(new Error("reset")).mockResolvedValueOnce(new Response("", { status: 502 })).mockResolvedValueOnce(new Response("ok"));
    vi.stubGlobal("fetch", f);
    const res = await fetchUpstream("https://example.com/seg.ts", {}, { delayMs: 1 });
    expect(res?.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(3);
  });
  it("does not retry a missing file", async () => {
    const { fetchUpstream } = await import("@/lib/hls-proxy.server");
    const f = vi.fn().mockResolvedValue(new Response("", { status: 404 }));
    vi.stubGlobal("fetch", f);
    expect((await fetchUpstream("https://example.com/gone.ts", {}, { delayMs: 1 }))?.status).toBe(404);
    expect(f).toHaveBeenCalledOnce();
  });
  it("reports an unreachable host after three attempts", async () => {
    const { fetchUpstream } = await import("@/lib/hls-proxy.server");
    const f = vi.fn().mockRejectedValue(new Error("down"));
    vi.stubGlobal("fetch", f);
    expect(await fetchUpstream("https://example.com/x.ts", {}, { delayMs: 1 })).toBeNull();
    expect(f).toHaveBeenCalledTimes(3);
  });
});
