import assert from "node:assert/strict";
import test from "node:test";
import { config } from "../src/config.js";
import {
  formatMMDDYYYY,
  getHealth,
  inAlaska,
  isStaleDate,
  lookup,
  runWeeklyCheck,
  suggest,
  validateProviderCatalog,
} from "../src/lookup.js";
import { renderPage } from "../src/page.js";
import { INTERNET_PROVIDERS, PROVIDERS, TRASH_PROVIDERS } from "../src/providers.js";
import { createFetchHandler, normalizeBasePath } from "../src/router.js";
import { barHiddenOnHost, normalizePath, renderBarHTML } from "../src/shared/bar.js";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("provider catalog passes sanity validation", () => {
  const res = validateProviderCatalog(PROVIDERS, INTERNET_PROVIDERS, TRASH_PROVIDERS);
  assert.equal(res.ok, true, `Catalog errors: ${res.errors.join("; ")}`);
});

test("inAlaska bounds and date helpers work", () => {
  assert.equal(inAlaska(61.2165, -149.8952), true);
  assert.equal(inAlaska(47.6062, -122.3321), false);
  assert.equal(inAlaska(Number.NaN, -149.8), false);
  assert.equal(formatMMDDYYYY("2026-12-13"), "12/13/2026");
  assert.equal(isStaleDate("2026-12-13", Date.parse("2026-12-20T00:00:00Z")), false);
  assert.equal(isStaleDate("2026-11-01", Date.parse("2026-12-13T00:00:00Z")), true);
});

test("shared <wot-bar> renders brand, current-page mark, and hideOnHosts", () => {
  const html = renderBarHTML(config, "/utilities/");
  assert.match(html, /Wheels of Tim/);
  assert.match(html, /href="\/utilities" aria-current="page"/);
  assert.equal(normalizePath("/apps/"), "/apps");
  assert.equal(barHiddenOnHost({ brand: { show: false } }, "wheelsoftim.com"), true);
  assert.equal(
    barHiddenOnHost({ brand: { show: true, hideOnHosts: ["49thstateproperties.com"] } }, "49THSTATEPROPERTIES.COM"),
    true
  );
  assert.equal(barHiddenOnHost(config, "wheelsoftim.com"), false);
});

test("page HTML meets mobile-first standard and has valid inline script syntax", () => {
  const html = renderPage(config);
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /env\(safe-area-inset-top\)|env\(safe-area-inset-right\)/);
  assert.match(html, /prefers-color-scheme:dark/);
  assert.match(html, /prefers-reduced-motion:reduce/);
  assert.match(html, /<wot-bar><\/wot-bar>/);
  assert.match(html, /src="\/utilities\/shared\/bar\.js"/);
  assert.match(html, /17px/);
  assert.doesNotMatch(html, /<iframe/i);
  assert.doesNotMatch(html, /\sonclick=/i);

  // Changing config changes the rendered page and API base path.
  const customHtml = renderPage({ ...config, appName: "Custom Rental Utilities", basePath: "/custom" });
  assert.match(customHtml, /<title>Custom Rental Utilities<\/title>/);
  assert.match(customHtml, /src="\/custom\/shared\/bar\.js"/);

  // Extract the inline <script> block and verify JS syntax parses cleanly.
  const match = html.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(match, "Inline script block missing");
  assert.doesNotThrow(() => new Function(match[1]));
});

test("suggest combines MOA, Mat-Su, and Census results without duplicates", async () => {
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes("Addresses_Hosted")) {
      return jsonResponse({
        features: [
          { attributes: { FULL_ADDRESS: "632 W 6TH AVE, ANCHORAGE, AK", STREET_ADDRESS: "632 W 6TH AVE" }, geometry: { x: -149.895, y: 61.216 } },
        ],
      });
    }
    if (u.includes("PublicSafety_Addresses")) {
      return jsonResponse({
        features: [
          { attributes: { ADDRESS: "290 E HERNING AVE", COMMUNITY: "WASILLA", LAT: 61.5819, LONG: -149.4442 } },
        ],
      });
    }
    if (u.includes("geocoding.geo.census.gov")) {
      return jsonResponse({
        result: {
          addressMatches: [
            { matchedAddress: "800 CUSHMAN ST, FAIRBANKS, AK, 99701", addressComponents: { state: "AK", city: "FAIRBANKS" }, coordinates: { x: -147.719, y: 64.841 } },
          ],
        },
      });
    }
    return jsonResponse({});
  };

  const results = await suggest("632 W 6th Ave", config, mockFetch);
  assert.equal(results.length, 3);
  assert.equal(results[0].region, "moa");
  assert.equal(results[1].region, "msb");
  assert.equal(results[2].region, "ak");
});

