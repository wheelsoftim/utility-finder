import {
  BUNDLED_AS_OF,
  BUNDLED_AS_OF_LABEL,
  DATA_SOURCES,
  INTERNET_PROVIDERS,
  PROVIDERS,
  TRASH_PROVIDERS,
} from "./providers.js";

const KV_KEY = "utility_finder_state_v1";
const STALE_DAYS = 21;
const REQUIRED_CERTS = ["8", "18", "4", "122", "126", "262", "318", "139", "138"];

export function inAlaska(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= 51 && lat <= 72 && ((lng >= -180 && lng <= -129) || (lng >= 172 && lng <= 180));
}

export function formatMMDDYYYY(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return BUNDLED_AS_OF_LABEL;
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${m}/${d}/${y}`;
}

export function isStaleDate(isoDate, nowMs = Date.now()) {
  const parsed = Date.parse(`${String(isoDate || "").slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return false;
  return (nowMs - parsed) / 86400000 > STALE_DAYS;
}

async function getJSON(url, fetchFn = fetch) {
  const res = await fetchFn(url, {
    headers: { "user-agent": "AlaskaUtilityFinder/1 (wheelsoftim.com)" },
    cf: { cacheTtl: 3600 },
  });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res.json();
}

function pointQueryUrl(layerUrl, lng, lat, outFields = "*") {
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields,
    returnGeometry: "false",
    f: "json",
  });
  return `${layerUrl}/query?${params}`;
}

async function queryPoint(layerUrl, lng, lat, outFields = "*", fetchFn = fetch) {
  const data = await getJSON(pointQueryUrl(layerUrl, lng, lat, outFields), fetchFn);
  return data.features || [];
}

