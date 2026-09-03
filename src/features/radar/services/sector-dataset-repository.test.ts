import { describe, expect, it, vi } from "vitest";

import {
  buildSectorAttributionHtml,
  SectorDatasetRepository,
  validateNavigationData,
  validateSectorIndex,
  validateSectorManifest,
} from "./sector-dataset-repository";

const manifest = {
  schemaVersion: 2 as const,
  datasetVersion: "avl-nav-test",
  generatedAt: "2026-07-18T00:00:00Z",
  sourceRevisions: { vatspy: "abc", simaware: "def", vatglasses: "ghi" },
  indexUrl: "index.test.json",
  navigationUrl: "navigation.test.json",
  chunks: [],
  attributions: [
    {
      sourceId: "vatglasses",
      label: "VATGlasses Data - modified for AVL Network",
      url: "https://github.com/lennycolton/vatglasses-data",
      license: "COMMERCIAL-PERMISSION",
      licenseUrl:
        "https://github.com/lennycolton/vatglasses-data/blob/main/LICENSE",
      permission: "commercial-permission" as const,
    },
  ],
  sources: [
    {
      id: "vatglasses",
      name: "VATGlasses Data",
      repository: "https://github.com/lennycolton/vatglasses-data",
      revision: "ghi",
      priority: 300,
      license: "COMMERCIAL-PERMISSION",
      licenseUrl:
        "https://github.com/lennycolton/vatglasses-data/blob/main/LICENSE",
      commercialRedistribution: true as const,
      permission: "commercial-permission" as const,
      modified: true as const,
    },
  ],
};

const index = {
  schemaVersion: 2 as const,
  datasetVersion: manifest.datasetVersion,
  entries: [],
  airportParents: {},
};

const navigation = {
  schemaVersion: 2 as const,
  datasetVersion: manifest.datasetVersion,
  firBoundaries: { type: "FeatureCollection" as const, features: [] },
  airports: { type: "FeatureCollection" as const, features: [] },
};

describe("v2 sector dataset repository", () => {
  it("validates v2 contracts and rejects v1 manifests", () => {
    expect(validateSectorManifest(manifest)).toEqual(manifest);
    expect(validateSectorIndex(index)).toEqual(index);
    expect(validateNavigationData(navigation)).toEqual(navigation);
    expect(() =>
      validateSectorManifest({ ...manifest, schemaVersion: 1 }),
    ).toThrow(/unsupported/);
  });

  it("loads the manifest, index and navigation without exposing the permission reference", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("manifest.json")) return Response.json(manifest);
      if (url.endsWith(manifest.indexUrl)) return Response.json(index);
      if (url.endsWith(manifest.navigationUrl))
        return Response.json(navigation);
      return new Response(null, { status: 404 });
    });
    const repository = new SectorDatasetRepository("/radar/sectors", fetcher);
    await repository.load();
    await expect(repository.loadNavigation()).resolves.toEqual(navigation);
    const attribution = buildSectorAttributionHtml(manifest);
    expect(attribution).toContain("commercial permission");
    expect(attribution).not.toContain("ci-secret-reference");
  });
});
