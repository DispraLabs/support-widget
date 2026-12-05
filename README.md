# @prethm/support-widget

Reusable Customer Support floating widget and framework-agnostic client for Dispra Support portals (`/v1/support/public/{slug}`).

## Install

```sh
npm install github:DispraLabs/support-widget#v0.1.3
```

## Usage (React)

```tsx
import { SupportWidget } from "@prethm/support-widget";
import "@prethm/support-widget/styles.css";

<SupportWidget
  apiBase="https://api.dispralabs.com"
  portalSlug="dispra"
  userKey={user.id}
  getSsoToken={async () => {
    const res = await fetch("/v1/me/support-token", { method: "POST", credentials: "include" });
    const { data } = await res.json();
    return data.token;
  }}
  defaultTopic="Technical issue"
  contextNote="Includes current page & project context"
  getContext={() => ({
    Page: window.location.href,
    Workspace: workspace.slug,
  })}
  portalUrl="https://projects.dispralabs.com/support/dispra"
/>;
```

## Client-only Usage (non-React / `<script>` embeds)

```ts
import { createSupportClient } from "@prethm/support-widget/client";

const client = createSupportClient({
  apiBase: "https://api.dispralabs.com",
  portalSlug: "dispra",
  userKey: user.id,
  getSsoToken: () => fetchSupportToken(),
});

const portal = await client.portal();
const created = await client.withSession((token) =>
  client.createRequest({
    topic: "Technical issue",
    impact: "minor",
    subject: "Build timeout",
    description: "Details...",
  }, token),
);
```

## Scripts

```sh
npm run typecheck
npm test
npm run build
npm run check
```