// ---------- Address suggest (MOA + Mat-Su parcel points, Census fallback for rest of AK) ----------
export async function suggest(rawQuery, config, fetchFn = fetch) {
  const q = String(rawQuery || "").replace(/[^0-9A-Za-z #.,\-]/g, "").trim().toUpperCase();
  if (q.length < 3) return [];
  const like = q.replace(/,/g, " ").replace(/\s+/g, " ").replace(/'/g, "''");
  const { moaArcgis, msbArcgis, censusGeocoder } = config.sources;

  const moa = getJSON(
    `${moaArcgis}/Addresses_Hosted/FeatureServer/0/query?${new URLSearchParams({
      where: `UPPER(FULL_ADDRESS) LIKE '${like}%'`,
      outFields: "FULL_ADDRESS,STREET_ADDRESS",
      outSR: "4326",
      resultRecordCount: "8",
      orderByFields: "FULL_ADDRESS",
      f: "json",
    })}`,
    fetchFn
  ).catch(() => ({}));

  const msb = getJSON(
    `${msbArcgis}/PublicSafety_Addresses/MapServer/0/query?${new URLSearchParams({
      where: `UPPER(ADDRESS) LIKE '${like}%'`,
      outFields: "ADDRESS,COMMUNITY,LAT,LONG",
      returnGeometry: "false",
      resultRecordCount: "8",
      orderByFields: "ADDRESS",
      f: "json",
    })}`,
    fetchFn
  ).catch(() => ({}));

  const [a, b] = await Promise.all([moa, msb]);
  const seen = new Set();
  const out = [];

  for (const f of a.features || []) {
    const label = f.attributes?.FULL_ADDRESS;
    if (!label || seen.has(label) || !f.geometry) continue;
    seen.add(label);
    out.push({
      label,
      street: f.attributes.STREET_ADDRESS || label.split(",")[0],
      region: "moa",
      lat: +f.geometry.y.toFixed(6),
      lng: +f.geometry.x.toFixed(6),
    });
  }

  for (const f of b.features || []) {
    const t = f.attributes || {};
    const community = (t.COMMUNITY || "").toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
    const label = community ? `${t.ADDRESS}, ${community}, AK` : `${t.ADDRESS}, AK`;
    if (!t.ADDRESS || seen.has(label) || !t.LAT) continue;
    seen.add(label);
    out.push({
      label,
      street: t.ADDRESS,
      community,
      region: "msb",
      lat: +(+t.LAT).toFixed(6),
      lng: +(+t.LONG).toFixed(6),
    });
  }

  // Statewide fallback via U.S. Census Geocoder for full street addresses outside Anchorage/Mat-Su.
  if (out.length < 3 && /^\d+\s+\S/.test(q) && q.length >= 8) {
    const addr = /\b(AK|ALASKA)\b|\b99[5-9]\d\d\b/.test(q) ? q : `${q}, AK`;
    const c = await getJSON(
      `${censusGeocoder}?${new URLSearchParams({
        address: addr,
        benchmark: "Public_AR_Current",
        format: "json",
      })}`,
      fetchFn
    ).catch(() => ({}));
    for (const m of c.result?.addressMatches || []) {
      if (m.addressComponents?.state !== "AK") continue;
      const label = m.matchedAddress;
      if (!label || seen.has(label)) continue;
      seen.add(label);
      out.push({
        label,
        street: label.split(",")[0],
        community: m.addressComponents?.city || "",
        region: "ak",
        lat: +m.coordinates.y.toFixed(6),
        lng: +m.coordinates.x.toFixed(6),
      });
    }
  }

  return out.slice(0, 8);
}

// ---------- Provider resolution helpers ----------
function resolveRcaFeature(feature, service, providersMap) {
  const attrs = feature?.attributes;
  if (!attrs) return null;
  const certKey = attrs.CertificateNumber != null ? String(attrs.CertificateNumber) : "";
  const known = certKey ? providersMap[certKey] : null;
  if (known) {
    return {
      ...known,
      certificate: attrs.CertificateNumber,
      rcaUrl: attrs.CertificateURL || known.sourceUrl,
    };
  }
  const certUrl = attrs.CertificateURL || "https://rca.alaska.gov/RCAWeb/RCALibrary/RCALibrary.aspx";
  return {
    id: `rca_${certKey || service}`,
    name: attrs.UtilityName || "Regulated Alaska Utility",
    service,
    certificate: attrs.CertificateNumber || null,
    website: certUrl,
    startServiceUrl: certUrl,
    sourceUrl: certUrl,
    rcaUrl: certUrl,
    note: "Confirm phone number and move-in steps with your landlord or the RCA certificate.",
  };
}

async function checkRecollect(recollectApi, area, svcId, street, fetchFn) {
  if (!street) return null;
  const query = (s) =>
    getJSON(`${recollectApi}/areas/${area}/services/${svcId}/address-suggest?q=${encodeURIComponent(s)}&locale=en-US`, fetchFn)
      .catch(() => []);
  let hits = await query(street);
  if (!hits.length) {
    const base = street.replace(/\s+(APT|UNIT|STE|SUITE|#|SPC|TRLR|BLDG)\b.*$/i, "").trim();
    if (base && base !== street) hits = await query(base);
  }
  return (hits || []).find((x) => x.type === "parcel") || (hits || [])[0] || null;
}

function buildTrashService({ inMoa, swsArea, swsDays, akwHit, akwmHit, msbCity, trashAppUrl }) {
  if (swsArea.length || swsDays.length) {
    const day = swsDays[0]?.attributes?.DAY;
    return {
      key: "trash",
      label: "Trash & Recycling",
      status: "confirmed",
      summary: "Municipality of Anchorage Solid Waste Services (SWS)",
      note: day
        ? `Curbside residential pickup day on record: ${day}. Multifamily or commercial properties may use a private hauler — confirm with your landlord.`
        : "Inside the Anchorage SWS service area. Multifamily or commercial buildings may use a private hauler — confirm with your landlord.",
      providers: [TRASH_PROVIDERS.sws],
      actionLink: { label: "Check pickup days on Trash Tracker", url: trashAppUrl },
    };
  }

  if (akwHit) {
    return {
      key: "trash",
      label: "Trash & Recycling",
      status: "confirmed",
      summary: "Alaska Waste (Anchorage / Eagle River / Girdwood)",
      note: "Private hauler on record for this address. Confirm whether trash is included in rent or needs tenant setup.",
      providers: [TRASH_PROVIDERS.akw],
      actionLink: { label: "Check pickup days on Trash Tracker", url: trashAppUrl },
    };
  }

  if (akwmHit) {
    return {
      key: "trash",
      label: "Trash & Recycling",
      status: "confirmed",
      summary: "Alaska Waste (Mat-Su)",
      note: "Private hauler on record for this address. Confirm with your landlord whether pickup is included or tenant-paid.",
      providers: [TRASH_PROVIDERS.akwm],
      actionLink: { label: "Check pickup days on Trash Tracker", url: trashAppUrl },
    };
  }

  if (inMoa) {
    return {
      key: "trash",
      label: "Trash & Recycling",
      status: "likely",
      summary: "Outside Anchorage SWS area — private hauler or transfer station",
      note: "Areas outside the SWS boundary (such as Eagle River, Chugiak, Girdwood, and parts of South Anchorage) are typically served by Alaska Waste or another private hauler. Confirm with your landlord.",
      providers: [TRASH_PROVIDERS.akw, TRASH_PROVIDERS.sws],
      actionLink: { label: "Check pickup days on Trash Tracker", url: trashAppUrl },
    };
  }

  if (msbCity === "PALMER") {
    return {
      key: "trash",
      label: "Trash & Recycling",
      status: "likely",
      summary: "City of Palmer or private hauler (such as Alaska Waste)",
      note: "The City of Palmer provides residential garbage collection in select city areas, while other properties use Alaska Waste or haul to a transfer station. Confirm with your landlord.",
      providers: [TRASH_PROVIDERS.palmer_trash, TRASH_PROVIDERS.akwm, TRASH_PROVIDERS.msb_trash],
      actionLink: { label: "Check pickup days on Trash Tracker", url: trashAppUrl },
    };
  }

  return null;
}

// ---------- Main spatial lookup ----------
export async function lookup({ lat, lng, street = "", region = "", community = "" }, config, env = {}, fetchFn = fetch) {
  if (!inAlaska(lat, lng)) {
    return { error: "Coordinates are outside Alaska." };
  }

  const { moaArcgis, msbArcgis, dcraUtilities, awwuArcgis, recollectApi } = config.sources;
  const state = await loadState(env);
  const providersMap = state.providers || PROVIDERS;

  const [
    rcaElectric,
    rcaWater,
    rcaSewer,
    rcaGas,
    awwuWater,
    awwuSewer,
    moaBoundary,
    swsArea,
    swsDays,
    msbCities,
  ] = await Promise.all([
    queryPoint(`${dcraUtilities}/90`, lng, lat, "UtilityName,CertificateNumber,CertificateURL", fetchFn).catch(() => []),
    queryPoint(`${dcraUtilities}/91`, lng, lat, "UtilityName,CertificateNumber,CertificateURL", fetchFn).catch(() => []),
    queryPoint(`${dcraUtilities}/92`, lng, lat, "UtilityName,CertificateNumber,CertificateURL", fetchFn).catch(() => []),
    queryPoint(`${dcraUtilities}/93`, lng, lat, "UtilityName,CertificateNumber,CertificateURL", fetchFn).catch(() => []),
    queryPoint(`${awwuArcgis}/1`, lng, lat, "NAME,CERTIFICATE", fetchFn).catch(() => []),
    queryPoint(`${awwuArcgis}/0`, lng, lat, "NAME,CERTIFICATE", fetchFn).catch(() => []),
    queryPoint(`${moaArcgis}/MOA_Boundary/FeatureServer/0`, lng, lat, "OBJECTID", fetchFn).catch(() => []),
    queryPoint(`${moaArcgis}/SWS_Service_Areas_Hosted/FeatureServer/0`, lng, lat, "NAME", fetchFn).catch(() => []),
    queryPoint(`${moaArcgis}/SWS_Residential_Curbside_Trash_Days_Hosted/FeatureServer/0`, lng, lat, "DAY", fetchFn).catch(() => []),
    queryPoint(`${msbArcgis}/Administrative_CityBoundaries/FeatureServer/0`, lng, lat, "CITYNAME", fetchFn).catch(() => []),
  ]);

  const inMoa = region === "moa" || moaBoundary.length > 0 || awwuWater.length > 0 || awwuSewer.length > 0 || swsArea.length > 0;
  const msbCity = (msbCities[0]?.attributes?.CITYNAME || "").toUpperCase();
  const isMsb = region === "msb" || Boolean(msbCity) || String(rcaElectric[0]?.attributes?.CertificateNumber) === "18";

  // Check ReCollect only when needed (MOA outside SWS, or Mat-Su)
  let akwHit = null;
  let akwmHit = null;
  if (inMoa && !swsArea.length && !swsDays.length && street) {
    akwHit = await checkRecollect(recollectApi, "WC-2411", 772, street, fetchFn);
  } else if (isMsb && !inMoa && street) {
    akwmHit = await checkRecollect(recollectApi, "WC-2420", 1158, street, fetchFn);
  }

  // 1. Electric
  const electricList = rcaElectric.map((f) => resolveRcaFeature(f, "electric", providersMap)).filter(Boolean);
  const electricCard = electricList.length
    ? {
        key: "electric",
        label: "Electric",
        status: "confirmed",
        summary: electricList.map((p) => p.name).join(" / "),
        note: "Confirm meter number and move-in date with your landlord and the utility.",
        providers: electricList,
      }
    : {
        key: "electric",
        label: "Electric",
        status: "unknown",
        summary: "Not found in public RCA electric service-area GIS",
        note: "Not sure — check with your landlord or local municipal utility.",
        providers: [],
      };

  // 2. Natural Gas
  const gasList = rcaGas.map((f) => resolveRcaFeature(f, "gas", providersMap)).filter(Boolean);
  const gasCard = gasList.length
    ? {
        key: "gas",
        label: "Natural Gas",
        status: "confirmed",
        summary: gasList.map((p) => p.name).join(" / "),
        note: "Some rentals use electric heat or have landlord-paid heat — confirm with your landlord.",
        providers: gasList,
      }
    : {
        key: "gas",
        label: "Natural Gas",
        status: "unavailable",
        summary: "No piped natural gas service area found",
        note: "Properties outside natural gas lines typically use heating oil, propane, wood, or electric heat — confirm with your landlord.",
        providers: [],
      };

  // 3. Water (AWWU certified GIS takes priority inside MOA, then statewide RCA Water)
  let waterList = [];
  if (awwuWater.length) {
    waterList = [providersMap["122"]];
  } else if (rcaWater.length) {
    waterList = rcaWater.map((f) => resolveRcaFeature(f, "water", providersMap)).filter(Boolean);
  }
  const waterCityHint = msbCity === "PALMER" ? providersMap["139"] : msbCity === "WASILLA" ? providersMap["262"] : null;
  const waterCard = waterList.length
    ? {
        key: "water",
        label: "Water",
        status: "confirmed",
        summary: waterList.map((p) => p.name).join(" / "),
        note: "Water is often paid by the landlord in multi-unit rentals — confirm with your landlord before opening an account.",
        providers: waterList,
      }
    : {
        key: "water",
        label: "Water",
        status: "unknown",
        summary: "Private well likely (no public water service area mapped here)",
        note: waterCityHint
          ? `Outside mapped municipal water lines, though this address is inside ${msbCity.charAt(0) + msbCity.slice(1).toLowerCase()} city limits. Private well or city hookup possible — confirm with your landlord.`
          : "Private well likely (or a small community water system) — confirm with your landlord.",
        providers: waterCityHint ? [waterCityHint] : [],
      };

  // 4. Sewer (AWWU certified GIS takes priority inside MOA, then statewide RCA Sewer)
  let sewerList = [];
  if (awwuSewer.length) {
    sewerList = [providersMap["126"]];
  } else if (rcaSewer.length) {
    sewerList = rcaSewer.map((f) => resolveRcaFeature(f, "sewer", providersMap)).filter(Boolean);
  }
  const sewerCityHint = msbCity === "PALMER" ? providersMap["138"] : msbCity === "WASILLA" ? providersMap["318"] : null;
  const sewerCard = sewerList.length
    ? {
        key: "sewer",
        label: "Sewer / Wastewater",
        status: "confirmed",
        summary: sewerList.map((p) => p.name).join(" / "),
        note: "Sewer is frequently bundled with water or landlord-paid — confirm with your landlord.",
        providers: sewerList,
      }
    : {
        key: "sewer",
        label: "Sewer / Wastewater",
        status: "unknown",
        summary: "Private septic system likely (no public sewer service area mapped here)",
        note: sewerCityHint
          ? `Outside mapped municipal sewer lines inside ${msbCity.charAt(0) + msbCity.slice(1).toLowerCase()} city limits. Private septic or city sewer possible — confirm with your landlord.`
          : "Private septic system likely — confirm with your landlord.",
        providers: sewerCityHint ? [sewerCityHint] : [],
      };

  // 5. Trash
  let trashCard = buildTrashService({
    inMoa,
    swsArea,
    swsDays,
    akwHit,
    akwmHit,
    msbCity,
    trashAppUrl: config.trashAppUrl || "/trash",
  });
  if (!trashCard) {
    if (isMsb) {
      trashCard = {
        key: "trash",
        label: "Trash & Recycling",
        status: "likely",
        summary: "Private hauler (such as Alaska Waste) or Mat-Su transfer station",
        note: "Curbside trash in most of the Mat-Su Borough is handled by private haulers or self-haul to a transfer station. Confirm with your landlord.",
        providers: [TRASH_PROVIDERS.akwm, TRASH_PROVIDERS.msb_trash],
        actionLink: { label: "Check pickup days on Trash Tracker", url: config.trashAppUrl || "/trash" },
      };
    } else {
      trashCard = {
        key: "trash",
        label: "Trash & Recycling",
        status: "unknown",
        summary: "Not sure — local municipal or private hauler",
        note: "Automated trash lookup in this app covers Anchorage and Mat-Su (and select Alaska Waste towns on Trash Tracker). Confirm with your landlord or city.",
        providers: [],
        actionLink: { label: "Check Trash Tracker", url: config.trashAppUrl || "/trash" },
      };
    }
  }

  // 6. Internet (always "Check availability", never claim address-level coverage)
  const isMtaCore = isMsb || /EAGLE RIVER|CHUGIAK|PALMER|WASILLA|BIG LAKE|WILLOW|TALKEETNA|HOUSTON|SUTTON/i.test(`${community} ${street}`);
  const internetList = INTERNET_PROVIDERS.map((p) => {
    if (p.id === "mta" && !isMtaCore) {
      return { ...p, areaNote: "Primarily Mat-Su, Eagle River & Chugiak (check address for availability)" };
    }
    return p;
  });

  const internetCard = {
    key: "internet",
    label: "Internet",
    status: "check",
    summary: "Check availability directly with providers",
    note: "Address-level internet speed and fiber/cable availability cannot be verified from public GIS alone — check each provider with your exact unit or ask your landlord what wiring is already installed.",
    providers: internetList.map((p) => ({
      id: p.id,
      name: p.name,
      website: p.website,
      startServiceUrl: p.checkUrl,
      actionLabel: "Check availability",
      sourceUrl: p.sourceUrl,
      note: p.areaNote,
    })),
  };

  return {
    lastValidated: state.lastValidated,
    lastValidatedLabel: formatMMDDYYYY(state.lastValidated),
    lastChanged: state.lastChanged,
    stale: isStaleDate(state.lastValidated),
    sources: DATA_SOURCES,
    area: {
      inMoa,
      inMatSu: isMsb && !inMoa,
      city: msbCity ? msbCity.charAt(0) + msbCity.slice(1).toLowerCase() : inMoa ? "Municipality of Anchorage" : community || "Alaska",
    },
    services: [electricCard, gasCard, waterCard, sewerCard, trashCard, internetCard],
  };
}

// ---------- Validation, KV persistence & Weekly Cron ----------
export function validateProviderCatalog(providers = PROVIDERS, internet = INTERNET_PROVIDERS, trash = TRASH_PROVIDERS) {
  const errors = [];
  for (const cert of REQUIRED_CERTS) {
    if (!providers[cert]) errors.push(`Missing required provider certificate ${cert}`);
  }
  const all = [...Object.values(providers), ...Object.values(trash), ...internet];
  for (const entry of all) {
    if (!entry?.name) errors.push(`Missing name on ${entry?.id || "entry"}`);
    for (const field of ["website", "sourceUrl"]) {
      const val = entry?.[field];
      if (!val || !String(val).startsWith("https://")) {
        errors.push(`Invalid HTTPS ${field} on ${entry?.id || entry?.name}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

async function loadState(env) {
  const fallback = {
    lastValidated: BUNDLED_AS_OF,
    lastChanged: BUNDLED_AS_OF,
    providers: PROVIDERS,
    sourceChecks: null,
  };
  if (!env?.UTILITIES_KV) return fallback;
  try {
    const raw = await env.UTILITIES_KV.get(KV_KEY, "json");
    if (raw && raw.lastValidated && raw.providers) return raw;
  } catch {
    // Fall back to bundled snapshot if KV read fails.
  }
  return fallback;
}

async function checkEndpoint(url, fetchFn) {
  try {
    const res = await fetchFn(url, {
      method: "GET",
      headers: { "user-agent": "AlaskaUtilityFinderHealthCheck/1 (wheelsoftim.com)" },
    });
    // Some government/utility sites use Cloudflare WAF returning 403 to automated bots; 404 or 5xx indicates broken.
    const ok = res.ok || res.status === 403;
    return { url, status: res.status, ok };
  } catch (err) {
    return { url, status: 0, ok: false, error: String(err?.message || err).slice(0, 120) };
  }
}

export async function runWeeklyCheck(config, env = {}, fetchFn = fetch, now = new Date()) {
  const catalog = validateProviderCatalog(PROVIDERS, INTERNET_PROVIDERS, TRASH_PROVIDERS);
  const { dcraUtilities, awwuArcgis, moaArcgis, msbArcgis } = config.sources;

  const gisUrls = [
    `${dcraUtilities}?f=json`,
    `${awwuArcgis}?f=json`,
    `${moaArcgis}/Addresses_Hosted/FeatureServer/0?f=json`,
    `${msbArcgis}/PublicSafety_Addresses/MapServer/0?f=json`,
  ];

  const providerUrls = [...new Set([
    ...Object.values(PROVIDERS).map((p) => p.website),
    ...Object.values(TRASH_PROVIDERS).map((p) => p.website),
    ...INTERNET_PROVIDERS.map((p) => p.website),
  ])];

  const [gisChecks, providerChecks] = await Promise.all([
    Promise.all(gisUrls.map((u) => checkEndpoint(u, fetchFn))),
    Promise.all(providerUrls.map((u) => checkEndpoint(u, fetchFn))),
  ]);

  const gisOk = gisChecks.every((c) => c.ok);
  const brokenProviders = providerChecks.filter((c) => !c.ok);
  const passed = catalog.ok && gisOk && brokenProviders.length === 0;

  const todayIso = now.toISOString().slice(0, 10);
  const prev = await loadState(env);

  if (passed && env?.UTILITIES_KV) {
    const payload = JSON.stringify({ PROVIDERS, TRASH_PROVIDERS, INTERNET_PROVIDERS });
    const changed = prev.hash && prev.hash !== payload;
    const nextState = {
      lastValidated: todayIso,
      lastChanged: changed ? todayIso : prev.lastChanged || BUNDLED_AS_OF,
      hash: payload,
      providers: PROVIDERS,
      sourceChecks: {
        gis: gisChecks,
        providersChecked: providerChecks.length,
        providersOk: providerChecks.length - brokenProviders.length,
      },
    };
    await env.UTILITIES_KV.put(KV_KEY, JSON.stringify(nextState));
  }

  // Optional anonymous weekly ping (app name, version, host only — never addresses or visitor data).
  if (config.telemetry && config.telemetryUrl) {
    try {
      const host = config.appsPageUrl ? new URL(config.appsPageUrl).hostname : "workers.dev";
      await fetchFn(config.telemetryUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ app: config.appName, version: config.version || "1.0.0", host }),
      });
    } catch {
      // Telemetry is best-effort and silent on error.
    }
  }

  return {
    ok: passed,
    lastValidated: passed ? todayIso : prev.lastValidated,
    catalogErrors: catalog.errors,
    gisChecks,
    brokenProviders,
  };
}

export async function getHealth(config, env = {}) {
  const state = await loadState(env);
  const stale = isStaleDate(state.lastValidated);
  return {
    ok: !stale,
    app: config.appName,
    version: config.version || "1.0.0",
    basePath: config.basePath,
    lastValidated: state.lastValidated,
    lastValidatedLabel: formatMMDDYYYY(state.lastValidated),
    lastChanged: state.lastChanged || state.lastValidated,
    stale,
    kvBound: Boolean(env?.UTILITIES_KV),
    sourceChecks: state.sourceChecks || { note: "Using bundled provider directory (KV not bound or not yet run)." },
  };
}
