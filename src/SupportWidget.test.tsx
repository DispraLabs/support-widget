import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SupportWidget } from "./SupportWidget";

function json(status: number, data: unknown): Response {
  return new Response(status === 204 ? null : JSON.stringify({ data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("SupportWidget", () => {
  it("opens, suggests articles when available, submits report with context, and supports My requests lifecycle", async () => {
    const requestsStore: Array<{
      number: number;
      subject: string;
      state: string;
      state_label: string;
      created_at: string;
      updated_at: string;
      can_reply: boolean;
      can_solve: boolean;
      can_reopen: boolean;
      rating: { score: number; comment?: string } | null;
      messages: Array<{ id: string; from: "you" | "support"; author_name: string; body: string; created_at: string; attachments: [] }>;
    }> = [];

    let lastCreatedBody: Record<string, unknown> | null = null;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (method === "GET" && url.endsWith("/v1/support/public/dispra")) {
        return json(200, {
          name: "Dispra Labs",
          popular_docs: [],
          forms: [
            { topic: "Billing", description: "Invoices", fields: [] },
            { topic: "Technical issue", description: "Broken", fields: [] },
          ],
          impact_options: [
            { code: "blocked", label: "I can't work at all" },
            { code: "major", label: "It's badly affecting my work" },
            { code: "minor", label: "It's a small problem" },
          ],
          first_reply_minutes: 30,
          access_mode: "signed_in",
          signin_url: "https://auth.example.test/signin",
        });
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/sso")) {
        return json(200, {
          session_token: "sess_widget",
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          viewer: { name: "Ada Lovelace", email: "ada@example.com" },
        });
      }
      if (method === "GET" && url.includes("/v1/support/public/dispra/suggest?")) {
        return json(200, [{ slug: "fix-build", title: "Fixing slow builds", snippet: "Check cache settings" }]);
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/requests")) {
        lastCreatedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        const item = {
          number: 101,
          subject: String(lastCreatedBody.subject),
          state: "new",
          state_label: "Open",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          can_reply: true,
          can_solve: true,
          can_reopen: false,
          rating: null,
          messages: [
            {
              id: "msg_1",
              from: "you" as const,
              author_name: "Ada Lovelace",
              body: String(lastCreatedBody.description),
              created_at: new Date().toISOString(),
              attachments: [] as [],
            },
          ],
        };
        requestsStore.push(item);
        return json(201, { number: 101, ticket_token: "tk_101" });
      }
      if (method === "GET" && url.endsWith("/v1/support/public/dispra/requests")) {
        return json(
          200,
          requestsStore.map(({ number, subject, state, state_label, created_at, updated_at }) => ({
            number,
            subject,
            state,
            state_label,
            created_at,
            updated_at,
          })),
        );
      }
      if (method === "GET" && url.endsWith("/v1/support/public/dispra/requests/101")) {
        return json(200, requestsStore[0]);
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/requests/101/messages")) {
        const body = JSON.parse(String(init?.body)) as { body: string };
        const msg = {
          id: "msg_2",
          from: "you" as const,
          author_name: "Ada Lovelace",
          body: body.body,
          created_at: new Date().toISOString(),
          attachments: [] as [],
        };
        requestsStore[0].messages.push(msg);
        return json(201, msg);
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/requests/101/solve")) {
        requestsStore[0].state = "solved";
        requestsStore[0].state_label = "Solved";
        requestsStore[0].can_reply = false;
        requestsStore[0].can_solve = false;
        requestsStore[0].can_reopen = true;
        return json(204, undefined);
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/requests/101/rating")) {
        const body = JSON.parse(String(init?.body)) as { score: number; comment?: string };
        requestsStore[0].rating = { score: body.score, comment: body.comment };
        return json(204, undefined);
      }
      throw new Error(`Unhandled fetch: ${method} ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <SupportWidget
        apiBase="https://api.example.test"
        portalSlug="dispra"
        userKey="u1"
        defaultTopic="Technical issue"
        getSsoToken={async () => "jwt_abc"}
        contextNote="Includes current page & project context"
        getContext={() => ({
          Page: "https://cloud.example.test/w/org/proj/prod",
          Service: "web-api",
        })}
        portalUrl="https://projects.example.test/support/dispra"
      />,
    );

    const trigger = screen.getByRole("button", { name: "Support & feedback" });
    await user.click(trigger);

    await screen.findByText("Ada Lovelace · ada@example.com");
    expect((screen.getByLabelText("Topic") as HTMLSelectElement).value).toBe("Technical issue");

    await user.type(screen.getByLabelText("Subject"), "Build keeps failing");
    await screen.findByText("Fixing slow builds");

    await user.type(screen.getByLabelText("What happened?"), "Container exited with 137");
    await user.selectOptions(screen.getByLabelText("Impact"), "major");

    await user.click(screen.getByRole("button", { name: "View" }));
    expect(screen.getByText("https://cloud.example.test/w/org/proj/prod")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Send report" }));
    await screen.findByText("Request #101 received");

    expect(lastCreatedBody).toMatchObject({
      topic: "Technical issue",
      impact: "major",
      subject: "Build keeps failing",
      website: "",
    });
    expect(String(lastCreatedBody?.["description"])).toContain("Container exited with 137");
    expect(String(lastCreatedBody?.["description"])).toContain("- Service: web-api");

    await user.click(screen.getByRole("button", { name: "View request" }));
    await screen.findByText("Build keeps failing");

    await user.type(screen.getByPlaceholderText("Write a reply…"), "Adding extra logs");
    await user.click(screen.getByRole("button", { name: "Reply" }));
    await screen.findByText("Adding extra logs");

    await user.click(screen.getByRole("button", { name: "Mark as solved" }));
    await waitFor(() => expect(screen.getByText("Solved")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Rate 5 stars" }));
    await waitFor(() => expect(requestsStore[0].rating?.score).toBe(5));
  });

  it("updates displayed context on getContext change without re-fetching portal or requests", async () => {
    let portalCalls = 0;
    let listCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (method === "GET" && url.endsWith("/v1/support/public/dispra")) {
        portalCalls++;
        return json(200, {
          name: "Dispra Labs",
          popular_docs: [],
          forms: [],
          impact_options: [],
          first_reply_minutes: 30,
          access_mode: "signed_in",
        });
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/sso")) {
        return json(200, {
          session_token: "sess_ctx",
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          viewer: { name: "Ada", email: "ada@example.com" },
        });
      }
      if (method === "GET" && url.endsWith("/v1/support/public/dispra/requests")) {
        listCalls++;
        return json(200, []);
      }
      throw new Error(`Unhandled fetch: ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    const { rerender } = render(
      <SupportWidget
        apiBase="https://api.example.test"
        portalSlug="dispra"
        userKey="u-ctx"
        getSsoToken={async () => "jwt_ctx"}
        getContext={() => ({ Page: "https://cloud.example.test/w/org/proj-a", Service: "api" })}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Support & feedback" }));
    await screen.findByText("Ada · ada@example.com");
    await user.click(screen.getByRole("button", { name: "View" }));
    expect(screen.getByText("https://cloud.example.test/w/org/proj-a")).toBeInTheDocument();

    rerender(
      <SupportWidget
        apiBase="https://api.example.test"
        portalSlug="dispra"
        userKey="u-ctx"
        getSsoToken={async () => "jwt_ctx"}
        getContext={() => ({ Page: "https://cloud.example.test/w/org/proj-b", Service: "worker" })}
      />,
    );

    await waitFor(() =>
      expect(screen.getByText("https://cloud.example.test/w/org/proj-b")).toBeInTheDocument(),
    );
    expect(portalCalls).toBe(1);
    expect(listCalls).toBe(1);
  });

  it("refreshes a server-revoked cached session on initial requests load and updates viewer", async () => {
    window.localStorage.setItem(
      "dispra.support_widget.session.dispra.u-revoked",
      JSON.stringify({
        session_token: "revoked_tok",
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        viewer: { name: "Old Name", email: "old@example.com" },
      }),
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const token = ((init?.headers ?? {}) as Record<string, string>)["X-Support-Token"];
      if (method === "GET" && url.endsWith("/v1/support/public/dispra")) {
        return json(200, {
          name: "Dispra Labs",
          popular_docs: [],
          forms: [],
          impact_options: [],
          first_reply_minutes: 30,
          access_mode: "signed_in",
        });
      }
      if (method === "GET" && url.endsWith("/v1/support/public/dispra/requests")) {
        if (token === "revoked_tok") {
          return new Response(
            JSON.stringify({ error: { code: "unauthorized", message: "Expired" } }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          );
        }
        return json(200, [
          {
            number: 55,
            subject: "Recovered ticket",
            state: "open",
            state_label: "Open",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]);
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/sso")) {
        return json(200, {
          session_token: "fresh_tok",
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          viewer: { name: "New Name", email: "new@example.com" },
        });
      }
      throw new Error(`Unhandled fetch: ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const getSsoToken = vi.fn(async () => "jwt_fresh");
    const user = userEvent.setup();
    render(
      <SupportWidget
        apiBase="https://api.example.test"
        portalSlug="dispra"
        userKey="u-revoked"
        getSsoToken={getSsoToken}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Support & feedback" }));
    await screen.findByText("New Name · new@example.com");
    expect(getSsoToken).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("tab", { name: /My requests/i }));
    await screen.findByText("Recovered ticket");
  });

  it("clears prior viewer subtitle and request list when userKey changes", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (method === "GET" && url.endsWith("/v1/support/public/dispra")) {
        return json(200, {
          name: "Dispra Labs",
          popular_docs: [],
          forms: [],
          impact_options: [],
          first_reply_minutes: 30,
          access_mode: "signed_in",
        });
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/sso")) {
        const body = JSON.parse(String(init?.body)) as { token: string };
        return json(200, {
          session_token: `sess_${body.token}`,
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          viewer:
            body.token === "jwt_u1"
              ? { name: "User One", email: "u1@example.com" }
              : { name: "User Two", email: "u2@example.com" },
        });
      }
      if (method === "GET" && url.endsWith("/v1/support/public/dispra/requests")) {
        const token = ((init?.headers ?? {}) as Record<string, string>)["X-Support-Token"];
        return json(
          200,
          token === "sess_jwt_u1"
            ? [
                {
                  number: 11,
                  subject: "User One Secret Bug",
                  state: "open",
                  state_label: "Open",
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
              ]
            : [],
        );
      }
      throw new Error(`Unhandled fetch: ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    const { rerender } = render(
      <SupportWidget
        apiBase="https://api.example.test"
        portalSlug="dispra"
        userKey="user-a"
        user={{ name: "User One", email: "u1@example.com" }}
        getSsoToken={async () => "jwt_u1"}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Support & feedback" }));
    await screen.findByText("User One · u1@example.com");
    await user.click(screen.getByRole("tab", { name: /My requests/i }));
    await screen.findByText("User One Secret Bug");

    rerender(
      <SupportWidget
        apiBase="https://api.example.test"
        portalSlug="dispra"
        userKey="user-b"
        user={{ name: "User Two", email: "u2@example.com" }}
        getSsoToken={async () => "jwt_u2"}
      />,
    );

    expect(screen.queryByText("User One · u1@example.com")).not.toBeInTheDocument();
    expect(screen.queryByText("User One Secret Bug")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("User Two · u2@example.com")).toBeInTheDocument());
  });

  it("clears current thread view while switching and ignores stale out-of-order responses", async () => {
    let resolveFirst: ((r: Response) => void) | undefined;
    let resolveSecond: ((r: Response) => void) | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (method === "GET" && url.endsWith("/v1/support/public/dispra")) {
        return json(200, {
          name: "Dispra Labs",
          popular_docs: [],
          forms: [],
          impact_options: [],
          first_reply_minutes: 30,
          access_mode: "signed_in",
        });
      }
      if (method === "POST" && url.endsWith("/v1/support/public/dispra/sso")) {
        return json(200, {
          session_token: "sess_race",
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          viewer: { name: "Ada", email: "ada@example.com" },
        });
      }
      if (method === "GET" && url.endsWith("/v1/support/public/dispra/requests")) {
        return json(200, [
          {
            number: 101,
            subject: "First ticket",
            state: "open",
            state_label: "Open",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          {
            number: 102,
            subject: "Second ticket",
            state: "open",
            state_label: "Open",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]);
      }
      if (method === "GET" && url.endsWith("/v1/support/public/dispra/requests/101")) {
        return new Promise<Response>((resolve) => {
          resolveFirst = resolve;
        });
      }
      if (method === "GET" && url.endsWith("/v1/support/public/dispra/requests/102")) {
        return new Promise<Response>((resolve) => {
          resolveSecond = resolve;
        });
      }
      throw new Error(`Unhandled fetch: ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <SupportWidget
        apiBase="https://api.example.test"
        portalSlug="dispra"
        userKey="u-race"
        getSsoToken={async () => "jwt_race"}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Support & feedback" }));
    await user.click(screen.getByRole("tab", { name: /My requests/i }));
    await screen.findByText("First ticket");

    await user.click(screen.getByText("First ticket"));
    await screen.findByText("Loading request #101…");
    resolveFirst!(
      json(200, {
        number: 101,
        subject: "First ticket",
        state: "open",
        state_label: "Open",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        can_reply: true,
        can_solve: true,
        can_reopen: false,
        rating: null,
        messages: [
          {
            id: "m101",
            from: "you",
            author_name: "Ada",
            body: "Body from 101",
            created_at: new Date().toISOString(),
            attachments: [],
          },
        ],
      }),
    );
    await screen.findByText("Body from 101");

    await user.click(screen.getByRole("button", { name: "All requests" }));
    await screen.findByText("Second ticket");

    await user.click(screen.getByText("First ticket"));
    await screen.findByText("Loading request #101…");
    await user.click(screen.getByRole("tab", { name: /My requests/i }));
    await screen.findByText("Second ticket");
    await user.click(screen.getByText("Second ticket"));

    await screen.findByText("Loading request #102…");
    expect(screen.queryByText("Body from 101")).not.toBeInTheDocument();

    resolveFirst!(
      json(200, {
        number: 101,
        subject: "First ticket",
        state: "open",
        state_label: "Open",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        can_reply: true,
        can_solve: true,
        can_reopen: false,
        rating: null,
        messages: [
          {
            id: "m101-stale",
            from: "you",
            author_name: "Ada",
            body: "Stale body 101",
            created_at: new Date().toISOString(),
            attachments: [],
          },
        ],
      }),
    );
    resolveSecond!(
      json(200, {
        number: 102,
        subject: "Second ticket",
        state: "open",
        state_label: "Open",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        can_reply: true,
        can_solve: true,
        can_reopen: false,
        rating: null,
        messages: [
          {
            id: "m102",
            from: "you",
            author_name: "Ada",
            body: "Body from 102",
            created_at: new Date().toISOString(),
            attachments: [],
          },
        ],
      }),
    );

    await screen.findByText("Body from 102");
    expect(screen.queryByText("Stale body 101")).not.toBeInTheDocument();
  });

  it("uses ticket_token on open portals for View request and thread replies without SSO", async () => {
    let seenGetToken = "";
    let seenReplyToken = "";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const token = ((init?.headers ?? {}) as Record<string, string>)["X-Support-Token"] ?? "";

      if (method === "GET" && url.endsWith("/v1/support/public/open-help")) {
        return json(200, {
          name: "Open Help",
          popular_docs: [],
          forms: [],
          impact_options: [],
          first_reply_minutes: 0,
          access_mode: "open",
        });
      }
      if (method === "POST" && url.endsWith("/v1/support/public/open-help/requests")) {
        return json(201, { number: 77, ticket_token: "tk_open_77" });
      }
      if (method === "GET" && url.endsWith("/v1/support/public/open-help/requests/77")) {
        seenGetToken = token;
        return json(200, {
          number: 77,
          subject: "Open portal question",
          state: "new",
          state_label: "New",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          can_reply: true,
          can_solve: true,
          can_reopen: false,
          rating: null,
          messages: [
            {
              id: "m1",
              from: "you",
              author_name: "Visitor",
              body: "Hello from open portal",
              created_at: new Date().toISOString(),
              attachments: [],
            },
          ],
        });
      }
      if (method === "POST" && url.endsWith("/v1/support/public/open-help/requests/77/messages")) {
        seenReplyToken = token;
        return json(201, {
          id: "m2",
          from: "you",
          author_name: "Visitor",
          body: "Extra details",
          created_at: new Date().toISOString(),
          attachments: [],
        });
      }
      throw new Error(`Unhandled fetch: ${method} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<SupportWidget apiBase="https://api.example.test" portalSlug="open-help" />);

    await user.click(screen.getByRole("button", { name: "Support & feedback" }));
    await user.type(screen.getByLabelText("Email"), "visitor@example.com");
    await user.type(screen.getByLabelText("Subject"), "Open portal question");
    await user.type(screen.getByLabelText("What happened?"), "Hello from open portal");
    await user.click(screen.getByRole("button", { name: "Send report" }));

    await screen.findByText("Request #77 received");
    await user.click(screen.getByRole("button", { name: "View request" }));
    await screen.findByText("Open portal question");
    expect(seenGetToken).toBe("tk_open_77");

    await user.type(screen.getByPlaceholderText("Write a reply…"), "Extra details");
    await user.click(screen.getByRole("button", { name: "Reply" }));
    await waitFor(() => expect(seenReplyToken).toBe("tk_open_77"));
  });
});
