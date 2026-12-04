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
});
