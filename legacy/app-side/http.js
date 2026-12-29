// HTTP to Home Assistant from the legacy side service, local URL first, then external.

/**
 * Gateway/proxy statuses (e.g. Cloudflare 530) that mean "Home Assistant was not reached":
 * treated as a connection failure, so the next URL is tried. 504/524 are excluded on
 * purpose: HA may already have run the call, so it is not repeated.
 * Mirrors the lists in the modern bundle (utils + app-side http modules): keep the three lists equal (test/legacy-http.test.js).
 */
export const GATEWAY_STATUSES = [502, 503, 521, 522, 523, 525, 526, 530];

/**
 * @param {string} url
 * @param {string} path
 * @param {any} [fetchParams]
 */
export async function fetchRequest(url, path, fetchParams = {}) {
  const token = settings.settingsStorage.getItem("HAToken");
  const res = await fetch({
    // Keep a base path such as https://host/ha behind a reverse proxy.
    url: url.trim().replace(/\/+$/, "") + "/" + path.replace(/^\/+/, ""),
    method: "GET",
    ...fetchParams,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...fetchParams.headers,
    },
  });
  if (res.status < 200 || res.status >= 300) {
    const err = new Error("HTTP " + res.status);
    err.status = res.status;
    throw err;
  }
  return res;
}

// URL that lost a service call in transport: tried last from then on.
let avoid = null;

/**
 * Tries local then external. An HTTP answer (HA replied) stops the search, unless it is a
 * gateway status; network errors and gateway statuses fall through to the next URL, except a
 * service call lost in transport: HA may already be running it, so it is not repeated.
 * @param {string} path
 * @param {any} [fetchParams]
 */
export async function request(path, fetchParams) {
  const localHAIP = settings.settingsStorage.getItem("localHAIP");
  const externalHAIP = settings.settingsStorage.getItem("externalHAIP");
  const urls = [localHAIP, externalHAIP].filter((u) => typeof u === "string");
  if (!urls.length) {
    throw new Error("No addresses to requests");
  }
  urls.sort((a, b) => Number(a === avoid) - Number(b === avoid));
  let error = "";
  for (const url of urls) {
    try {
      return await fetchRequest(url, path, fetchParams);
    } catch (e) {
      if (e && e.status && !GATEWAY_STATUSES.includes(e.status)) throw e;
      error = e;
      if (path.startsWith("/api/services/") && !e.status) {
        avoid = url;
        break;
      }
    }
  }
  throw new Error("Connection error:\n" + error);
}
