import { NodeOperationError } from "n8n-workflow";
import type {
  IDataObject,
  IExecuteFunctions,
  ILoadOptionsFunctions,
  INode,
} from "n8n-workflow";
import {
  normalizeCredentialInfo,
  type CredentialInfo,
  type NodeCredentialConfig,
} from "./catalog";

type CredentialContext = IExecuteFunctions | ILoadOptionsFunctions;

export function trimBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

export async function readBaseUrlAndSecret(
  context: CredentialContext,
  config: NodeCredentialConfig
): Promise<{ baseUrl: string; secret: string }> {
  const credentials = (await context.getCredentials(config.credentialType)) as Record<string, unknown>;
  const baseUrl = trimBaseUrl(String(credentials.baseUrl ?? ""));
  const secret = String(credentials[config.secretField] ?? "").trim();
  if (!baseUrl) {
    throw new NodeOperationError(context.getNode(), "Base URL is required in the credential.");
  }
  if (!/^https?:\/\//i.test(baseUrl)) {
    throw new NodeOperationError(context.getNode(), "Base URL must start with http:// or https://.");
  }
  if (!secret) {
    throw new NodeOperationError(context.getNode(), "API token is required in the credential.");
  }
  return { baseUrl, secret };
}

export async function fetchCredentialInfo(
  context: CredentialContext,
  config: NodeCredentialConfig
): Promise<{ info: CredentialInfo; baseUrl: string; secret: string }> {
  const { baseUrl, secret } = await readBaseUrlAndSecret(context, config);
  let response: unknown;
  try {
    response = await context.helpers.httpRequest({
      method: "GET",
      url: `${baseUrl}${config.infoPath}`,
      headers: {
        [config.headerName]: secret,
        Accept: "application/json",
      },
      json: true,
      timeout: 30000,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new NodeOperationError(
      context.getNode(),
      `Could not verify the Ignite credential at ${config.infoPath}: ${message}`
    );
  }
  const info = normalizeCredentialInfo(response);
  return { info, baseUrl, secret };
}

export function parseJsonObject(
  node: INode,
  raw: unknown,
  fieldLabel: string
): Record<string, unknown> {
  if (raw === undefined || raw === null) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // fall through to the clear error below
    }
  }
  throw new NodeOperationError(node, `${fieldLabel} must be a JSON object.`);
}

export function fillPathParams(path: string, params: Record<string, unknown>): string {
  const missing: string[] = [];
  const filled = path.replace(/\[([^\]]+)\]/g, (_match, key: string) => {
    const value = params[key];
    if (value === undefined || value === null || value === "") {
      missing.push(key);
      return `[${key}]`;
    }
    return encodeURIComponent(String(value));
  });
  if (missing.length > 0) {
    throw new Error(`Missing path parameter(s): ${missing.join(", ")}`);
  }
  return filled;
}

export function buildQueryString(query: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry === undefined || entry === null) continue;
        parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(
          typeof entry === "object" ? JSON.stringify(entry) : String(entry)
        )}`);
      }
    } else if (typeof value === "object") {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(JSON.stringify(value))}`);
    } else {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.join("&");
}

export function extractProperty(value: unknown, propertyPath: string): unknown {
  if (!propertyPath.trim()) return value;
  let current: unknown = value;
  for (const segment of propertyPath.split(".").map((part) => part.trim()).filter(Boolean)) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current) && /^\d+$/.test(segment)) {
      current = current[Number(segment)];
      continue;
    }
    if (typeof current === "object" && segment in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[segment];
      continue;
    }
    return undefined;
  }
  return current;
}

export function assertApiSuccess(node: INode, response: unknown): void {
  if (!response || typeof response !== "object" || Array.isArray(response)) return;
  const record = response as Record<string, unknown>;
  if (record.success !== false) return;
  const code = typeof record.errorCode === "string" ? record.errorCode : "unknownError";
  const params =
    record.errorParams && typeof record.errorParams === "object"
      ? Object.entries(record.errorParams as Record<string, unknown>)
          .map(([key, value]) => `${key}=${String(value)}`)
          .join(", ")
      : "";
  throw new NodeOperationError(
    node,
    `Ignite API error: ${code}${params ? ` (${params})` : ""}`
  );
}

export function toJsonPayload(value: unknown): IDataObject {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as IDataObject;
  }
  return { data: value as IDataObject[keyof IDataObject] };
}

export type CatalogNodeConfig = NodeCredentialConfig & {
  nodeName: string;
  nodeType: string;
  displayName: string;
};
