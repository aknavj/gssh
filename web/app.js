const gatewayApiBase = "/";
const clientVersionDownloads = {
  // Example:
  // "1.12.1": "./clients/wow-1.12.1.zip",
  // "4.3.4": "./clients/urban-terror-4.3.4.zip",
};

const servers = Array.isArray(window.servers) ? window.servers : [];

const rowContainer = document.getElementById("server-rows");
const refreshAllButton = document.getElementById("refresh-all");
const lastRefreshText = document.getElementById("last-refresh");
const infoModal = document.getElementById("info-modal");
const infoModalTitle = document.getElementById("modal-title");
const infoModalMeta = document.getElementById("modal-meta");
const infoModalBody = document.getElementById("modal-body");
const infoModalClose = document.getElementById("modal-close");

let currentModalServerIndex = null;
const infoMarkdownCache = new Map();

function statusBadge(status, detail = "") {
  const label = status === "ok" ? "Alive" : status === "bad" ? "Down" : "Checking...";
  const cssClass =
    status === "ok" ? "badge badge-ok" : status === "bad" ? "badge badge-bad" : "badge badge-loading";
  const title = detail ? ` title="${detail.replace(/"/g, "'")}"` : "";
  return `<span class="${cssClass}"${title}>${label}</span>`;
}

function actionButton(server, index) {
  if (server.connectUrl) {
    return `<a class="btn btn-secondary" href="${server.connectUrl}" target="_blank" rel="noreferrer">Connect</a>`;
  }
  return `<button class="btn btn-secondary" data-check="${index}" type="button">Check</button>`;
}

function passwordBadge(isProtected) {
  if (isProtected) {
    return '<span class="chip chip-locked">Yes</span>';
  }
  return '<span class="chip chip-open">No</span>';
}

function getClientDownloadUrl(server) {
  if (server.clientDownloadUrl) {
    return server.clientDownloadUrl;
  }
  return clientVersionDownloads[server.clientVersion] || "";
}

function clientVersionCell(server) {
  const resolvedDownloadUrl = getClientDownloadUrl(server);
  if (!resolvedDownloadUrl) {
    return `<span class="meta" title="No download link configured">${server.clientVersion}</span>`;
  }
  return `<a class="table-link" href="${resolvedDownloadUrl}" target="_blank" rel="noreferrer">${server.clientVersion}</a>`;
}

function downloadClientCell(server) {
  const resolvedDownloadUrl = getClientDownloadUrl(server);
  if (!resolvedDownloadUrl) {
    return '<span class="meta">-</span>';
  }
  return `<a class="table-link" href="${resolvedDownloadUrl}" target="_blank" rel="noreferrer">Download</a>`;
}

function additionalInfoCell(server, index) {
  if (!server.additionalInfoMarkdown && !server.additionalInfo && !server.additionalInfoMarkdownFile) {
    return '<span class="meta">-</span>';
  }
  return `<button class="table-link table-link-button" data-info="${index}" type="button">Available</button>`;
}

function normalizeEndpointEntry(entry) {
  if (typeof entry === "string") {
    const address = entry.trim();
    return address ? { address, alias: "" } : null;
  }

  if (entry && typeof entry === "object") {
    const address = String(entry.address || entry.endpoint || "").trim();
    if (!address) {
      return null;
    }
    const alias = String(entry.alias || entry.name || "").trim();
    return { address, alias };
  }

  return null;
}

function endpointEntries(server) {
  if (Array.isArray(server.endpoint)) {
    return server.endpoint
      .map((value) => normalizeEndpointEntry(value))
      .filter((value) => value !== null);
  }

  const single = normalizeEndpointEntry(server.endpoint);
  return single ? [single] : [];
}

function endpointList(server) {
  return endpointEntries(server).map((entry) => entry.address);
}

function normalizeProbeEntry(entry) {
  if (typeof entry === "string") {
    const url = entry.trim();
    return url ? { url, alias: "" } : null;
  }

  if (entry && typeof entry === "object") {
    const url = String(entry.url || entry.probeUrl || entry.address || "").trim();
    if (!url) {
      return null;
    }
    const alias = String(entry.alias || entry.name || "").trim();
    return { url, alias };
  }

  return null;
}

function probeEntries(server) {
  if (Array.isArray(server.probeUrl)) {
    return server.probeUrl
      .map((value) => normalizeProbeEntry(value))
      .filter((value) => value !== null);
  }

  const single = normalizeProbeEntry(server.probeUrl);
  return single ? [single] : [];
}

function probeUrlList(server) {
  return probeEntries(server).map((entry) => entry.url);
}

function summarizeChecks(checks) {
  return checks
    .map((check) => `${check.label}: ${check.alive ? "OK" : "DOWN"}`)
    .join(" | ");
}