test("lookup resolves Anchorage, Eagle River, Wasilla, Palmer, and rural Mat-Su cleanly", async () => {
  const scenarios = {
    anchorage: {
      90: [{ UtilityName: "Chugach Electric Association, Inc.", CertificateNumber: 8 }],
      91: [{ UtilityName: "AWWU", CertificateNumber: 122 }],
      92: [{ UtilityName: "AWWU", CertificateNumber: 126 }],
      93: [{ UtilityName: "ENSTAR", CertificateNumber: 4 }],
      awwu1: [{ NAME: "Anchorage Water Utility", CERTIFICATE: "122" }],
      awwu0: [{ NAME: "Anchorage Wastewater Utility", CERTIFICATE: "126" }],
      moa: [{ OBJECTID: 1 }],
      swsArea: [{ NAME: "Solid Waste Service Area" }],
      swsDays: [{ DAY: "MONDAY" }],
      city: [],
    },
    eagleRiver: {
      90: [{ UtilityName: "Matanuska Electric Association, Inc.", CertificateNumber: 18 }],
      91: [],
      92: [],
      93: [{ UtilityName: "ENSTAR", CertificateNumber: 4 }],
      awwu1: [],
      awwu0: [],
      moa: [{ OBJECTID: 1 }],
      swsArea: [],
      swsDays: [],
      city: [],
    },
    palmer: {
      90: [{ UtilityName: "Matanuska Electric Association, Inc.", CertificateNumber: 18 }],
      91: [{ UtilityName: "City of Palmer", CertificateNumber: 139 }],
      92: [{ UtilityName: "City of Palmer", CertificateNumber: 138 }],
      93: [{ UtilityName: "ENSTAR", CertificateNumber: 4 }],
      awwu1: [],
      awwu0: [],
      moa: [],
      swsArea: [],
      swsDays: [],
      city: [{ CITYNAME: "PALMER" }],
    },
    ruralMsb: {
      90: [{ UtilityName: "Matanuska Electric Association, Inc.", CertificateNumber: 18 }],
      91: [],
      92: [],
      93: [],
      awwu1: [],
      awwu0: [],
      moa: [],
      swsArea: [],
      swsDays: [],
      city: [],
    },
  };

  function makeFetch(sc) {
    return async (url) => {
      const u = String(url);
      const wrap = (arr) => jsonResponse({ features: arr.map((attributes) => ({ attributes })) });
      if (u.includes("MapServer/90")) return wrap(sc[90]);
      if (u.includes("MapServer/91")) return wrap(sc[91]);
      if (u.includes("MapServer/92")) return wrap(sc[92]);
      if (u.includes("MapServer/93")) return wrap(sc[93]);
      if (u.includes("AWWU_Certified_Boundaries/FeatureServer/1")) return wrap(sc.awwu1);
      if (u.includes("AWWU_Certified_Boundaries/FeatureServer/0")) return wrap(sc.awwu0);
      if (u.includes("MOA_Boundary")) return wrap(sc.moa);
      if (u.includes("SWS_Service_Areas_Hosted")) return wrap(sc.swsArea);
      if (u.includes("SWS_Residential_Curbside_Trash_Days_Hosted")) return wrap(sc.swsDays);
      if (u.includes("Administrative_CityBoundaries")) return wrap(sc.city);
      if (u.includes("recollect.net")) return jsonResponse([]);
      return jsonResponse({});
    };
  }

  const anc = await lookup({ lat: 61.2165, lng: -149.8952, street: "632 W 6TH AVE", region: "moa" }, config, {}, makeFetch(scenarios.anchorage));
  assert.equal(anc.services.find((s) => s.key === "electric").providers[0].id, "chugach");
  assert.equal(anc.services.find((s) => s.key === "water").providers[0].id, "awwu_water");
  assert.equal(anc.services.find((s) => s.key === "trash").providers[0].id, "sws");

  const er = await lookup({ lat: 61.36, lng: -149.38, street: "19100 EAGLE RIVER RD", region: "moa" }, config, {}, makeFetch(scenarios.eagleRiver));
  assert.equal(er.services.find((s) => s.key === "electric").providers[0].id, "mea");
  assert.match(er.services.find((s) => s.key === "water").summary, /Private well likely/i);
  assert.match(er.services.find((s) => s.key === "sewer").summary, /Private septic/i);
  assert.equal(er.services.find((s) => s.key === "trash").providers[0].id, "akw");

  const palmer = await lookup({ lat: 61.5997, lng: -149.1084, street: "350 E DAHLIA AVE", region: "msb" }, config, {}, makeFetch(scenarios.palmer));
  assert.equal(palmer.services.find((s) => s.key === "water").providers[0].id, "palmer_water");
  assert.equal(palmer.services.find((s) => s.key === "trash").providers[0].id, "palmer_trash");

  const rural = await lookup({ lat: 62.32, lng: -150.1, street: "100 MILE 1", region: "msb" }, config, {}, makeFetch(scenarios.ruralMsb));
  assert.equal(rural.services.find((s) => s.key === "gas").status, "unavailable");
  assert.equal(rural.services.find((s) => s.key === "internet").status, "check");
  assert.equal(rural.services.find((s) => s.key === "internet").providers.length, 5);
});

