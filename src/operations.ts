import { NodeOperationError } from "n8n-workflow";
import type {
  IDataObject,
  IExecuteFunctions,
  ILoadOptionsFunctions,
  INodeProperties,
  INodeTypeDescription,
  INodePropertyOptions,
} from "n8n-workflow";
import {
  visibleOperationsForResource,
  visibleResources,
  tokenAllowsMethod,
  tokenAllowsResource,
  type ScopeCatalog,
} from "./catalog";
import {
  assertApiSuccess,
  buildQueryString,
  extractProperty,
  fetchCredentialInfo,
  fillPathParams,
  parseJsonObject,
  toJsonPayload,
  type CatalogNodeConfig,
} from "./api";

const METHOD_OPTIONS: INodePropertyOptions[] = [
  { name: "GET", value: "GET" },
  { name: "POST", value: "POST" },
  { name: "PUT", value: "PUT" },
  { name: "PATCH", value: "PATCH" },
  { name: "DELETE", value: "DELETE" },
];

export function buildNodeDescription(
  catalog: ScopeCatalog,
  config: CatalogNodeConfig
): INodeTypeDescription {
  const resourceIds = catalog.resources.map((resource) => resource.id);
  const properties: INodeProperties[] = [
    {
      displayName: "Resource",
      name: "resource",
      type: "options",
      noDataExpression: true,
      typeOptions: {
        loadOptionsMethod: "getResources",
      },
      default: "custom",
      required: true,
      description:
        "Only resources allowed by the token scopes and permissions are listed.",
    },
    {
      displayName: "Operation",
      name: "operation",
      type: "options",
      noDataExpression: true,
      typeOptions: {
        loadOptionsMethod: "getOperations",
        loadOptionsDependsOn: ["resource"],
      },
      displayOptions: {
        show: {
          resource: resourceIds,
        },
      },
      default: "",
      required: true,
      description:
        "Only operations allowed by the token scopes and read/write permissions are listed.",
    },
    {
      displayName: "HTTP Method",
      name: "method",
      type: "options",
      options: METHOD_OPTIONS,
      default: "GET",
      displayOptions: {
        show: {
          resource: ["custom"],
        },
      },
      description: "HTTP method for a custom API request.",
    },
    {
      displayName: "Path",
      name: "path",
      type: "string",
      default: "/",
      placeholder: "/services",
      required: true,
      displayOptions: {
        show: {
          resource: ["custom"],
        },
      },
      description:
        "Host-root API path, e.g. /services or /admin/users. The token scopes are still enforced by the API.",
    },
    {
      displayName: "Path Parameters",
      name: "pathParameters",
      type: "json",
      default: "{}",
      description:
        'Path parameters as JSON object, e.g. {"id": "abc"}. Replaces [id] segments in the route.',
    },
    {
      displayName: "Query Parameters",
      name: "queryParameters",
      type: "json",
      default: "{}",
      description: 'Query parameters as JSON object, e.g. {"page": 1, "pageSize": 50}.',
    },
    {
      displayName: "Request Body",
      name: "requestBody",
      type: "json",
      default: "{}",
      description: "JSON request body for POST, PUT, PATCH and DELETE operations.",
    },
    {
      displayName: "Response Property",
      name: "responseProperty",
      type: "string",
      default: "",
      placeholder: "services",
      description:
        "Optional dot path to return only a nested property of the response (e.g. data.items).",
    },
    {
      displayName: "Timeout (ms)",
      name: "timeout",
      type: "number",
      default: 30000,
      description: "Request timeout in milliseconds.",
    },
  ];

  return {
    displayName: config.displayName,
    name: config.nodeType,
    icon: "file:ignite.svg",
    group: ["transform"],
    version: [1],
    subtitle: '={{$parameter["operation"] || $parameter["method"]}}',
    description:
      catalog.scope === "admin"
        ? "Call the full Ignite admin API with a scoped admin token"
        : "Call the full Ignite customer API with a scoped API key",
    defaults: {
      name: config.displayName,
    },
    inputs: ["main"],
    outputs: ["main"],
    credentials: [{ name: config.credentialType, required: true }],
    usableAsTool: true,
    properties,
  };
}

export async function loadResources(
  context: ILoadOptionsFunctions,
  catalog: ScopeCatalog,
  config: CatalogNodeConfig
): Promise<INodePropertyOptions[]> {
  const { info } = await fetchCredentialInfo(context, config);
  const resources = visibleResources(catalog, info);
  const options: INodePropertyOptions[] = resources.map(({ resource, operations }) => ({
    name: resource.name,
    value: resource.id,
    description: `${operations.length} operations`,
  }));
  options.push({
    name: "Custom API Request",
    value: "custom",
    description: "Call any endpoint manually (token scopes still apply)",
  });
  return options;
}

