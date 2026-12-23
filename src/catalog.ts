export type CatalogOperation = {
  id: string;
  name: string;
  method: string;
  path: string;
  description: string;
  pathParams: string[];
  hasBody: boolean;
};

export type CatalogResource = {
  id: string;
  name: string;
  description: string;
  operations: CatalogOperation[];
};

export type ScopeCatalog = {
  scope: "user" | "admin";
  resources: CatalogResource[];
  total: number;
};

export type CredentialInfo = {
  kind: string;
  id: string | null;
  name: string | null;
  permissions: string[];
  scopes: string[] | null;
  ipRestricted: boolean;
  expiresAt: string | null;
};

export type NodeCredentialConfig = {
  credentialType: string;
  headerName: string;
  secretField: string;
  infoPath: string;
};

export function normalizeCredentialInfo(raw: unknown): CredentialInfo {
  const root = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const credential = (root.credential && typeof root.credential === "object"
    ? root.credential
    : {}) as Record<string, unknown>;
  const rawPermissions = Array.isArray(credential.permissions)
    ? credential.permissions.filter((value): value is string => typeof value === "string")
    : [];
  const permissions = rawPermissions.length > 0 ? rawPermissions : ["read", "write"];
  const rawScopes = Array.isArray(credential.scopes)
    ? credential.scopes.filter((value): value is string => typeof value === "string")
    : null;
  return {
    kind: typeof credential.kind === "string" ? credential.kind : "api-key",
    id: typeof credential.id === "string" ? credential.id : null,
    name: typeof credential.name === "string" ? credential.name : null,
    permissions,
    scopes: rawScopes && rawScopes.length > 0 ? rawScopes : null,
    ipRestricted: credential.ipRestricted === true,
    expiresAt: typeof credential.expiresAt === "string" ? credential.expiresAt : null,
  };
}

export function methodRequiresWrite(method: string): boolean {
  const upper = method.toUpperCase();
  return !(upper === "GET" || upper === "HEAD" || upper === "OPTIONS");
}

export function tokenAllowsMethod(info: CredentialInfo, method: string): boolean {
  const required = methodRequiresWrite(method) ? "write" : "read";
  if (info.permissions.includes(required)) return true;
  if (required === "read" && info.permissions.includes("write")) return true;
  return false;
}

export function tokenAllowsResource(info: CredentialInfo, resourceId: string): boolean {
  if (!info.scopes || info.scopes.length === 0) return true;
  return info.scopes.includes(resourceId);
}

export function visibleOperationsForResource(
  info: CredentialInfo,
  resource: CatalogResource
): CatalogOperation[] {
  if (!tokenAllowsResource(info, resource.id)) return [];
  return resource.operations.filter((operation) => tokenAllowsMethod(info, operation.method));
}

export function visibleResources(
  catalog: ScopeCatalog,
  info: CredentialInfo
): Array<{ resource: CatalogResource; operations: CatalogOperation[] }> {
  return catalog.resources
    .map((resource) => ({
      resource,
      operations: visibleOperationsForResource(info, resource),
    }))
    .filter((entry) => entry.operations.length > 0);
}