test("router handles basePath, shared bar/config, health, and 404s", async () => {
  assert.equal(normalizeBasePath("/utilities/"), "/utilities");
  assert.equal(normalizeBasePath("/"), "");

  const handler = createFetchHandler({
    config,
    renderPage,
    barJS: "export class WotBar {}",
    configJS: "export const config = {};",
    fetchFn: async () => jsonResponse({ features: [] }),
  });

  const rootRes = await handler(new Request("https://example.com/"));
  assert.equal(rootRes.status, 302);
  assert.equal(rootRes.headers.get("location"), "https://example.com/utilities");

  const pageRes = await handler(new Request("https://example.com/utilities"));
  assert.equal(pageRes.status, 200);
  assert.match(pageRes.headers.get("content-type"), /text\/html/);

  const barRes = await handler(new Request("https://example.com/utilities/shared/bar.js"));
  assert.equal(barRes.status, 200);
  assert.match(barRes.headers.get("content-type"), /text\/javascript/);

  const cfgRes = await handler(new Request("https://example.com/utilities/config.js"));
  assert.equal(cfgRes.status, 200);
  assert.match(cfgRes.headers.get("content-type"), /text\/javascript/);

  const healthRes = await handler(new Request("https://example.com/utilities/api/health"));
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.basePath, "/utilities");

  const badLookup = await handler(new Request("https://example.com/utilities/api/lookup?lat=40&lng=-100"));
  assert.equal(badLookup.status, 400);

  const notFound = await handler(new Request("https://example.com/utilities/nope"));
  assert.equal(notFound.status, 404);
});

test("weekly cron stores validated state in KV and preserves prior good state on failure", async () => {
  const kvStore = new Map();
  const mockKv = {
    async get(k, type) {
      const v = kvStore.get(k);
      if (!v) return null;
      return type === "json" ? JSON.parse(v) : v;
    },
    async put(k, v) {
      kvStore.set(k, v);
    },
  };

  const okRes = await runWeeklyCheck(
    config,
    { UTILITIES_KV: mockKv },
    async () => new Response("{}", { status: 200 }),
    new Date("2026-12-13T12:00:00Z")
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.lastValidated, "2026-12-13");

  const failRes = await runWeeklyCheck(
    config,
    { UTILITIES_KV: mockKv },
    async () => new Response("down", { status: 503 }),
    new Date("2026-12-20T12:00:00Z")
  );
  assert.equal(failRes.ok, false);
  // Prior good validation date in KV is preserved.
  const health = await getHealth(config, { UTILITIES_KV: mockKv });
  assert.equal(health.lastValidated, "2026-12-13");
});
