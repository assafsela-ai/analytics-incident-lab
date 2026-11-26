(function () {
  "use strict";

  const metrics = ["attributed_visits", "landing_visits", "orders"];
  const dayMs = 86_400_000;
  const emptyTotals = () => Object.fromEntries(metrics.map((key) => [key, 0]));

  function parseCsv(text, required) {
    text = text.replace(/^\uFEFF/, "");
    const records = [];
    let row = [];
    let value = "";
    let quoted = false;
    let closed = false;

    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') {
          value += '"';
          i += 1;
        } else if (char === '"') {
          quoted = false;
          closed = true;
        } else {
          value += char;
        }
      } else if (char === "," || char === "\n" || char === "\r") {
        row.push(value);
        value = "";
        closed = false;
        if (char !== ",") {
          if (char === "\r" && text[i + 1] === "\n") i += 1;
          records.push(row);
          row = [];
        }
      } else if (char === '"' && value === "" && !closed) {
        quoted = true;
      } else if (char === '"' || closed) {
        throw new Error(`Invalid CSV quoting in record ${records.length + 1}.`);
      } else {
        value += char;
      }
    }
    if (quoted) throw new Error("CSV has an unclosed quoted field.");
    if (row.length || value || closed) records.push([...row, value]);
    const header = records.shift()?.map((cell) => cell.trim()) ?? [];
    if (header.some((cell) => !cell) || new Set(header).size !== header.length) {
      throw new Error("CSV headers must be distinct and nonempty.");
    }
    const missing = required.filter((column) => !header.includes(column));
    if (missing.length) throw new Error(`Missing CSV columns: ${missing.join(", ")}.`);
    return records.flatMap((cells, index) => {
      if (cells.length === 1 && !cells[0].trim()) return [];
      if (cells.length !== header.length) throw new Error(`Wrong field count in CSV record ${index + 2}.`);
      return [Object.fromEntries(header.map((key, position) => [key, cells[position]]))];
    });
  }

  function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
  }

  function dateRange(range) {
    const [start, end, extra] = String(range).split(":");
    if (extra !== undefined || !validDate(start) || !validDate(end) || end < start) {
      throw new Error(`Invalid range ${range}. Use YYYY-MM-DD:YYYY-MM-DD.`);
    }
    return { start, end, days: Math.round((Date.parse(end) - Date.parse(start)) / dayMs) + 1 };
  }

  function counts(row) {
    return Object.fromEntries(metrics.map((key) => {
      const value = String(row[key]).trim();
      const number = Number(value);
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(number)) {
        throw new Error(`Invalid ${key} count on ${row.date} for ${row.segment}.`);
      }
      return [key, number];
    }));
  }

  function addCounts(target, values) {
    for (const key of metrics) {
      target[key] += values[key];
      if (!Number.isSafeInteger(target[key])) throw new Error(`Count exceeds the safe integer range: ${key}.`);
    }
  }

  function changes(before, after) {
    return Object.fromEntries(metrics.map((key) => {
      const absolute = after[key] - before[key];
      return [key, { absolute, percent: before[key] ? (absolute / before[key]) * 100 : null }];
    }));
  }

  function investigate(csv, beforeRange, afterRange) {
    const before = dateRange(beforeRange);
    const after = dateRange(afterRange);
    if (before.end >= after.start) throw new Error("The before period must end before the after period starts.");
    const rows = parseCsv(csv, ["date", "segment", ...metrics]);
    const days = new Map();
    const segments = new Map();
    const seen = new Set();
    const totals = { before: emptyTotals(), after: emptyTotals() };
    for (const row of rows) {
      const { date } = row;
      const segment = row.segment.trim();
      if (!validDate(date) || !segment) throw new Error("Each KPI record needs a valid date and segment.");
      const key = JSON.stringify([date, segment]);
      if (seen.has(key)) throw new Error(`Duplicate KPI record: ${date} / ${segment}.`);
      seen.add(key);
      const values = counts(row);
      const period = date >= before.start && date <= before.end ? "before" :
        date >= after.start && date <= after.end ? "after" : null;
      if (!period) continue;
      if (!days.has(date)) days.set(date, { date, period, segments: new Set(), ...emptyTotals() });
      if (!segments.has(segment)) segments.set(segment, { segment, before: emptyTotals(), after: emptyTotals() });
      const day = days.get(date);
      day.segments.add(segment);
      addCounts(day, values);
      addCounts(segments.get(segment)[period], values);
      addCounts(totals[period], values);
    }
    const daily = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
    const issues = [];
    if (before.days !== after.days) issues.push("The periods have different numbers of days.");
    for (const [period, range] of Object.entries({ before, after })) {
      const observed = daily.filter((day) => day.period === period);
      if (observed.length !== range.days) issues.push(`The ${period} period has missing dates.`);
      if (observed.some((day) => day.segments.size !== segments.size)) {
        issues.push(`The ${period} period has missing date/segment rows.`);
      }
    }
    const delta = changes(totals.before, totals.after);
    const segmentDeltas = [...segments.values()].map((item) => ({
      ...item,
      delta: changes(item.before, item.after)
    })).sort((a, b) => a.delta.attributed_visits.absolute - b.delta.attributed_visits.absolute ||
      a.segment.localeCompare(b.segment));

    return {
      periods: { before, after },
      totals,
      delta,
      comparable: issues.length === 0,
      issues,
      segments: segmentDeltas,
      daily: daily.map(({ segments: available, ...day }) => ({ ...day, segmentCount: available.size }))
    };
  }

  function campaignId(url, parameter) {
    let parsed;
    try {
      parsed = new URL(url);
      if (!["https:", "http:"].includes(parsed.protocol)) return { status: "invalid_url", cid: null };
    } catch {
      return { status: "invalid_url", cid: null };
    }
    const matches = parsed.searchParams.getAll(parameter);
    if (matches.length > 1) return { status: "repeated_id", cid: null };
    if (!matches.length || !matches[0].trim()) return { status: "missing_id", cid: null };
    return { status: "present", cid: matches[0] };
  }

  function requireUnique(value, seen, label) {
    if (!value.trim() || seen.has(value)) throw new Error(`Each ${label} must be unique and nonempty.`);
    seen.add(value);
  }

  function audit(linksCsv, visitsCsv, parameter = "cid") {
    if (!parameter.trim()) throw new Error("Provide a nonempty campaign ID query parameter.");
    const linkIds = new Set();
    const sessionIds = new Set();
    const lookup = new Map();
    const links = parseCsv(linksCsv, ["link_id", "expected_cid", "destination_url"]).map((row) => {
      const { link_id: id, expected_cid: expected, destination_url: url } = row;
      requireUnique(id, linkIds, "link_id");
      if (!expected.trim()) throw new Error(`Missing expected_cid for link ${id}.`);
      if (!lookup.has(expected)) lookup.set(expected, []);
      lookup.get(expected).push(id);
      const observed = campaignId(url, parameter);
      const status = observed.status === "present" ?
        (observed.cid === expected ? "tagged" : "wrong_id") : observed.status;
      return { id, label: row.label || id, expected, observed: observed.cid, status, url };
    });
    const tally = { confirmed: 0, missing_id: 0, unmatched_id: 0, ambiguous_id: 0, repeated_id: 0, invalid_url: 0 };
    const visits = parseCsv(visitsCsv, ["date", "session_id", "landing_url"]).map((row) => {
      const id = row.session_id;
      requireUnique(id, sessionIds, "session_id");
      if (!validDate(row.date)) throw new Error(`Invalid session date for ${id}.`);
      const observed = campaignId(row.landing_url, parameter);
      const candidates = lookup.get(observed.cid) ?? [];
      let status = observed.status;
      if (status === "present") {
        status = candidates.length === 0 ? "unmatched_id" :
          candidates.length > 1 ? "ambiguous_id" : "confirmed";
      }
      tally[status] += 1;
      return {
        id, date: row.date, cid: observed.cid, status,
        linkId: status === "confirmed" ? candidates[0] : null
      };
    });

    return {
      parameter,
      totals: { sessions: visits.length, unknown: visits.length - tally.confirmed, ...tally },
      links,
      visits
    };
  }

  const api = { investigate, audit, parseCsv };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.IncidentEngine = api;
})();