function endpointCell(server) {
  const endpoints = endpointEntries(server);
  if (endpoints.length === 0) {
    return "-";
  }
  return endpoints
    .map((endpoint) => {
      if (endpoint.alias) {
        return `${escapeHtml(endpoint.alias)}: ${escapeHtml(endpoint.address)}`;
      }
      return escapeHtml(endpoint.address);
    })
    .join("<br />");
}

function endpointTextForDetails(server) {
  const endpoints = endpointEntries(server);
  if (endpoints.length === 0) {
    return "-";
  }
  return endpoints
    .map((endpoint) => (endpoint.alias ? `${endpoint.alias}: ${endpoint.address}` : endpoint.address))
    .join(" | ");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderMarkdown(markdownText) {
  const source = markdownText || "No additional details provided.";
  if (typeof marked !== "undefined") {
    const html = marked.parse(source, {
      gfm: true,
      breaks: true,
      headerIds: false,
      mangle: false,
    });
    if (typeof DOMPurify !== "undefined") {
      return DOMPurify.sanitize(html);
    }
    return html;
  }
  return `<p>${escapeHtml(source).replaceAll("\n", "<br />")}</p>`;
}

async function loadServerMarkdown(server, index) {
  if (!server) {
    return "No additional details provided.";
  }

  const markdownSource =
    server.additionalInfoMarkdownFile ||
    (typeof server.additionalInfoMarkdown === "string" && server.additionalInfoMarkdown.trim().endsWith(".md")
      ? server.additionalInfoMarkdown.trim()
      : "");

  if (markdownSource) {
    const cacheKey = `${index}:${markdownSource}`;
    if (infoMarkdownCache.has(cacheKey)) {
      return infoMarkdownCache.get(cacheKey);
    }

    const response = await fetch(markdownSource, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Failed to load markdown file (${response.status})`);
    }

    const fileMarkdown = await response.text();
    infoMarkdownCache.set(cacheKey, fileMarkdown);
    return fileMarkdown;
  }

  return server.additionalInfoMarkdown || buildFallbackServerMarkdown(server);
}

function buildFallbackServerMarkdown(server) {
  const passwordState = server.passwordProtected ? "Yes" : "No";
  const download = server.clientDownloadUrl || "Not specified";
  const note = server.additionalInfo || "No additional notes provided.";
  return [
    "## Server Details",
    "",
    `- **Game**: ${server.game}`,
    `- **Endpoint**: ${endpointTextForDetails(server)}`,
    `- **Client Version**: ${server.clientVersion}`,
    `- **Password Protected**: ${passwordState}`,
    `- **Client Download**: ${download}`,
    "",
    "## Notes",
    "",
    note,
  ].join("\n");
}

async function openInfoModal(index) {
  const server = servers[index];
  if (!server || !infoModal || !infoModalBody) {
    return;
  }

  currentModalServerIndex = index;
  if (infoModalTitle) {
    infoModalTitle.textContent = server.game;
  }
  if (infoModalMeta) {
    const lockText = server.passwordProtected ? "Password Protected" : "Open";
    infoModalMeta.textContent = `${endpointTextForDetails(server)} | v${server.clientVersion} | ${lockText}`;
  }

  infoModal.hidden = false;
  document.body.classList.add("modal-open");
  infoModalBody.innerHTML = "<p>Loading server information...</p>";

  try {
    const markdown = await loadServerMarkdown(server, index);
    if (currentModalServerIndex !== index) {
      return;
    }
    infoModalBody.innerHTML = renderMarkdown(markdown);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    infoModalBody.innerHTML = renderMarkdown(`## Error\n\nCould not load server info.\n\n- ${message}`);
  }
}

function closeInfoModal() {
  if (!infoModal) {
    return;
  }

  currentModalServerIndex = null;
  infoModal.hidden = true;
  document.body.classList.remove("modal-open");
}

function renderRows() {
  if (!rowContainer) {
    return;
  }

  rowContainer.innerHTML = servers
    .map((server, index) => {
      return `
        <tr data-row="${index}">
          <td>${server.game}</td>
          <td>${endpointCell(server)}</td>
          <td>${clientVersionCell(server)}</td>
          <td>${passwordBadge(Boolean(server.passwordProtected))}</td>
          <td>${downloadClientCell(server)}</td>
          <td>${additionalInfoCell(server, index)}</td>
          <td data-status="${index}">${statusBadge("loading", "Not checked yet")}</td>
          <td>${actionButton(server, index)}</td>
        </tr>
      `;
    })
    .join("");
}

function setStatus(index, status, detail = "") {
  const cell = document.querySelector(`[data-status="${index}"]`);
  if (!cell) {
    return;
  }
  cell.innerHTML = statusBadge(status, detail);
}

function updateLastRefresh() {
  if (!lastRefreshText) {
    return;
  }
  const now = new Date();
  lastRefreshText.textContent = `Last refresh: ${now.toLocaleString()}`;
}

async function probeViaGateway(endpoint, proto = "tcp") {
  if (!gatewayApiBase) {
    return null;
  }

  const url = `${gatewayApiBase.replace(/\/$/, "")}/check?target=${encodeURIComponent(endpoint)}&proto=${encodeURIComponent(proto)}`;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Gateway HTTP ${response.status}`);
  }

  const data = await response.json();
  return {
    alive: Boolean(data.alive),
    detail: data.message || (data.latencyMs ? `${data.latencyMs} ms` : ""),
  };
}

async function probeViaHttp(probeUrl) {
  if (!probeUrl) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    await fetch(probeUrl, {
      method: "GET",
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
    });
    return { alive: true, detail: `Reached ${probeUrl}` };
  } finally {
    clearTimeout(timeout);
  }
}

function endpointCandidates(endpoint) {
  const value = String(endpoint || "").trim();
  if (!value) {
    return [];
  }
  if (value.includes("://")) {
    return [value];
  }
  return [`http://${value}`, `https://${value}`];
}

async function probeViaEndpoint(endpoint) {
  const candidates = endpointCandidates(endpoint);
  if (candidates.length === 0) {
    return null;
  }

  let lastError = null;
  for (const candidate of candidates) {
    try {
      const result = await probeViaHttp(candidate);
      if (result) {
        return result;
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }
  throw new Error("Endpoint is unreachable");
}

async function checkOne(index) {
  const server = servers[index];
  if (!server) {
    return;
  }

  setStatus(index, "loading", "Checking connectivity...");

  try {
    const probes = probeEntries(server);
    if (probes.length > 0) {
      const probeChecks = [];

      for (const probe of probes) {
        const label = probe.alias || probe.url;
        try {
          const probeResult = await probeViaEndpoint(probe.url);
          probeChecks.push({
            label,
            alive: Boolean(probeResult && probeResult.alive),
            detail: probeResult && probeResult.detail ? probeResult.detail : "reachable",
          });
        } catch (error) {
          probeChecks.push({
            label,
            alive: false,
            detail: error instanceof Error ? error.message : String(error),
          });
        }
      }

      const aliveCount = probeChecks.filter((check) => check.alive).length;
      const summary = summarizeChecks(probeChecks);
      const detail = `${aliveCount}/${probeChecks.length} probes up | ${summary}`;
      setStatus(index, aliveCount > 0 ? "ok" : "bad", detail);
      return;
    }

    const endpoints = endpointList(server);
    let endpointFailureDetail = "";

    if (gatewayApiBase && endpoints.length > 0) {
      const proto = server.probeProto || "tcp";
      for (const endpoint of endpoints) {
        const gatewayResult = await probeViaGateway(endpoint, proto);
        if (gatewayResult && gatewayResult.alive) {
          setStatus(index, "ok", gatewayResult.detail || `Gateway: ${endpoint}`);
          return;
        }
      }
    }

    if (endpoints.length > 0) {
      let lastEndpointError = null;
      for (const endpoint of endpoints) {
        try {
          const endpointResult = await probeViaEndpoint(endpoint);
          if (endpointResult && endpointResult.alive) {
            setStatus(index, "ok", endpointResult.detail || `Reached ${endpoint}`);
            return;
          }
        } catch (error) {
          lastEndpointError = error;
        }
      }

      if (lastEndpointError instanceof Error) {
        endpointFailureDetail = lastEndpointError.message;
      }
    }

    setStatus(index, "bad", endpointFailureDetail || "No probe configured");
  } catch (error) {
    setStatus(index, "bad", error instanceof Error ? error.message : String(error));
  }
}

async function refreshAll() {
  const checks = [];
  for (let i = 0; i < servers.length; i += 1) {
    checks.push(checkOne(i));
  }

  await Promise.allSettled(checks);
  updateLastRefresh();
}

if (rowContainer) {
  rowContainer.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const infoIndex = target.dataset.info;
    if (typeof infoIndex === "string") {
      void openInfoModal(Number(infoIndex));
      return;
    }

    const index = target.dataset.check;
    if (typeof index !== "string") {
      return;
    }

    void checkOne(Number(index));
  });
}

if (refreshAllButton) {
  refreshAllButton.addEventListener("click", () => {
    void refreshAll();
  });
}

if (infoModalClose) {
  infoModalClose.addEventListener("click", closeInfoModal);
}

if (infoModal) {
  infoModal.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    if (target.dataset.closeModal === "true") {
      closeInfoModal();
    }
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && currentModalServerIndex !== null) {
    closeInfoModal();
  }
});

renderRows();
void refreshAll();
