// Alaska Utility Finder — Cloudflare Worker entrypoint.
import { config } from "./config.js";
import { runWeeklyCheck } from "./lookup.js";
import { renderPage } from "./page.js";
import { createFetchHandler } from "./router.js";
import barJS from "./shared/bar.js" with { type: "text" };
import configJS from "./config.js" with { type: "text" };

const handleFetch = createFetchHandler({ config, renderPage, barJS, configJS });

export default {
  fetch(req, env) {
    return handleFetch(req, env);
  },
  scheduled(event, env, ctx) {
    ctx.waitUntil(runWeeklyCheck(config, env));
  },
};
