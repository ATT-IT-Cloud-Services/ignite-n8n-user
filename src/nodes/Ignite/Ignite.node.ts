import type {
  IExecuteFunctions,
  ILoadOptionsFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from "n8n-workflow";
import userCatalogJson from "../../generated/user-catalog.json";
import type { ScopeCatalog } from "../../catalog";
import {
  buildNodeDescription,
  executeCatalogOperation,
  loadOperations,
  loadResources,
} from "../../operations";
import type { CatalogNodeConfig } from "../../api";

const userCatalog = userCatalogJson as unknown as ScopeCatalog;

const CONFIG: CatalogNodeConfig = {
  credentialType: "igniteApi",
  headerName: "X-Api-Key",
  secretField: "apiKey",
  infoPath: "/api-key-info",
  nodeName: "Ignite",
  nodeType: "ignite",
  displayName: "Ignite",
};

export class Ignite implements INodeType {
  description: INodeTypeDescription = buildNodeDescription(userCatalog, CONFIG);

  methods = {
    loadOptions: {
      getResources: async function (this: ILoadOptionsFunctions) {
        return loadResources(this, userCatalog, CONFIG);
      },
      getOperations: async function (this: ILoadOptionsFunctions) {
        return loadOperations(this, userCatalog, CONFIG);
      },
    },
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const rows = await executeCatalogOperation.call(this, userCatalog, CONFIG);
    return [rows[0].map((json) => ({ json }))];
  }
}
