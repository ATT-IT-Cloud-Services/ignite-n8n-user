declare module "n8n-workflow" {
  export type IDataObject = { [key: string]: unknown };

  export interface INode {
    name: string;
    type: string;
    parameters: Record<string, unknown>;
    [key: string]: unknown;
  }

  export interface INodeExecutionData {
    json: IDataObject;
    binary?: Record<string, unknown>;
    pairedItem?: unknown;
  }

  export type ICredentialDataDecryptedObject = Record<string, unknown>;

  export interface IHttpRequestOptions {
    method?: string;
    url: string;
    headers?: Record<string, string>;
    qs?: Record<string, unknown>;
    body?: unknown;
    json?: boolean;
    timeout?: number;
  }

  export interface INodeHelpers {
    httpRequest(options: IHttpRequestOptions): Promise<unknown>;
    httpRequestWithAuthentication?(
      this: unknown,
      credentialType: string,
      options: IHttpRequestOptions
    ): Promise<unknown>;
  }

  export interface IExecuteFunctions {
    getInputData(): INodeExecutionData[];
    getNodeParameter(name: string, itemIndex: number, fallbackValue?: unknown): unknown;
    getCredentials(type: string): Promise<ICredentialDataDecryptedObject>;
    getNode(): INode;
    helpers: INodeHelpers;
    continueOnFail(): boolean;
  }

  export interface ILoadOptionsFunctions {
    getNodeParameter(name: string, itemIndex: number, fallbackValue?: unknown): unknown;
    getCurrentNodeParameter(name: string): unknown;
    getCredentials(type: string): Promise<ICredentialDataDecryptedObject>;
    getNode(): INode;
    helpers: INodeHelpers;
  }

  export interface INodePropertyOptions {
    name: string;
    value: string | number | boolean;
    description?: string;
    action?: string;
  }

  export interface INodeProperties {
    displayName: string;
    name: string;
    type: string;
    default: unknown;
    required?: boolean;
    displayOptions?: Record<string, unknown>;
    options?: INodePropertyOptions[];
    typeOptions?: Record<string, unknown>;
    description?: string;
    placeholder?: string;
    noDataExpression?: boolean;
    hint?: string;
  }

  export interface INodeTypeDescription {
    displayName: string;
    name: string;
    icon?: string;
    group: string[];
    version: number | number[];
    subtitle?: string;
    description?: string;
    defaults: { name: string };
    inputs: string[];
    outputs: string[];
    credentials?: Array<{ name: string; required?: boolean }>;
    properties: INodeProperties[];
    usableAsTool?: boolean;
  }

  export interface INodeType {
    description: INodeTypeDescription;
    methods?: Record<string, unknown>;
    execute?(this: IExecuteFunctions): Promise<INodeExecutionData[][]>;
  }

  export interface ICredentialTestRequest {
    request: {
      baseURL?: string;
      url?: string;
      method?: string;
      headers?: Record<string, string>;
      qs?: Record<string, unknown>;
      body?: unknown;
    };
  }

  export interface ICredentialType {
    name: string;
    displayName: string;
    documentationUrl?: string;
    properties: INodeProperties[];
    authenticate?: unknown;
    test?: ICredentialTestRequest;
    icon?: string;
  }

  export class NodeOperationError extends Error {
    constructor(node: INode, error: Error | string, options?: Record<string, unknown>);
  }

  export class NodeApiError extends Error {
    constructor(node: INode, error: unknown, options?: Record<string, unknown>);
  }
}
