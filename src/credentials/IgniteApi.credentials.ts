import type { ICredentialType, INodeProperties } from "n8n-workflow";

export class IgniteApi implements ICredentialType {
  name = "igniteApi";
  displayName = "Ignite API";
  documentationUrl = "https://github.com/ATT-IT-Cloud-Services/ignite/tree/main/n8n-nodes-ignite";
  icon = "file:ignite.svg" as const;

  properties: INodeProperties[] = [
    {
      displayName: "Base URL",
      name: "baseUrl",
      type: "string",
      default: "",
      placeholder: "https://api.example.com",
      description: "Base URL of the Ignite customer API daemon (no trailing slash required).",
      required: true,
    },
    {
      displayName: "API Key",
      name: "apiKey",
      type: "string",
      typeOptions: { password: true },
      default: "",
      description:
        "Scoped API key from Dashboard → Settings → API keys. Sent as X-Api-Key.",
      required: true,
    },
  ];

  authenticate = {
    type: "generic",
    properties: {
      headers: {
        "X-Api-Key": "={{ $credentials.apiKey }}",
      },
    },
  };

  test = {
    request: {
      method: "GET",
      url: "={{ $credentials.baseUrl.replace(/\\/+$/, '') }}/api-key-info",
      headers: {
        "X-Api-Key": "={{ $credentials.apiKey }}",
      },
    },
  };
}