export async function loadOperations(
  context: ILoadOptionsFunctions,
  catalog: ScopeCatalog,
  config: CatalogNodeConfig
): Promise<INodePropertyOptions[]> {
  const resourceId = String(context.getCurrentNodeParameter("resource") ?? "");
  if (!resourceId || resourceId === "custom") {
    return [{ name: "Custom API Request", value: "custom" }];
  }
  const resource = catalog.resources.find((entry) => entry.id === resourceId);
  if (!resource) {
    return [];
  }
  const { info } = await fetchCredentialInfo(context, config);
  const operations = visibleOperationsForResource(info, resource);
  return operations.map((operation) => ({
    name: operation.name,
    value: operation.id,
    description:
      operation.description.length > 240
        ? `${operation.description.slice(0, 237)}...`
        : operation.description,
  }));
}

export async function executeCatalogOperation(
  this: IExecuteFunctions,
  catalog: ScopeCatalog,
  config: CatalogNodeConfig
): Promise<IDataObject[][]> {
  const items = this.getInputData();
  const node = this.getNode();
  const { info, baseUrl, secret } = await fetchCredentialInfo(this, config);
  const output: IDataObject[] = [];

  for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
    try {
      const resourceId = String(this.getNodeParameter("resource", itemIndex, "custom"));
      const operationId = String(this.getNodeParameter("operation", itemIndex, ""));
      const pathParams = parseJsonObject(
        node,
        this.getNodeParameter("pathParameters", itemIndex, "{}"),
        "Path Parameters"
      );
      const queryParams = parseJsonObject(
        node,
        this.getNodeParameter("queryParameters", itemIndex, "{}"),
        "Query Parameters"
      );
      const rawBody = this.getNodeParameter("requestBody", itemIndex, "{}");
      const responseProperty = String(this.getNodeParameter("responseProperty", itemIndex, ""));
      const timeoutValue = Number(this.getNodeParameter("timeout", itemIndex, 30000));
      const timeout = Number.isFinite(timeoutValue) && timeoutValue > 0 ? timeoutValue : 30000;

      let method: string;
      let path: string;
      let hasBody: boolean;

      if (resourceId === "custom") {
        method = String(this.getNodeParameter("method", itemIndex, "GET")).toUpperCase();
        const rawPath = String(this.getNodeParameter("path", itemIndex, "/")).trim() || "/";
        try {
          path = fillPathParams(rawPath.startsWith("/") ? rawPath : `/${rawPath}`, pathParams);
        } catch (error) {
          throw new NodeOperationError(node, error instanceof Error ? error.message : String(error));
        }
        hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
      } else {
        if (!operationId || operationId === "custom") {
          throw new NodeOperationError(node, "Select an operation for the chosen resource.");
        }
        const resource = catalog.resources.find((entry) => entry.id === resourceId);
        if (!resource) {
          throw new NodeOperationError(node, `Unknown API resource: ${resourceId}`);
        }
        if (!tokenAllowsResource(info, resource.id)) {
          throw new NodeOperationError(
            node,
            `The token is not allowed to access the API area "${resource.id}".`
          );
        }
        const operation = resource.operations.find((entry) => entry.id === operationId);
        if (!operation) {
          throw new NodeOperationError(
            node,
            `Unknown operation "${operationId}" for resource "${resource.id}".`
          );
        }
        if (!tokenAllowsMethod(info, operation.method)) {
          throw new NodeOperationError(
            node,
            `The token permissions do not allow ${operation.method} requests.`
          );
        }
        method = operation.method;
        try {
          path = fillPathParams(operation.path, pathParams);
        } catch (error) {
          throw new NodeOperationError(node, error instanceof Error ? error.message : String(error));
        }
        hasBody = operation.hasBody;
      }

      if (!tokenAllowsMethod(info, method)) {
        throw new NodeOperationError(
          node,
          `The token permissions do not allow ${method} requests.`
        );
      }

      let body: Record<string, unknown> | undefined;
      if (hasBody) {
        const parsedBody = parseJsonObject(node, rawBody, "Request Body");
        if (Object.keys(parsedBody).length > 0) body = parsedBody;
      }

      const queryString = buildQueryString(queryParams);
      const separator = path.includes("?") ? "&" : "?";
      const url = `${baseUrl}${path}${queryString ? `${separator}${queryString}` : ""}`;

      const headers: Record<string, string> = {
        [config.headerName]: secret,
        Accept: "application/json",
      };
      if (body !== undefined) headers["Content-Type"] = "application/json";

      let response: unknown;
      try {
        response = await this.helpers.httpRequest({
          method,
          url,
          headers,
          ...(body !== undefined ? { body } : {}),
          json: true,
          timeout,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new NodeOperationError(node, `Ignite API request failed (${method} ${path}): ${message}`);
      }

      assertApiSuccess(node, response);
      const extracted = responseProperty.trim()
        ? extractProperty(response, responseProperty)
        : response;
      output.push(toJsonPayload(extracted));
    } catch (error) {
      if (this.continueOnFail()) {
        output.push({
          error: error instanceof Error ? error.message : String(error),
        });
        continue;
      }
      throw error;
    }
  }

  return [output];
}

