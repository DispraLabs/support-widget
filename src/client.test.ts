import { describe, expect, it, vi } from "vitest";
import { createSupportClient, SupportApiError } from "./client";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("createSupportClient", () => {
  it("omits credentials, avoids X-Workspace-Id, and caches session per userKey", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("/sso")) {
        return jsonResponse(200, {
          data: {
            session_token: "sess_abc",
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
            viewer: { name: "Ada", email: "ada@example.com" },
          },
        });
      }
      if (url.endsWith("/requests")) {
        return jsonResponse(201, {
          data: { number: 42, ticket_token: "tk_1", follow_path: "/support/dispra/requests/42" },
        });
      }
      throw new Error(`unexpected URL ${url}`);
    });

    const getSsoToken = vi.fn(async () => "jwt_123");
    const client = createSupportClient({
      apiBase: "https://api.example.test/",
      portalSlug: "dispra",
      userKey: "user-1",
      getSsoToken,
      fetcher: fetcher as unknown as typeof fetch,
    });

    const created = await client.withSession((tok) =>
      client.createRequest(
        { topic: "Technical issue", impact: "major", subject: "Slow deploy", description: "Timed out" },
        tok,
      ),
    );
    expect(created.number).toBe(42);
    expect(getSsoToken).toHaveBeenCalledTimes(1);

    await client.withSession((tok) =>
      client.createRequest(
        { topic: "Billing", impact: "minor", subject: "Invoice", description: "Need PDF" },
        tok,
      ),
    );
    expect(getSsoToken).toHaveBeenCalledTimes(1);

    for (const c of calls) {
      expect(c.init?.credentials).toBe("omit");
      const h = (c.init?.headers ?? {}) as Record<string, string>;
      expect(h["X-Workspace-Id"]).toBeUndefined();
    }
    const reqCall = calls.find((c) => c.url.endsWith("/requests"));
    expect((reqCall?.init?.headers as Record<string, string>)["X-Support-Token"]).toBe("sess_abc");
    expect(JSON.parse(String(reqCall?.init?.body))).toMatchObject({ website: "" });
  });

  it("re-authenticates once when a cached session returns 401 unauthorized", async () => {
    window.localStorage.setItem(
      "dispra.support_widget.session.dispra.user-2",
      JSON.stringify({
        session_token: "stale_sess",
        expires_at: new Date(Date.now() + 600_000).toISOString(),
        viewer: { name: "Ada", email: "ada@example.com" },
      }),
    );

    let listAttempts = 0;
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const token = ((init?.headers ?? {}) as Record<string, string>)["X-Support-Token"];
      if (url.endsWith("/requests")) {
        listAttempts++;
        if (token === "stale_sess") {
          return jsonResponse(401, { error: { code: "unauthorized", message: "Expired" } });
        }
        return jsonResponse(200, { data: [{ number: 7, subject: "Re-authed", state: "open", state_label: "Open", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z" }] });
      }
      if (url.endsWith("/sso")) {
        return jsonResponse(200, {
          data: {
            session_token: "fresh_sess",
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
            viewer: { name: "Ada", email: "ada@example.com" },
          },
        });
      }
      throw new Error(`unexpected URL ${url}`);
    });

    const getSsoToken = vi.fn(async () => "jwt_fresh");
    const client = createSupportClient({
      apiBase: "https://api.example.test",
      portalSlug: "dispra",
      userKey: "user-2",
      getSsoToken,
      fetcher: fetcher as unknown as typeof fetch,
    });

    const rows = await client.withSession((tok) => client.listRequests(tok));
    expect(rows).toHaveLength(1);
    expect(rows[0].number).toBe(7);
    expect(listAttempts).toBe(2);
    expect(getSsoToken).toHaveBeenCalledTimes(1);
    expect(client.cachedSession()?.session_token).toBe("fresh_sess");
  });

  it("uploads attachment via API upload route with omit credentials", async () => {
    const calls: Array<{ url: string; method?: string; credentials?: RequestCredentials; headers?: Record<string, string> }> = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({
        url,
        method: init?.method,
        credentials: init?.credentials,
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      if (url.endsWith("/attachments")) {
        return jsonResponse(201, {
          data: { attachment_id: "att_1", upload_url: "https://r2.example.test/upload/att_1" },
        });
      }
      if (url.endsWith("/attachments/att_1/upload")) {
        return new Response(null, { status: 204 });
      }
      throw new Error(`unexpected URL ${url}`);
    });

    const client = createSupportClient({
      apiBase: "https://api.example.test",
      portalSlug: "dispra",
      fetcher: fetcher as unknown as typeof fetch,
    });

    const file = new File(["pngbytes"], "shot.png", { type: "image/png" });
    const att = await client.uploadAttachment(file, "sess_1");
    expect(att).toEqual({ id: "att_1", filename: "shot.png", content_type: "image/png", size: 8 });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual({
      url: "https://api.example.test/v1/support/public/dispra/attachments/att_1/upload",
      method: "POST",
      credentials: "omit",
      headers: {
        "Content-Type": "image/png",
        "X-Support-Token": "sess_1",
      },
    });
  });

  it("skips suggest calls shorter than 3 characters and throws SupportApiError on API failure", async () => {
    const fetcher = vi.fn(async () =>
      jsonResponse(503, { error: { code: "storage_off", message: "Storage off" } }),
    );
    const client = createSupportClient({
      apiBase: "https://api.example.test",
      portalSlug: "dispra",
      fetcher: fetcher as unknown as typeof fetch,
    });

    expect(await client.suggest("ab")).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();

    await expect(client.uploadAttachment(new File(["x"], "a.txt", { type: "text/plain" }))).rejects.toBeInstanceOf(
      SupportApiError,
    );
  });

  it("infers text/plain for .log attachments when browser leaves file.type empty", async () => {
    const seenContentTypes: string[] = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/attachments")) {
        const body = JSON.parse(String(init?.body)) as { content_type: string };
        seenContentTypes.push(body.content_type);
        return jsonResponse(201, {
          data: { attachment_id: "att_log", upload_url: "https://r2.example.test/upload/att_log" },
        });
      }
      if (url.endsWith("/attachments/att_log/upload")) {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        seenContentTypes.push(headers["Content-Type"]);
        return new Response(null, { status: 204 });
      }
      throw new Error(`unexpected URL ${url}`);
    });

    const client = createSupportClient({
      apiBase: "https://api.example.test",
      portalSlug: "dispra",
      fetcher: fetcher as unknown as typeof fetch,
    });

    const logFile = new File(["error line"], "service.log", { type: "" });
    const att = await client.uploadAttachment(logFile);
    expect(att.content_type).toBe("text/plain");
    expect(seenContentTypes).toEqual(["text/plain", "text/plain"]);
  });
});
