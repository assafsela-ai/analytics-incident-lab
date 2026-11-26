(() => {
  "use strict";

  const { investigate, audit } = globalThis.IncidentEngine;
  const cases = globalThis.IncidentCases.map((item) => ({
    ...item,
    kpi: investigate(item.files["daily-kpis.csv"], item.baselineRange, item.currentRange),
    audit: audit(item.files["crm-links.csv"], item.files["ga4-sessions.csv"])
  }));
  const content = document.querySelector("#content");
  const caseSelect = document.querySelector("#case-select");
  const dialog = document.querySelector("#files-dialog");
  const notice = document.querySelector("#notice");
  let caseIndex = 0;
  let stage = 0;
  let chartObserver;
  let linkId;
  let filter = "all";
  let replay = false;
  let selectedDate;
  let current = cases[0];

  const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const dayLabel = (date) => dateFormat.format(new Date(date));
  const rangeLabel = (range) => range.split(":").map(dayLabel).join(" – ");
  const number = new Intl.NumberFormat("en");
  const fmt = (value) => number.format(value);
  const percent = (value) => value === null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
  const statusNames = {
    tagged: "ID present", missing_id: "Missing ID", wrong_id: "Wrong ID", repeated_id: "Repeated ID",
    invalid_url: "Invalid URL", confirmed: "Confirmed", unmatched_id: "Unmatched ID", ambiguous_id: "Ambiguous ID"
  };
  const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const pill = (status) => `<span class="pill ${status === "tagged" || status === "confirmed" ? "good" : "bad"}">${statusNames[status]}</span>`;
  const primary = (label, step) => `<button class="button primary" type="button" data-step="${step}">${label} <span aria-hidden="true">›</span></button>`;

  function totals() {
    const { before, after } = current.kpi.totals;
    return { before, after, change: current.kpi.delta.attributed_visits };
  }

  function topMetrics() {
    const { before, after, change } = totals();
    return `<div class="metrics" aria-label="Campaign alert totals">
      <div class="metric"><div class="metric-label">Attributed visits</div><strong>${fmt(after.attributed_visits)}</strong><small>${rangeLabel(current.currentRange)}</small></div>
      <div class="metric"><div class="metric-label">Previous period</div><strong>${fmt(before.attributed_visits)}</strong><small>${rangeLabel(current.baselineRange)}</small></div>
      <div class="metric"><div class="metric-label">Change</div><strong class="drop">${percent(change.percent)}</strong><small>${fmt(Math.abs(change.absolute))} fewer visits</small></div>
    </div>`;
  }

  function chart(compare) {
    const { daily } = current.kpi;
    const columns = [["Attributed", "attributed_visits"]];
    if (compare) columns.push(["Landing", "landing_visits"], ["Orders", "orders"]);
    return `<figure aria-labelledby="step-title">
      <div class="chart-controls">
        <div class="legend">
          <span><i aria-hidden="true"></i> Email-attributed visits</span>
          ${compare ? '<span><i class="landing" aria-hidden="true"></i> Landing page visits</span><span><i class="orders" aria-hidden="true"></i> Orders</span>' : ""}
        </div>
        <div class="day-control"><label for="day">Inspect a day</label><select id="day">
          <option value="">Select date</option>
          ${daily.map(({ date }) => `<option value="${date}" ${selectedDate === date ? "selected" : ""}>${dayLabel(date)}</option>`).join("")}
        </select></div>
      </div>
      <div class="plot"><canvas aria-hidden="true"></canvas></div>
      <figcaption id="chart-note" class="caption"></figcaption>
      <details class="chart-data">
        <summary>View daily counts</summary>
        <div class="table-wrap" tabindex="0" role="region" aria-label="Daily counts">
          <table>
            <caption>Daily counts for the selected case</caption>
            <thead><tr><th scope="col">Date</th>${columns.map(([label]) => `<th scope="col">${label}</th>`).join("")}</tr></thead>
            <tbody>${daily.map((row) => `<tr><th scope="row">${dayLabel(row.date)}</th>${columns.map(([, key]) => `<td>${fmt(row[key])}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>
        </div>
      </details>
    </figure>`;
  }

  function summary(compare) {
    const { before, after } = totals();
    const [segment] = current.kpi.segments;
    const stable = before.landing_visits === after.landing_visits;
    return compare ? `<section class="surface inspector" aria-labelledby="side-title">
      <h2 id="side-title">${stable ? "The landing page held steady" : "The landing page fell too"}</h2>
      <p>Landing page visits went from <strong>${fmt(before.landing_visits)} to ${fmt(after.landing_visits)}</strong>. Orders went from <strong>${fmt(before.orders)} to ${fmt(after.orders)}</strong>.</p>
      <div class="mini-note"><strong>Largest change by device</strong><span>${escape(segment.segment)} accounted for ${fmt(Math.abs(segment.delta.attributed_visits.absolute))} fewer attributed visits.</span></div>
      <div class="inspector-action">${primary("Inspect campaign links", 2)}</div>
    </section>` : `<section class="surface inspector" aria-labelledby="side-title">
      <h2 id="side-title">What dropped?</h2>
      <p>GA4 recorded fewer visits with an email campaign ID. Compare that count with traffic recorded at the landing page.</p>
      <div class="mini-note"><strong>${dayLabel(current.changeDate)} · Email template update</strong><span>The campaign switched to a new hero link on the day the drop began.</span></div>
      <div class="inspector-action">${primary("Compare data sources", 1)}</div>
    </section>`;
  }

  function trends(compare) {
    return `<div class="workspace enter">
      <section class="surface main-panel" aria-labelledby="step-title">
        <h2 id="step-title" tabindex="-1">${compare ? "Compare the signals" : "Email-attributed visits"}</h2>
        <p class="panel-sub">${compare ? "Compare the campaign count with landing page logs and orders." : "Daily visits that carried a recognized campaign link ID."}</p>
        ${chart(compare)}
      </section>
      ${summary(compare)}
    </div>`;
  }

  function selectLinks() {
    const { links } = current.audit;
    return filter === "all" ? links : links.filter((link) => link.status !== "tagged");
  }

  function linkList() {
    const links = selectLinks();
    return links.length ? `<div class="table-wrap" tabindex="0" role="region" aria-label="Campaign link registry">
      <table>
        <caption>Links recorded in the email link registry</caption>
        <thead><tr><th scope="col">Campaign link</th><th scope="col">Expected ID</th><th scope="col">Status</th></tr></thead>
        <tbody>${links.map((link) => `<tr>
          <th scope="row"><button class="link-button" type="button" data-link="${escape(link.id)}" aria-pressed="${link.id === linkId}">${escape(link.label)}</button></th>
          <td><code>${escape(link.expected)}</code></td><td>${pill(link.status)}</td>
        </tr>`).join("")}</tbody>
      </table>
    </div>` : '<p class="callout">All campaign links in this case have their expected IDs.</p>';
  }

  function sessionTable() {
    const { totals: tally, visits } = current.audit;
    return `<details class="session-data">
      <summary>View ${fmt(tally.sessions)} session records</summary>
      <p class="panel-sub">Sessions without an ID stay in unknown attribution.</p>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Landing session records">
        <table>
          <caption>Campaign ID found on each session’s landing URL</caption>
          <thead><tr><th scope="col">Session</th><th scope="col">Date</th><th scope="col">Campaign ID</th><th scope="col">Status</th></tr></thead>
          <tbody>${visits.map((visit) => `<tr><th scope="row">${escape(visit.id)}</th><td>${dayLabel(visit.date)}</td>
            <td>${visit.cid ? escape(visit.cid) : "—"}</td><td>${pill(visit.status)}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </details>`;
  }

  function linkInspector() {
    const link = selectLinks().find(({ id }) => id === linkId);
    if (!link) return `<section class="surface inspector"><h2>Link evidence</h2><p>Select a campaign link to inspect the destination URL and its ID.</p>
      <div class="inspector-action">${primary("Review findings", 3)}</div></section>`;
    return `<section class="surface inspector" aria-labelledby="link-title">
      <h2 id="link-title">${escape(link.label)}</h2>
      <p>${pill(link.status)}</p>
      <code class="link-url">${escape(link.url)}</code>
      <dl class="link-fields"><dt>Expected ID</dt><dd><code>${escape(link.expected)}</code></dd>
        <dt>ID on the URL</dt><dd>${link.observed ? `<code>${escape(link.observed)}</code>` : "None"}</dd></dl>
      <button class="button secondary link-action" type="button" data-replay aria-expanded="${replay}">Replay link locally</button>
      <ol class="replay" ${replay ? "" : "hidden"} id="replay-result">
        <li>Open the saved destination in the simulator.</li>
        <li>Read the <code>cid</code> query parameter.</li>
        <li>${link.status === "tagged" ? "The session carries the expected ID." : "The saved URL has no expected ID. The simulator cannot assign it to this link."}</li>
      </ol>
      <div class="inspector-action">${primary("Review findings", 3)}</div>
    </section>`;
  }

  function links() {
    const { totals: tally } = current.audit;
    return `<div class="workspace enter">
      <section class="surface main-panel" aria-labelledby="step-title">
        <h2 id="step-title" tabindex="-1">Inspect campaign links</h2>
        <p class="panel-sub"><strong>${fmt(tally.confirmed)} confirmed</strong> · <strong>${fmt(tally.unknown)} unknown</strong> across ${fmt(tally.sessions)} landing sessions in the current period.</p>
        <div class="filter-bar">
          <button type="button" data-filter="all" aria-pressed="${filter === "all"}">All links</button>
          <button type="button" data-filter="issues" aria-pressed="${filter === "issues"}">Needs review</button>
        </div>
        ${linkList()}
        ${sessionTable()}
      </section>
      ${linkInspector()}
    </div>`;
  }

  function findings() {
    const { before, after, change } = totals();
    const { totals: tally, links } = current.audit;
    const broken = links.find((link) => link.status === "missing_id");
    const lostTracking = before.landing_visits === after.landing_visits && Boolean(broken) && tally.missing_id > 0;
    const title = lostTracking ? "The campaign lost tracking" : "Traffic really fell";
    const items = [
      ["Campaign report", `${fmt(before.attributed_visits)} to ${fmt(after.attributed_visits)} email-attributed visits (${percent(change.percent)}).`],
      ["Independent counts", `${fmt(before.landing_visits)} to ${fmt(after.landing_visits)} landing visits and ${fmt(before.orders)} to ${fmt(after.orders)} orders.`],
      ["Link registry and sessions", lostTracking ?
        `${broken.label} lost its ID. ${fmt(tally.missing_id)} session URLs lacked an ID and remain unknown.` :
        `All sampled campaign links kept their expected IDs. All ${fmt(tally.confirmed)} in-scope sessions matched a link ID.`]
    ];
    const next = lostTracking ?
      "Restore the expected ID in the email template. Use a test click to verify that the ID reaches the landing page and appears in analytics." :
      "Check campaign delivery and link clicks by send and audience. Compare each count with the previous send to locate where volume fell.";
    const limit = lostTracking ?
      "The saved URL confirms a tracking defect. An individual untagged visit cannot be assigned to the updated link from this data." :
      "The sample shows fewer visits and orders. The files do not establish why fewer people reached the site.";
    return { title, items, next, limit, lostTracking };
  }

  function report() {
    const { title, items, next, limit, lostTracking } = findings();
    return `<div class="workspace enter">
      <section class="surface main-panel" aria-labelledby="step-title">
        <div class="finding-tag"><span class="pill ${lostTracking ? "bad" : "good"}">${lostTracking ? "Measurement issue" : "Traffic decline"}</span></div>
        <h2 id="step-title" tabindex="-1">${title}</h2>
        <ol class="evidence-list">${items.map(([label, item]) => `<li><strong>${escape(label)}</strong>${escape(item)}</li>`).join("")}</ol>
        <p class="callout">${escape(limit)}</p>
        <div class="find-actions">
          <button type="button" class="button primary" data-download>Download findings</button>
          <button type="button" class="button secondary" data-next-case>Try the other case</button>
        </div>
      </section>
      <section class="surface inspector" aria-labelledby="next-title">
        <h2 id="next-title">Next check</h2><p>${escape(next)}</p>
        <div class="mini-note"><strong>Source files</strong><span>Daily counts, email link registry and GA4 landing sessions.</span></div>
      </section>
    </div>`;
  }

  function paintChart(compare) {
    const canvas = content.querySelector("canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const bounds = canvas.getBoundingClientRect();
    const width = bounds.width;
    const height = bounds.height;
    if (!ctx || !width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    const { daily } = current.kpi;
    const top = 22;
    const bottom = height - 29;
    const left = 31;
    const right = width - 14;
    const ceiling = Math.ceil(Math.max(...daily.map((day) => compare ?
      Math.max(day.landing_visits, day.attributed_visits, day.orders) : day.attributed_visits)) / 5) * 5;
    const steps = ceiling % 3 === 0 ? 3 : 5;
    const x = (index) => left + (right - left) * index / (daily.length - 1);
    const y = (value) => bottom - (bottom - top) * value / ceiling;
    const changeIndex = daily.findIndex(({ date }) => date === current.changeDate);
    const inspectIndex = daily.findIndex(({ date }) => date === selectedDate);
    const series = [{ key: "attributed_visits", color: "#473ebe", dash: [] }];
    if (compare) series.push({ key: "landing_visits", color: "#46627e", dash: [6, 5] },
      { key: "orders", color: "#08715d", dash: [2, 5] });

    ctx.fillStyle = "#f7f6fe";
    ctx.fillRect(x(changeIndex), top, right - x(changeIndex), bottom - top);
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 1;
    for (let i = 0; i <= steps; i += 1) {
      const value = ceiling * i / steps;
      ctx.strokeStyle = "#e1e4ef";
      ctx.beginPath(); ctx.moveTo(left, y(value)); ctx.lineTo(right, y(value)); ctx.stroke();
      ctx.fillStyle = "#505a71";
      ctx.textAlign = "right";
      ctx.fillText(String(value), left - 8, y(value) + 4);
    }
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = "#8a82cf";
    ctx.beginPath(); ctx.moveTo(x(changeIndex), 15); ctx.lineTo(x(changeIndex), bottom); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#473ebe";
    ctx.textAlign = "right";
    ctx.fillText("Template updated", x(changeIndex) - 6, 12);

    const first = series[0].key;
    const line = (key) => daily.forEach((day, i) => i === 0 ?
      ctx.moveTo(x(i), y(day[key])) : ctx.lineTo(x(i), y(day[key])));
    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, "#7770d63d");
    gradient.addColorStop(1, "#7770d606");
    ctx.beginPath(); line(first); ctx.lineTo(right, bottom); ctx.lineTo(left, bottom); ctx.closePath();
    ctx.fillStyle = gradient; ctx.fill();

    for (const { key, color, dash } of series) {
      ctx.strokeStyle = color;
      ctx.lineWidth = key === first ? 3 : 2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.setLineDash(dash);
      ctx.beginPath(); line(key); ctx.stroke();
    }
    ctx.setLineDash([]);
    const highlight = inspectIndex >= 0 ? inspectIndex : changeIndex;
    const markerX = x(highlight);
    if (inspectIndex >= 0) {
      ctx.strokeStyle = "#8781b4";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(markerX, top); ctx.lineTo(markerX, bottom); ctx.stroke();
    }
    for (const { key, color } of series.slice().reverse()) {
      ctx.fillStyle = color;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(markerX, y(daily[highlight][key]), 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }
    const indices = width < 400 ? [0, 4, 9, 13] : [0, 2, 4, 6, 9, 11, 13];
    ctx.fillStyle = "#505a71";
    for (const index of indices) {
      ctx.textAlign = index === 0 ? "left" : index === daily.length - 1 ? "right" : "center";
      ctx.fillText(dayLabel(daily[index].date), x(index), height - 8);
    }
  }

  function updateChart(compare, announce = false) {
    const caption = content.querySelector("#chart-note");
    const day = current.kpi.daily.find(({ date }) => date === selectedDate);
    if (day) {
      caption.textContent = `${dayLabel(day.date)} · ${fmt(day.attributed_visits)} attributed visits${compare ?
        ` · ${fmt(day.landing_visits)} landing visits · ${fmt(day.orders)} orders` : ""}.`;
    } else {
      const { before, after } = totals();
      caption.textContent = compare ?
        `Landing visits moved from ${fmt(before.landing_visits)} to ${fmt(after.landing_visits)} between periods.` :
        `The series drops on ${dayLabel(current.changeDate)} and stays lower for the rest of the current period.`;
    }
    paintChart(compare);
    if (announce) notice.textContent = caption.textContent;
  }

  function render(focus) {
    chartObserver?.disconnect();
    document.querySelectorAll(".step-list [data-step]").forEach((button) => {
      if (Number(button.dataset.step) === stage) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    content.innerHTML = topMetrics() + (stage < 2 ? trends(stage === 1) : stage === 2 ? links() : report());
    if (stage < 2) {
      const compare = stage === 1;
      updateChart(compare);
      chartObserver = new ResizeObserver(() => paintChart(compare));
      chartObserver.observe(content.querySelector(".plot"));
    }
    if (focus) content.querySelector(focus)?.focus();
  }

  function changeCase(index) {
    caseIndex = index;
    current = cases[index];
    caseSelect.value = String(index);
    stage = 0;
    linkId = undefined;
    filter = "all";
    replay = false;
    selectedDate = undefined;
    render();
    notice.textContent = `${current.label}. Investigation reset.`;
  }

  function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function saveReport() {
    const { title, items, next, limit } = findings();
    const markdown = [
      `# ${current.label} — ${title}`, "",
      `Baseline ${rangeLabel(current.baselineRange)}. Current ${rangeLabel(current.currentRange)}. Fictional case.`, "",
      ...items.map(([label, value]) => `- **${label}** — ${value}`), "", limit, "", "## Next check", "", next, "",
      "Source files: daily-kpis.csv, crm-links.csv, ga4-sessions.csv.", ""
    ].join("\n");
    download(`${current.slug}-findings.md`, markdown, "text/markdown;charset=utf-8");
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-step")) {
      stage = Number(button.dataset.step);
      render("#step-title");
    } else if (button.hasAttribute("data-link")) {
      linkId = button.dataset.link;
      replay = false;
      content.querySelector(".inspector").outerHTML = linkInspector();
      content.querySelectorAll("[data-link]").forEach((item) =>
        item.setAttribute("aria-pressed", String(item.dataset.link === linkId)));
      notice.textContent = `${button.textContent} selected. Link evidence updated.`;
    } else if (button.hasAttribute("data-filter")) {
      filter = button.dataset.filter;
      replay = false;
      render(`[data-filter="${filter}"]`);
      notice.textContent = `${selectLinks().length} campaign links shown.`;
    } else if (button.hasAttribute("data-replay")) {
      replay = !replay;
      const result = content.querySelector("#replay-result");
      result.hidden = !replay;
      button.setAttribute("aria-expanded", String(replay));
      if (replay) notice.textContent = result.lastElementChild.textContent;
    } else if (button.hasAttribute("data-download")) {
      saveReport();
    } else if (button.hasAttribute("data-next-case")) {
      changeCase((caseIndex + 1) % cases.length);
      content.querySelector("#step-title").focus();
    } else if (button.hasAttribute("data-reset")) {
      changeCase(caseIndex);
      content.querySelector("#step-title").focus();
    } else if (button.id === "files-open") {
      const list = dialog.querySelector("#file-list");
      list.replaceChildren(...Object.entries(current.files).map(([name, data]) => {
        const file = document.createElement("button");
        file.type = "button";
        file.className = "button secondary";
        file.textContent = `Download ${name}`;
        file.addEventListener("click", () => download(name, data, "text/csv;charset=utf-8"));
        return file;
      }));
      dialog.showModal();
    }
  });
  document.addEventListener("change", (event) => {
    if (event.target === caseSelect) changeCase(Number(caseSelect.value));
    if (event.target.id === "day") {
      selectedDate = event.target.value;
      updateChart(stage === 1, true);
    }
  });

  render();
})();
