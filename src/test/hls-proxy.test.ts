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