import { getHealth, lookup, suggest } from "./lookup.js";

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json;charset=utf-8", ...extra },
  });

export function normalizeBasePath(basePath) {
  if (!basePath || basePath === "/") return "";
  return "/" + String(basePath).replace(/^\/+|\/+$/g, "");
}

export function createFetchHandler({ config, renderPage, barJS, configJS, fetchFn = fetch }) {
  const base = normalizeBasePath(config.basePath);
  const homePath = base || "/";

  return async function handleFetch(req, env = {}) {
    const u = new URL(req.url);
    const path = u.pathname.replace(/\/+$/, "") || "/";
    const q = Object.fromEntries(u.searchParams);

    try {
      if (base && path === "/") {
        return Response.redirect(new URL(homePath, req.url).toString(), 302);
      }
      if (path === homePath) {
        return new Response(renderPage(config), {
          headers: { "content-type": "text/html;charset=utf-8", "cache-control": "public, max-age=300" },
        });
      }
      if (path === `${base}/manifest.json`) {
        return json({
          name: config.appName,
          short_name: config.shortName || config.appName,
          start_url: homePath,
          scope: homePath,
          display: "standalone",
          background_color: "#0f1720",
          theme_color: "#0f1720",
          icons: [{ src: `${base}/icon.svg`, sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
        });
      }
      if (path === `${base}/icon.svg`) {
        return new Response(ICON, {
          headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" },
        });
      }
      if (path === `${base}/shared/bar.js`) {
        return new Response(barJS, {
          headers: { "content-type": "text/javascript;charset=utf-8", "cache-control": "public, max-age=300" },
        });
      }
      if (path === `${base}/config.js`) {
        return new Response(configJS, {
          headers: { "content-type": "text/javascript;charset=utf-8", "cache-control": "public, max-age=300" },
        });
      }
      if (path === `${base}/api/suggest`) {
        return json(await suggest(q.q || "", config, fetchFn), 200, { "cache-control": "public, max-age=3600" });
      }
      if (path === `${base}/api/lookup`) {
        const res = await lookup(
          {
            lat: +q.lat,
            lng: +q.lng,
            street: q.street || "",
            region: q.region || "",
            community: q.community || "",
          },
          config,
          env,
          fetchFn
        );
        return json(res, res.error ? 400 : 200, res.error ? {} : { "cache-control": "public, max-age=3600" });
      }
      if (path === `${base}/api/health`) {
        return json(await getHealth(config, env), 200, { "cache-control": "no-store" });
      }
      return new Response("Not found", { status: 404 });
    } catch (err) {
      return json(
        { error: "Lookup service unavailable, try again shortly.", detail: String(err?.message || err).slice(0, 200) },
        502
      );
    }
  };
}

const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#0f1720"/><path d="M256 98 112 222v192h96V302h96v112h96V222z" fill="#1e3a5f"/><path d="M266 164 218 250h46l-18 68 58-92h-46z" fill="#e5b84b"/></svg>`;
