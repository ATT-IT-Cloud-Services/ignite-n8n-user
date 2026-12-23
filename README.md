# ignite-n8n-user

n8n community node **Ignite** for the Ignite customer API.

The node covers the complete customer API (generated from every backend route
and the API documentation: 831 operations across 26 API areas). It adapts the
visible resources and operations to the presented API key:

- calls `GET /api-key-info` before loading the Resource and Operation dropdowns,
- lists only API areas allowed by the token scopes,
- hides write operations for read-only keys,
- re-checks scopes/permissions at execution time,
- IP allowlists are enforced by the Ignite backend before the operation runs.

## Installation

```bash
npm install
npm run build
npm pack
```

In n8n install the packed tarball as a community node (`n8n-nodes-ignite`), or
install from this repository/folder after building `dist/`.

## Creating the credential

1. In Ignite open **Dashboard → Settings → API keys**.
2. Create a key; optionally restrict it to **API areas** and/or an **IP
   allowlist** (one IP or IPv4/IPv6 CIDR per line). Existing keys without
   restrictions can access every area from every IP.
3. In n8n create an **Ignite API** credential:
   - **Base URL**: `https://api.<platform-domain>`
   - **API Key**: the `ek_…` key

The credential test calls `GET /api-key-info`. The token sends the `X-Api-Key`
header.

## Operations

- **Resource** — allowed API area (Services, Domains, Billing, …)
- **Operation** — allowed `METHOD /path` route
- **Path Parameters / Query Parameters / Request Body** — JSON objects; path
  parameters replace `[id]` segments
- **Response Property** — optional dot path
- **Custom API Request** — raw method + path; token scopes and IP restrictions
  still apply

## CI / releases

The standalone repository workflow is generated from the Ignite monorepo
(`deploy/templates/n8n.github-workflow.yml`). Every job runs on the `leaseweb`
self-hosted runner. On `main` it builds the package, packs the npm tarball and
publishes a GitHub release with the tarball, `dist` archive and source archive.
