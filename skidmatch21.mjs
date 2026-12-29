// server/fit-glide.ts
var FIT_EPOCH_S = 631065600;
var fitTimeToDate = (t) => new Date((t + FIT_EPOCH_S) * 1e3);
function parseFit(buf) {
  const dv = new DataView(buf);
  if (dv.byteLength < 14 || String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11)) !== ".FIT") {
    throw new Error("Filen \xE4r inte en FIT-fil");
  }
  const hdr = dv.getUint8(0);
  const end = Math.min(hdr + dv.getUint32(4, true), dv.byteLength);
  const defs = {};
  const recs = [];
  const laps = [];
  let device = null;
  let lastTs = 0;
  let p = hdr;
  const rd = (q, size, base, le) => {
    const signed2 = (base & 31) === 5 || (base & 31) === 3;
    if (size === 4) {
      if (signed2) {
        const v2 = dv.getInt32(q, le);
        return v2 === 2147483647 ? null : v2;
      }
      const v = dv.getUint32(q, le);
      return v === 4294967295 ? null : v;
    }
    if (size === 2) {
      const v = dv.getUint16(q, le);
      return v === 65535 ? null : v;
    }
    if (size === 1) {
      const v = dv.getUint8(q);
      return v === 255 ? null : v;
    }
    return null;
  };
  const readData = (d, q, cts) => {
    if (!d) throw new Error("Ogiltig FIT-fil (saknad definition)");
    const o = {};
    for (const [num, size, base] of d.fields) {
      if (cts != null && num === 253) {
        o[num] = cts;
        continue;
      }
      if (q + size > end) throw new Error("Truncated FIT record");
      o[num] = rd(q, size, base, d.le);
      q += size;
    }
    q += d.devSize;
    if (q > end) throw new Error("Truncated FIT developer fields");
    if (o[253] != null) lastTs = o[253];
    const ts = o[253] ?? cts;
    if (d.gnum === 20 && o[0] != null && o[1] != null && ts != null) {
      const S = 180 / 2147483648;
      const alt = o[78] != null ? o[78] / 5 - 500 : o[2] != null ? o[2] / 5 - 500 : null;
      recs.push({ t: ts, lat: o[0] * S, lon: o[1] * S, d: o[5] != null ? o[5] / 100 : NaN, alt });
    } else if (d.gnum === 19 && ts != null) {
      laps.push({ start: o[2] ?? ts, end: ts, elapsed: o[7] != null ? o[7] / 1e3 : null, distance: o[9] != null ? o[9] / 100 : null, trigger: o[24] ?? null });
    } else if (d.gnum === 0 && device == null) {
      const man = o[1], prod = o[2];
      if (man != null) device = (man === 1 ? "garmin" : `manufacturer ${man}`) + (prod != null ? ` product ${prod}` : "");
    }
    return q;
  };
  while (p < end) {
    const h = dv.getUint8(p++);
    if (h & 128) {
      const off = h & 31;
      let ts = Math.floor(lastTs / 32) * 32 + off;
      if (off < (lastTs & 31)) ts += 32;
      lastTs = ts;
      p = readData(defs[h >> 5 & 3], p, ts);
    } else if (h & 64) {
      const le = dv.getUint8(p + 1) === 0;
      const gnum = dv.getUint16(p + 2, le);
      const n = dv.getUint8(p + 4);
      p += 5;
      const fields = [];
      for (let i = 0; i < n; i++) {
        fields.push([dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2)]);
        p += 3;
      }
      let devSize = 0;
      if (h & 32) {
        const nd = dv.getUint8(p++);
        for (let i = 0; i < nd; i++) {
          devSize += dv.getUint8(p + 1);
          p += 3;
        }
      }
      defs[h & 15] = { le, gnum, fields, devSize };
    } else {
      p = readData(defs[h & 15], p, null);
    }
  }
  let acc = 0;
  for (let i = 0; i < recs.length; i++) {
    if (Number.isNaN(recs[i].d)) {
      if (i) acc += haversine(recs[i - 1], recs[i]);
      recs[i].d = acc;
    } else acc = recs[i].d;
  }
  return { recs, laps, device };
}
function haversine(a, b) {
  const R = 6371e3, r = Math.PI / 180;
  const s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
function interpAt(recs, key2, x, val) {
  let lo = 0, hi = recs.length - 1;
  const g = (r) => r[val] ?? NaN;
  if (x <= recs[lo][key2]) return g(recs[lo]);
  if (x >= recs[hi][key2]) return g(recs[hi]);
  while (hi - lo > 1) {
    const m = lo + hi >> 1;
    if (recs[m][key2] <= x) lo = m;
    else hi = m;
  }
  const a = recs[lo], b = recs[hi], u = (x - a[key2]) / (b[key2] - a[key2] || 1);
  return g(a) + u * (g(b) - g(a));
}
function manualPresses(recs, laps) {
  if (!laps.length || !recs.length) return [];
  const useDist = laps.every((l) => l.distance != null);
  let accD = recs[0].d, accT = laps[0].start;
  const raw = [];
  for (const l of laps) {
    accD += l.distance ?? 0;
    accT += l.elapsed ?? l.end - l.start;
    if (l.trigger !== 0) continue;
    if (useDist) raw.push({ d: accD, t: interpAt(recs, "d", accD, "t") });
    else raw.push({ t: accT, d: interpAt(recs, "t", accT, "d") });
  }
  const merged = [];
  for (const r of raw) if (!merged.length || r.t - merged[merged.length - 1].t > 3) merged.push(r);
  return merged.map((r) => ({ t: r.t, d: r.d, lat: interpAt(recs, "t", r.t, "lat"), lon: interpAt(recs, "t", r.t, "lon") }));
}
function proposeCourses(presses, maxGap = 180) {
  const out = [];
  for (let i = 0; i + 2 < presses.length; ) {
    const [a, b, c] = [presses[i], presses[i + 1], presses[i + 2]];
    if (b.t - a.t <= maxGap && c.t - b.t <= maxGap && b.d > a.d && c.d > b.d) {
      out.push({ p1: a, p2: b, p3: c, stabilization_distance_m: b.d - a.d, test_distance_m: c.d - b.d });
      i += 3;
    } else i++;
  }
  return out;
}
function findPasses(recs, course) {
  const pts = [course.p1, course.p2, course.p3];
  const lat0 = pts[0].lat, lon0 = pts[0].lon, cx = Math.cos(lat0 * Math.PI / 180) * 111320;
  const X = recs.map((r) => [(r.lon - lon0) * cx, (r.lat - lat0) * 111320]);
  const P = pts.map((p) => [(p.lon - lon0) * cx, (p.lat - lat0) * 111320]);
  const R = course.radius_m;
  const crossings = P.map((pt) => {
    const out = [];
    const dist = (k) => Math.hypot(X[k][0] - pt[0], X[k][1] - pt[1]);
    for (let i = 0; i < X.length; ) {
      if (dist(i) >= R) {
        i++;
        continue;
      }
      let j = i, best = i;
      while (j < X.length && dist(j) < R) {
        if (dist(j) < dist(best)) best = j;
        j++;
      }
      let c = { t: recs[best].t, d: recs[best].d, err_m: dist(best) };
      for (const [a, b] of [[best - 1, best], [best, best + 1]]) {
        if (a < 0 || b >= X.length) continue;
        const vx = X[b][0] - X[a][0], vy = X[b][1] - X[a][1], L2 = vx * vx + vy * vy;
        if (!L2) continue;
        const u = Math.max(0, Math.min(1, ((pt[0] - X[a][0]) * vx + (pt[1] - X[a][1]) * vy) / L2));
        const e = Math.hypot(X[a][0] + u * vx - pt[0], X[a][1] + u * vy - pt[1]);
        if (e <= c.err_m) c = { t: recs[a].t + u * (recs[b].t - recs[a].t), d: recs[a].d + u * (recs[b].d - recs[a].d), err_m: e };
      }
      out.push(c);
      i = j;
    }
    return out;
  });
  const straight = [1, 2].map((k) => Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const passes = [];
  for (const c1 of crossings[0]) {
    const chain = [c1];
    let ok = true;
    for (let k = 1; k < 3 && ok; k++) {
      const prev = chain[k - 1];
      const nx = crossings[k].find((q) => q.t > prev.t);
      const back = crossings[k - 1].find((q) => q.t > prev.t);
      const L = nx ? nx.d - prev.d : NaN;
      if (!nx || back && back.t < nx.t || !(L >= 0.8 * straight[k - 1] && L <= 4 * straight[k - 1] + 50)) ok = false;
      else chain.push(nx);
    }
    if (ok) passes.push({ c: chain });
  }
  return passes;
}

// server/abc-analysis.ts
function sample(recs, t) {
  let lo = 0, hi = recs.length;
  while (lo < hi) {
    const mid = lo + hi >>> 1;
    if (recs[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  const i = lo;
  if (i === recs.length || t < recs[0].t) return null;
  const b = recs[i], a = recs[Math.max(0, i - 1)], u = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  if (b.t - a.t > 10) return null;
  const lerp = (x, y) => x + (y - x) * u;
  return { t, lat: lerp(a.lat, b.lat), lon: lerp(a.lon, b.lon), d: lerp(a.d, b.d), alt: a.alt === null || b.alt === null ? null : lerp(a.alt, b.alt) };
}
function analyzeRegisteredCourse(recs, course) {
  if (!Array.isArray(recs) || !course || course.is_active === false || recs.length < 2) return [];
  const segments = [];
  let part = [];
  for (const r of recs) {
    const prev = part.at(-1);
    const valid2 = r && r.d >= 0 && (r.alt == null || Number.isFinite(r.alt)) && [r.t, r.d, r.lat, r.lon].every(Number.isFinite) && Math.abs(r.lat) <= 90 && Math.abs(r.lon) <= 180;
    if (!valid2 || prev && (r.t <= prev.t || r.d < prev.d)) {
      if (part.length >= 2) segments.push(part);
      part = [];
    }
    if (valid2) part.push(r);
  }
  if (part.length !== recs.length) {
    if (part.length >= 2) segments.push(part);
    return segments.flatMap((segment) => registeredRuns(segment, course)).map((r, i) => ({ ...r, run: i + 1 }));
  }
  return registeredRuns(recs, course);
}
function registeredRuns(recs, course) {
  const a = { lat: course.p1_lat, lon: course.p1_lon }, b = { lat: course.p2_lat, lon: course.p2_lon }, c = { lat: course.p3_lat, lon: course.p3_lon };
  if ([a, b, c].some((p) => !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180)) return [];
  const separation = Math.min(haversine(a, b), haversine(b, c), haversine(a, c));
  if (separation < 20 || !Number.isFinite(course.detection_radius_m) || course.detection_radius_m < 5 || course.detection_radius_m > 100) return [];
  const radius = Math.min(course.detection_radius_m, separation / 3);
  const speed = (t) => {
    const x = sample(recs, t - 1), y = sample(recs, t + 1);
    return x && y ? (y.d - x.d) / 2 : null;
  };
  const passes = findPasses(recs, { p1: a, p2: b, p3: c, radius_m: radius });
  const runs = passes.filter(({ c: [x, y, z] }) => !recs.some((r) => r.t > y.t && r.t < z.t && haversine(r, a) < radius) && !recs.some((r, i) => i > 0 && r.t > x.t && recs[i - 1].t < z.t && (r.t - recs[i - 1].t > 10 || r.d - recs[i - 1].d > 35 * (r.t - recs[i - 1].t) || haversine(r, recs[i - 1]) > 35 * (r.t - recs[i - 1].t) + 10))).map(({ c: [x, y, z] }, i) => {
    const profile = Array.from({ length: 51 }, (_, j) => {
      const t = x.t + (z.t - x.t) * j / 50, p = sample(recs, t);
      return { elapsedS: t - x.t, distanceM: p ? j === 0 ? 0 : p.d - x.d : null, altitudeM: p?.alt ?? null, speedMps: speed(t) };
    });
    return { startedAt: fitTimeToDate(x.t).toISOString(), run: i + 1, abS: y.t - x.t, bcS: z.t - y.t, acS: z.t - x.t, abM: y.d - x.d, bcM: z.d - y.d, entryMps: speed(x.t), midMps: speed(y.t), exitMps: speed(z.t), gpsErrorM: Math.max(x.err_m, y.err_m, z.err_m), profile };
  });
  return runs;
}

// server/fit-integrity.mjs
function crc16(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? crc >>> 1 ^ 40961 : crc >>> 1;
  }
  return crc;
}
function validateFit(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 14) throw new Error("Truncated FIT");
  const h = bytes[0];
  if (h !== 12 && h !== 14) throw new Error("Unsupported FIT header");
  if (![46, 70, 73, 84].every((v2, i) => bytes[8 + i] === v2)) throw new Error("Invalid FIT signature");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = v.getUint32(4, true);
  if (n === 0 || h + n + 2 !== bytes.length) throw new Error("Invalid FIT length");
  if (h === 14 && v.getUint16(12, true) !== 0 && crc16(bytes.subarray(0, 12)) !== v.getUint16(12, true)) throw new Error("Invalid header CRC");
  if (crc16(bytes.subarray(0, -2)) !== v.getUint16(bytes.length - 2, true)) throw new Error("Invalid FIT CRC");
  return { headerBytes: h, dataBytes: n };
}

// host/courses.mjs
function courseData(input) {
  const name = typeof input?.name === "string" ? input.name.trim().normalize("NFC") : "";
  const { points, ab, bc } = input ?? {};
  if (!name || name.length > 60 || /[\x00-\x1f<>]/.test(name) || !Array.isArray(points) || points.length !== 3) return null;
  if (!points.every(
    (p) => Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180 && (p.alt == null || Number.isFinite(p.alt) && p.alt >= -500 && p.alt < 9e3)
  )) return null;
  if (haversine(points[0], points[2]) < 20 || ![ab, bc].every((v, i) => {
    const d = haversine(points[i], points[i + 1]);
    return Number.isFinite(v) && v >= 20 && v <= 2e3 && d >= 20 && d <= v * 1.25 && v <= d * 1.6;
  })) return null;
  return {
    name,
    ab,
    bc,
    points: points.map(({ lat, lon, alt }) => ({ lat, lon, alt: alt ?? null }))
  };
}
function registered({ id, created_by, definition: d }) {
  const c = {
    id,
    created_by,
    name: d.name,
    definition: d,
    is_active: true,
    detection_radius_m: 12,
    test_distance_m: d.bc,
    stabilization_distance_m: d.ab
  };
  d.points.forEach(({ lat, lon }, i) => {
    c["p" + (i + 1) + "_lat"] = lat;
    c["p" + (i + 1) + "_lon"] = lon;
  });
  return c;
}

// host/course-panel.mjs
var fmt = (n, d = 1) => n.toFixed(d).replace(".", ",");
function add(parent, tag, text = "") {
  const e = document.createElement(tag);
  e.textContent = text;
  parent.append(e);
  return e;
}
function fromFit(buffer) {
  validateFit(new Uint8Array(buffer));
  const { recs, laps } = parseFit(buffer);
  const markers = manualPresses(recs, laps);
  if (markers.length > 150) throw Error();
  const choices = [];
  for (let i = 0; i < markers.length - 2; i++) {
    const a = proposeCourses(markers.slice(i, i + 3))[0];
    if (!a) continue;
    const points = [a.p1, a.p2, a.p3].map((p) => {
      const nearest = recs.find((r) => r.t >= p.t);
      return { lat: p.lat, lon: p.lon, alt: nearest?.alt ?? null };
    });
    const d = courseData({
      name: "Ny bana",
      points,
      ab: +a.stabilization_distance_m.toFixed(2),
      bc: +a.test_distance_m.toFixed(2)
    });
    if (d) {
      choices.push({
        d,
        time: fitTimeToDate(a.p1.t).toLocaleTimeString("sv-SE")
      });
    }
  }
  return { choices, recs };
}
function draw(parent, d) {
  const { ab, bc, points: p } = d;
  add(
    parent,
    "p",
    "A\u2013B " + fmt(ab, 2) + " m  \xB7  B\u2013C " + fmt(bc, 2) + " m  \xB7  Totalt " + fmt(ab + bc, 2) + " m"
  );
  const canvas = add(parent, "canvas");
  canvas.width = 680;
  canvas.height = 420;
  canvas.style.cssText = "width:100%;display:block;border-radius:12px";
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    "Banskiss med norr upp\xE5t. A start, B mellantid, C m\xE5l."
  );
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#eef5f2";
  ctx.fillRect(0, 0, 680, 420);
  const x = p.map(
    (q) => (q.lon - p[1].lon) * 111320 * Math.cos(p[1].lat * Math.PI / 180)
  ), y = p.map((q) => (p[1].lat - q.lat) * 111320);
  const span = (v) => Math.max(...v) - Math.min(...v), mid = (v) => (Math.max(...v) + Math.min(...v)) / 2;
  const scale = Math.min(540 / span(x), 265 / span(y));
  const pts = p.map((_, i) => [340 + (x[i] - mid(x)) * scale, 205 + (y[i] - mid(y)) * scale]);
  const unit = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1e3].filter((n) => n * scale < 140).pop() || 1;
  ctx.strokeStyle = "#cdded9";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 680; i += unit * scale) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 420);
    ctx.moveTo(0, i);
    ctx.lineTo(680, i);
  }
  ctx.stroke();
  ctx.fillStyle = "#203d48";
  ctx.font = "bold 23px sans-serif";
  ctx.fillText("\u2191 N", 606, 39);
  ctx.fillRect(22, 395, unit * scale, 5);
  ctx.fillText(unit + " m", 22, 384);
  ctx.beginPath();
  for (const pt of pts) ctx.lineTo(...pt);
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#00796b";
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = "bold 26px sans-serif";
  pts.forEach(([a, b], i) => {
    ctx.beginPath();
    ctx.arc(a, b, 24, 0, Math.PI * 2);
    ctx.fillStyle = i === 1 ? "#a34818" : "#103942";
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.fillText("ABC"[i], a, b + 9);
  });
  add(
    parent,
    "small",
    "Skalenlig GPS-karta. Linjerna f\xF6rbinder markeringarna, sp\xE5ret kan sv\xE4nga."
  );
  if (p.every((q) => Number.isFinite(q.alt))) {
    const drop = p[0].alt - p[2].alt;
    add(
      parent,
      "p",
      "Uppskattad fallh\xF6jd " + fmt(drop) + " m \xB7 medellutning " + fmt(100 * drop / (ab + bc)) + " %"
    );
  }
  const details = add(parent, "details");
  add(details, "summary", "GPS-punkter och kartl\xE4nkar");
  add(
    details,
    "small",
    "N\xE4r du \xF6ppnar en l\xE4nk skickas den valda punkten till OpenStreetMap."
  );
  p.forEach(({ lat, lon }, i) => {
    const link = add(
      add(details, "p"),
      "a",
      "ABC"[i] + " \xB7 " + lat.toFixed(6) + ", " + lon.toFixed(6)
    );
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.href = "https://www.openstreetmap.org/?mlat=" + lat + "&mlon=" + lon + "#map=17/" + lat + "/" + lon;
  });
}
function coursePanel(root, courses, save, done, lookup) {
  add(root, "h2", "Testbackar");
  add(
    root,
    "p",
    "V\xE4lj datum under Glidtest och tryck p\xE5 Hitta glidtester. Minst tv\xE5 passager genom A, B och C i r\xE4tt riktning kr\xE4vs. P\xE5 sparade banor beh\xF6vs inga nya LAP-tryck."
  );
  const list = add(root, "div");
  function card(c) {
    const box = add(list, "article");
    add(box, "h3", c.name);
    if (c.definition) draw(box, c.definition);
    else add(box, "small", "Tidigare registrerad bana");
  }
  courses.forEach(card);
  const editor = add(root, "details");
  add(editor, "summary", "Skapa ny testbacke");
  add(
    editor,
    "p",
    "Starta Garmin med GPS och st\xE4ng av Auto Lap. Tryck LAP vid A, B och C p\xE5 ett referens\xE5k. \xC5k samma v\xE4g minst tv\xE5 g\xE5nger. Synka Garmin och v\xE4lj datum."
  );
  const date = add(add(editor, "label", "Datum f\xF6r referens\xE5k"), "input");
  date.type = "date";
  date.value = (/* @__PURE__ */ new Date()).toLocaleDateString("sv-SE");
  const find = add(editor, "button", "H\xE4mta fr\xE5n Garmin"), activities = add(editor, "div");
  add(
    editor,
    "small",
    "Alternativt kan du exportera originalet i Garmin Connect och packa upp ZIP-filen. FIT-filen l\xE4ses lokalt. Bara namn, delstr\xE4ckor och tre GPS-punkter med h\xF6jd sparas n\xE4r du godk\xE4nner."
  );
  const file = add(
    add(editor, "label", "V\xE4lj Garmin-original (.fit)"),
    "input"
  );
  file.type = "file";
  file.accept = ".fit";
  const area = add(editor, "div"), msg = add(editor, "p");
  msg.role = "status";
  let generation = 0;
  date.onchange = () => {
    generation++;
    activities.replaceChildren();
    area.replaceChildren();
    msg.textContent = "";
  };
  async function request(activityId) {
    if (!date.value) return;
    const token = ++generation;
    area.replaceChildren();
    file.value = "";
    msg.textContent = "H\xE4mtar Garmin-aktivitet\u2026";
    if (!activityId) activities.replaceChildren();
    try {
      const data = await lookup({ date: date.value, activityId });
      if (generation !== token) return;
      if (!activityId) {
        msg.textContent = data.activities.length ? "V\xE4lj passets starttid." : "Inget synkat skidpass p\xE5 datumet.";
        for (const a of data.activities) {
          const btn = add(
            activities,
            "button",
            "L\xE4s LAP \xB7 " + a.startLocal.slice(11)
          );
          btn.onclick = () => request(a.activityId);
        }
      } else if (data.choices.length) show(data.choices);
      else {
        msg.textContent = "Ingen tydlig A\u2013B\u2013C-markering. Prova originalfilen nedan.";
      }
    } catch {
      if (generation === token) {
        msg.textContent = "Kunde inte h\xE4mta passet. Prova originalfilen.";
      }
    }
  }
  find.onclick = () => request();
  file.onchange = async () => {
    const token = ++generation;
    area.replaceChildren();
    msg.textContent = "";
    const f = file.files[0];
    if (!f) return;
    try {
      if (f.size > 8388608) throw Error();
      const buffer = await f.arrayBuffer();
      if (token !== generation) return;
      const { choices, recs } = fromFit(buffer);
      if (!choices.length) {
        msg.textContent = "Hittade inte tre anv\xE4ndbara LAP-tryck. Kontrollera GPS, riktning och avst\xE5nd (minst 20 m).";
        return;
      }
      show(choices, recs);
    } catch {
      msg.textContent = "Kontrollera att det \xE4r en uppackad FIT-fil med GPS, h\xF6gst 8 MB.";
    }
  };
  function show(choices, recs) {
    const select = add(
      add(area, "label", "Referens\xE5k \xB7 lokal tid p\xE5 enheten"),
      "select"
    );
    choices.forEach(
      ({ time: time2, d }, i) => select.add(
        new Option(time2 + " \xB7 " + fmt(d.ab) + " + " + fmt(d.bc) + " m", i)
      )
    );
    const name = add(add(area, "label", "Banans namn"), "input");
    name.maxLength = 60;
    const box = add(area, "div");
    function render() {
      box.replaceChildren();
      msg.textContent = "";
      const d = choices[select.selectedIndex].d;
      draw(box, d);
      const runs = choices[select.selectedIndex].runs ?? analyzeRegisteredCourse(
        recs,
        registered({ definition: d })
      );
      add(
        box,
        "p",
        runs.length + " GPS-passager i aktiviteten \xB7 tider A\u2013C (s): " + runs.slice(0, 30).map((r) => fmt(r.acS)).join(", ")
      );
      if (!runs.length) {
        add(box, "p", "Ingen komplett passage. Kontrollera markeringarna.");
        return;
      }
      const ok = add(
        add(box, "label", "Jag har kontrollerat A, B, C och \xE5kriktningen"),
        "input"
      );
      ok.type = "checkbox";
      const btn = add(box, "button", "Spara testbacke");
      btn.onclick = async () => {
        const data = courseData({ ...d, name: name.value });
        if (!data || !ok.checked) {
          msg.textContent = "Ange ett giltigt namn och bekr\xE4fta punkterna.";
          return;
        }
        btn.disabled = find.disabled = date.disabled = file.disabled = select.disabled = true;
        activities.replaceChildren();
        try {
          const result = await save(data);
          if (result.problem) {
            msg.textContent = result.problem === "duplicate" ? "Namnet eller banan finns redan." : "Gr\xE4nsen \xE4r 12 aktiva banor.";
            return;
          }
          if (!result.created) throw Error();
          card(result.created);
          done(result.created);
          area.replaceChildren();
          file.value = "";
          msg.textContent = "Banan \xE4r sparad. \xD6ppna Glidtest och s\xF6k p\xE5 \xE5kdatumet f\xF6r att granska och spara \xE5ken.";
        } catch {
          msg.textContent = "Kunde inte bekr\xE4fta sparandet. Kontrollera banlistan efter omladdning.";
        } finally {
          btn.disabled = find.disabled = date.disabled = file.disabled = select.disabled = false;
        }
      };
    }
    select.onchange = render;
    render();
  }
}

// preview/fit-history.mjs
function fitHistory(s) {
  if (!s.legacy || !s.test_results?.length) return s;
  const rows = s.test_results;
  const first = rows.find((r) => r.ordinal === 1)?.gps?.fit;
  const n = first?.normalization;
  if (!first?.courseId || n?.model?.version !== "abc-physics-v1" || !(n.referenceEntryMps > 0) || !n.result || new Set(rows.map((r) => r.ordinal)).size !== rows.length || !rows.every(
    (r) => r.gps?.fit?.courseId === first.courseId && r.gps.fit.profile?.length === 51 && r.gps.abS > 0 && r.gps.bcS > 0 && Number.isFinite(r.gps.offset) && Number.isFinite(Date.parse(r.started))
  )) return s;
  const starts = {};
  const results = rows.map((r) => {
    const g = r.gps, f = g.fit;
    const start = new Date(Date.parse(r.started) + g.offset * 1e3).toISOString();
    starts[r.ordinal] = start;
    return {
      ...r,
      test_order: r.ordinal,
      startedAt: start,
      elapsed_seconds: g.abS + g.bcS,
      entry_speed_kmh: f.profile[0].speedMps * 3.6,
      valid_for_comparison: r.valid_for_comparison && !f.reason && n.result[r.ordinal] > 0,
      exclusion_reason: f.reason,
      preparation_snapshot: {}
    };
  });
  const last = results.at(-1), weather = n.hours?.[0]?.weather;
  return {
    ...s,
    legacy: false,
    archivedFit: true,
    course_id: first.courseId,
    normalization_snapshot: {
      ...n,
      starts,
      autoStart: results[0].startedAt,
      autoEnd: new Date(
        Date.parse(last.startedAt) + last.elapsed_seconds * 1e3
      ).toISOString(),
      timingSource: "Garmin FIT \xB7 interpolerade GPS-passager",
      weather,
      temperatureSource: "manual"
    },
    test_results: results
  };
}
function archivedProfiles(s) {
  return s.test_results.map((r) => ({
    run: r.test_order,
    ski_pair_id: r.ski_pair_id,
    abM: r.gps.abM,
    bcM: r.gps.bcM,
    profile: r.gps.fit.profile
  }));
}

// preview/glide-index.mjs
function glideIndex(run) {
  const { abM, bcM, abS, bcS } = run;
  if (![abM, bcM, abS, bcS].every((x) => Number.isFinite(x) && x > 0)) return null;
  return 100 * (bcM / bcS) / (abM / abS);
}

// preview/curves.mjs
var palette = ["#006858", "#b14412", "#524cc2", "#ae2375", "#16649e"];
var pairColor = (pairs, id) => palette[Math.max(
  0,
  pairs.findIndex(([key2]) => key2 === id)
) % palette.length];
var fmt2 = (value, digits = 1) => value == null || value === "" || !Number.isFinite(Number(value)) ? "\u2013" : Number(value).toLocaleString("sv-SE", {
  minimumFractionDigits: digits,
  maximumFractionDigits: digits
});
function curvePath(profile, px, py) {
  let previous = null;
  return profile.map((p) => {
    if (!p || !Number.isFinite(p.distanceM) || !Number.isFinite(p.speedMps) || p.distanceM < 0 || p.speedMps < 0) {
      previous = null;
      return "";
    }
    const cmd = previous !== null && p.distanceM >= previous ? "L" : "M";
    previous = p.distanceM;
    return cmd + px(p.distanceM) + " " + py(p.speedMps * 3.6);
  }).join(" ");
}
function overlay(parent, runs, choices, pairs) {
  const colors = palette;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 320 180");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    "\xD6verlagrade hastighetskurvor fr\xE5n A via B till C"
  );
  svg.style.height = "auto";
  const add4 = (tag, attrs, text = "") => {
    const n = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.textContent = text;
    svg.append(n);
    return n;
  };
  const samples = runs.flatMap((r) => r.profile ?? []);
  const speeds = samples.map((p) => p?.speedMps).filter(Number.isFinite).map((v) => 3.6 * v);
  const lo = Math.max(0, Math.floor(Math.min(...speeds)) - 1), hi = Math.ceil(Math.max(...speeds)) + 1;
  if (!speeds.length) {
    parent.append("Hastighetsprofil saknas");
    return () => {
    };
  }
  const median2 = (values) => values.filter(Number.isFinite).sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const end = Math.max(
    1,
    ...samples.map((p) => p?.distanceM).filter(Number.isFinite),
    ...runs.map((r) => r.abM + r.bcM).filter(Number.isFinite)
  );
  const px = (d) => 35 + 268 * d / end, py = (v) => 140 - 110 * (v - lo) / (hi - lo);
  for (const v of [lo, (hi + lo) / 2, hi]) {
    add4("line", { x1: 35, x2: 303, y1: py(v), y2: py(v), stroke: "#c2d3dd" });
    add4(
      "text",
      { x: 30, y: py(v) + 4, "text-anchor": "end", "font-size": 13 },
      fmt2(v)
    );
  }
  add4("text", { x: 1, y: 14, "font-size": 13 }, "km/h");
  for (const [label, d] of [
    ["A", 0],
    ["B", median2(runs.map((r) => r.abM))],
    ["C", median2(runs.map((r) => r.abM + r.bcM))]
  ]) {
    if (!Number.isFinite(d)) continue;
    add4("line", {
      x1: px(d),
      x2: px(d),
      y1: 21,
      y2: 142,
      stroke: "#637d8b",
      "stroke-dasharray": "3 3"
    });
    add4(
      "text",
      {
        x: px(d),
        y: 15,
        "text-anchor": "middle",
        "font-weight": "bold",
        "font-size": 13
      },
      label
    );
    add4(
      "text",
      { x: px(d), y: 158, "text-anchor": "middle", "font-size": 13 },
      fmt2(d, 0) + " m"
    );
  }
  const controls = document.createElement("div"), legend = document.createElement("div"), read = document.createElement("output"), slider = document.createElement("input"), full = document.createElement("button");
  slider.type = "range";
  slider.min = 0;
  slider.max = end;
  slider.step = "any";
  slider.value = end / 2;
  slider.style.width = "100%";
  slider.setAttribute("aria-label", "Avst\xE5nd i meter");
  full.type = "button";
  full.textContent = "Helsk\xE4rm";
  const dialog = document.createElement("dialog"), box = document.createElement("div");
  dialog.style.cssText = "width:100%;height:100dvh;max-width:none;max-height:none;box-sizing:border-box;margin:0;padding:16px;overflow:auto";
  parent.append(box, dialog);
  box.append(controls, legend, svg, slider, read);
  controls.append(full);
  dialog.onclose = () => {
    parent.insertBefore(box, dialog);
    full.textContent = "Helsk\xE4rm";
  };
  full.onclick = () => {
    if (dialog.open) return dialog.close();
    dialog.append(box);
    dialog.showModal();
    full.textContent = "St\xE4ng helsk\xE4rm";
  };
  function check(container, title, on = false) {
    const l = document.createElement("label"), c = document.createElement("input");
    c.type = "checkbox";
    c.checked = on;
    l.style.cssText = "display:inline-flex;align-items:center;margin-right:12px;min-height:44px";
    l.append(c, title);
    container.append(l);
    return c;
  }
  const single = check(controls, "Enskilda \xE5k"), spread = check(controls, "\xB11 SD");
  let groups = [];
  const draw2 = () => {
    svg.querySelectorAll("path,.cursor").forEach((e) => e.remove());
    const d = +slider.value;
    read.replaceChildren(fmt2(d) + " m");
    for (const g of groups.filter((g2) => g2.toggle.checked)) {
      let path = function(profile, width, opacity) {
        add4("path", {
          d: curvePath(profile, px, py),
          stroke: g.color,
          fill: "none",
          "stroke-width": width,
          opacity
        });
      };
      const at = (x) => curveStats(g.profiles, x);
      const points = g.grid.map((distanceM) => ({
        distanceM,
        ...at(distanceM)
      }));
      if (single.checked) for (const p of g.profiles) path(p, 1, 0.48);
      if (spread.checked)
        for (const sign of [-1, 1])
          path(
            points.map((p) => ({
              ...p,
              speedMps: p.sd == null ? null : p.speedMps + sign * p.sd
            })),
            1,
            0.65
          );
      path(points, 2.6, 1);
      const v = at(d), line = document.createElement("div");
      line.style.color = g.color;
      line.textContent = g.name + " \xB7 " + fmt2(v.speedMps == null ? null : v.speedMps * 3.6) + " km/h \xB7 n=" + v.n + (spread.checked ? " \xB7 SD " + fmt2(v.sd == null ? null : v.sd * 3.6) : "");
      read.append(line);
    }
    add4("line", {
      class: "cursor",
      x1: px(d),
      x2: px(d),
      y1: 22,
      y2: 140,
      stroke: "#222"
    });
  };
  const update = () => {
    legend.replaceChildren();
    const byId = /* @__PURE__ */ new Map();
    choices.forEach((c, i) => {
      const j = pairs.findIndex(([id]) => id === c.value), key2 = j < 0 ? "run" + i : "pair" + j;
      if (!byId.has(key2)) {
        const name = pairs[j]?.[1] ?? "\xC5k " + runs[i].run, color = colors[(j < 0 ? i : j) % colors.length], toggle = check(legend, name, true);
        toggle.parentElement.style.color = color;
        toggle.onchange = draw2;
        byId.set(key2, { name, color, toggle, profiles: [] });
      }
      byId.get(key2).profiles.push(runs[i].profile ?? []);
    });
    groups = [...byId.values()];
    for (const g of groups) {
      const x = [
        ...new Set(
          g.profiles.flat().map((p) => p?.distanceM).filter(Number.isFinite)
        )
      ].sort((a, b) => a - b);
      g.grid = x.flatMap((v, i) => i ? [(v + x[i - 1]) / 2, v] : [v]);
    }
    draw2();
  };
  single.onchange = spread.onchange = draw2;
  slider.oninput = () => {
    const cursor = svg.querySelector(".cursor");
    for (const a of ["x1", "x2"]) cursor.setAttribute(a, px(+slider.value));
    const d = +slider.value;
    read.firstChild.textContent = fmt2(d) + " m";
    groups.filter((g) => g.toggle.checked).forEach((g, i) => {
      const v = curveStats(g.profiles, d);
      read.children[i].textContent = g.name + " \xB7 " + fmt2(v.speedMps == null ? null : v.speedMps * 3.6) + " km/h \xB7 n=" + v.n + (spread.checked ? " \xB7 SD " + fmt2(v.sd == null ? null : v.sd * 3.6) : "");
    });
  };
  svg.onclick = (e) => {
    slider.value = end * ((e.clientX - svg.getBoundingClientRect().left) * 320 / svg.getBoundingClientRect().width - 35) / 268;
    slider.oninput();
  };
  choices.forEach((e) => e.addEventListener?.("change", update));
  update();
  return update;
}
function interpolate(profile, d) {
  let a;
  for (const b of profile) {
    if (!Number.isFinite(b?.distanceM) || !Number.isFinite(b.speedMps) || b.speedMps < 0) {
      a = null;
      continue;
    }
    if (b.distanceM === d) return b.speedMps;
    if (a && a.distanceM < d && d < b.distanceM)
      return a.speedMps + (b.speedMps - a.speedMps) * (d - a.distanceM) / (b.distanceM - a.distanceM);
    a = b;
  }
  return null;
}
function curveStats(profiles, d) {
  const values = profiles.map((p) => interpolate(p, d)).filter(Number.isFinite), n = values.length, speedMps = n ? values.reduce((a, b) => a + b, 0) / n : null;
  return {
    n,
    speedMps,
    sd: n > 1 ? Math.sqrt(
      values.reduce((a, b) => a + (b - speedMps) ** 2, 0) / (n - 1)
    ) : null
  };
}

// preview/legacy-index.mjs
function aligned(s) {
  const first = s.test_results[0]?.gps;
  return first?.version === 1 && s.test_results.every(
    ({ gps }) => gps?.version === 1 && gps.abM === first.abM && gps.bcM === first.bcM && Number.isFinite(gps.offset) && glideIndex(gps) !== null
  );
}
function sectionGroups(s, ref) {
  const groups = /* @__PURE__ */ new Map();
  const athletes = new Set(s.test_results.map((r) => r.athlete_id));
  const useGPS = aligned(s);
  for (const original of s.test_results) {
    const r = useGPS ? {
      ...original,
      abS: original.gps.abS,
      bcS: original.gps.bcS,
      manual: original
    } : original;
    const key2 = r.ski_pair_id;
    if (!groups.has(key2)) groups.set(key2, { key: key2, runs: [], values: [] });
    const group = groups.get(key2);
    const gi = glideIndex(
      useGPS ? original.gps : { ...r, abM: s.ab, bcM: s.bc }
    );
    group.runs.push({ ...r, gi });
    if ((useGPS || !s.test_results.some((x) => x.gps)) && gi !== null && Number.isFinite(gi) && r.valid_for_comparison === true) {
      group.values.push(gi);
    }
  }
  for (const g of groups.values()) {
    const v = g.values;
    g.mean = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    g.noisy = v.length >= 3 && Math.max(...v) - Math.min(...v) > 0.1 * g.mean;
    g.repeat = !!g.key && v.length >= 3 && athletes.size === 1 && !!s.test_results[0].athlete_id;
  }
  const base = groups.get(ref);
  for (const g of groups.values()) {
    g.relative = g.repeat && base?.repeat ? 100 * g.mean / base.mean : null;
    g.usable = g.relative !== null && !g.noisy && !base.noisy;
  }
  return [...groups.values()];
}
function commonReference(history, selected) {
  const sessions = history.filter((s) => s.legacy);
  if (!sessions.length) return selected;
  const common = sectionGroups(sessions[0], null).filter(
    (g) => sessions.every(
      (s) => s.discipline === sessions[0].discipline && s.test_results[0]?.athlete_id === sessions[0].test_results[0]?.athlete_id && sectionGroups(s, g.key).some((x) => x.key === g.key && x.usable)
    )
  );
  return common.find((x) => x.key === selected)?.key ?? common[0]?.key ?? selected;
}
function add2(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function sectionView(root, s, ref, name, filter = null) {
  const when = new Date(s.tested_at).toLocaleString("sv-SE", {
    timeZone: "Europe/Stockholm",
    dateStyle: "short",
    timeStyle: "short"
  });
  const label = {
    dry: "torr",
    moist: "fuktig",
    wet: "v\xE5t",
    firm: "fast",
    soft: "mjukt",
    coarse: "grovkornig",
    transformed: "omvandlad",
    artificial: "konstsn\xF6",
    natural: "natursn\xF6"
  };
  const gps = aligned(s) ? s.test_results[0].gps : null;
  const ab = gps?.abM ?? s.ab, bc = gps?.bcM ?? s.bc;
  const w = s.area_weather;
  add2(
    root,
    "p",
    "Registrerat pass " + when + " svensk tid \xB7 " + fmt2(ab, 2) + " + " + fmt2(bc, 2) + " m \xB7 " + [s.snow_moisture, s.snow_condition, s.snow_type].map(
      (x) => label[x] ?? "\u2013"
    ).join(" ") + " \xB7 " + (label[s.track_condition] ?? "\u2013") + " sp\xE5r \xB7 sn\xF6 " + fmt2(s.snow_temp_c) + " \xB0C"
  );
  const fit = s.test_results.find((r) => r.started && r.speeds?.length);
  const local2 = (t) => new Date(t).toLocaleTimeString("sv-SE", { timeZone: "Europe/Stockholm" });
  if (w) {
    add2(
      root,
      "small",
      (fit ? "Open-Meteo \xB7 uppskattning vid testbanan kl. " + String(
        Math.round(
          Number(local2(fit.started).slice(0, 2)) + Number(local2(fit.started).slice(3, 5)) / 60
        )
      ).padStart(2, "0") : "Open-Meteo \xB7 uppskattning f\xF6r t\xE4torten kl. " + when.slice(-5, -3)) + ".00 \xB7 " + fmt2(w.air) + " \xB0C \xB7 " + fmt2(w.humidity, 0) + " % luftfuktighet \xB7 " + fmt2(w.wind) + " m/s \xB7 " + fmt2(w.rain) + " mm nederb\xF6rd."
    );
  }
  add2(
    root,
    "p",
    "Delindex = 100 \xD7 medelfart B\u2013C / medelfart A\u2013B. Relativt index har " + name(ref) + " som 100 i varje pass. H\xF6gre \xE4r b\xE4ttre. J\xE4mf\xF6r inte r\xE5tider mellan banor."
  );
  for (const g of sectionGroups(s, ref)) {
    if (filter && !filter.has(g.key)) continue;
    const box = add2(root, "details", "");
    add2(
      box,
      "summary",
      name(g.key) + " \xB7 " + g.runs.length + " \xE5k \xB7 delindex " + fmt2(g.mean, 2) + " \xB7 relativt " + fmt2(g.relative, 2) + (g.noisy ? " \xB7 stor spridning" : "")
    );
    if (g.relative === null) {
      add2(
        box,
        "small",
        "Kr\xE4ver minst tre giltiga \xE5k per par och referens med samma \xE5kare."
      );
    }
    for (const r of g.runs) {
      const line = add2(
        box,
        "p",
        fmt2(r.abS, 2) + " s + " + fmt2(r.bcS, 2) + " s \xB7 delindex " + fmt2(r.gi, 2) + (r.valid_for_comparison ? "" : " \xB7 undantaget")
      );
      if (r.manual) {
        add2(line, "br", "");
        line.append(
          "Manuellt original: " + fmt2(r.manual.abS, 2) + " + " + fmt2(r.manual.bcS, 2) + " s"
        );
      }
      if (r.started && r.speeds?.length > 1 && r.speeds.every(Number.isFinite)) {
        add2(line, "br", "");
        line.append(
          "\xC5k " + r.ordinal + " \xB7 ca " + local2(r.started) + " \xB7 topp " + fmt2(Math.max(...r.speeds), 1) + " km/h"
        );
        const graph = add2(line, "canvas", "");
        graph.width = 400;
        graph.height = 96;
        graph.style.cssText = "display:block;width:100%;max-width:400px";
        graph.setAttribute("role", "img");
        graph.setAttribute(
          "aria-label",
          "Fart i km/h per sekund: " + r.speeds.join(", ")
        );
        const ctx = graph.getContext("2d");
        ctx.font = "13px sans-serif";
        ctx.fillStyle = "#456";
        for (const y of [10, 20, 30, 40]) {
          ctx.fillText(String(y), 0, 94 - 2 * y);
          ctx.fillRect(22, 90 - 2 * y, 377, 0.5);
        }
        ctx.strokeStyle = "#00766c";
        ctx.lineWidth = 3;
        r.speeds.forEach(
          (v, i) => ctx.lineTo(23 + i * 374 / (r.speeds.length - 1), 90 - 2 * v)
        );
        ctx.stroke();
        if (r.manual) {
          const b = 23 + (r.gps.offset + r.abS) * 374 / (r.speeds.length - 1);
          ctx.fillStyle = "#a4470c";
          ctx.fillRect(b, 14, 2, 76);
          ctx.fillText("B", b - 4, 12);
        }
        line.append("0\u2013" + (r.speeds.length - 1) + " s fr\xE5n uppskattad start");
      }
      if (r.gi === null) continue;
      for (const [section, speed] of [["A\u2013B", 3.6 * ab / r.abS], [
        "B\u2013C",
        3.6 * bc / r.bcS
      ]]) {
        add2(line, "br", "");
        const bar = add2(line, "meter", "");
        bar.min = 0;
        bar.max = Math.max(50, speed);
        bar.value = speed;
        bar.setAttribute("aria-label", section + " medelfart");
        line.append(" " + section + " " + fmt2(speed, 1) + " km/h");
      }
    }
  }
  add2(
    root,
    "small",
    gps ? "Garmin FIT \xB7 Gemensamma GPS-markeringar. B \xE4r uppskattad mellan varv 8 och 9. Delindex bygger p\xE5 interpolerade tider. Kurvan visar fart fr\xE5n distans \xF6ver tv\xE5 sekunder." : fit ? "Garmin FIT \xB7 kopplat enligt registreringsordning. Fart fr\xE5n distans \xF6ver tv\xE5 sekunder. Delindex bygger p\xE5 manuella tider." : "Garmin \xB7 registreringsordning. Delmedelfarter, ingen uppm\xE4tt hastighetskurva. FIT, \xE5ktider p\xE5 klockan och preparering saknas."
  );
}

// preview/analysis.mjs
function summarize(runs) {
  const groups = /* @__PURE__ */ new Map(), ids = /* @__PURE__ */ new Set();
  for (const r of runs) {
    if (!r.id || ids.has(r.id)) throw new Error("Missing or duplicate run ID");
    ids.add(r.id);
    if (!r.skiId || r.excluded || !Number.isFinite(r.normalizedSeconds) || r.normalizedSeconds <= 0) continue;
    if (!r.courseId || !r.modelVersion || !Number.isFinite(r.referenceEntryMps) || r.referenceEntryMps <= 0) throw new Error("Missing comparison context");
    const context = JSON.stringify([r.courseId, r.modelVersion, r.referenceEntryMps]);
    const key2 = JSON.stringify([context, r.skiId]);
    if (!groups.has(key2)) groups.set(key2, { context, skiId: r.skiId, values: [] });
    groups.get(key2).values.push(r.normalizedSeconds);
  }
  return [...groups.values()].map(({ context, skiId, values }) => {
    const a = values.sort((x, y) => x - y), n = a.length, mean = a.reduce((s, x) => s + x, 0) / n;
    return { context, skiId, n, mean, median: (a[Math.floor((n - 1) / 2)] + a[Math.floor(n / 2)]) / 2, sd: n > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : null, min: a[0], max: a[n - 1] };
  });
}

// preview/recommendation.mjs
function recommend(runs) {
  const groups = summarize(runs);
  if (new Set(groups.map((g) => g.context)).size !== 1) return { status: "not_comparable", groups };
  const ranked = groups.map((g) => {
    const rr = runs.filter((r) => r.skiId === g.skiId && !r.excluded && Number.isFinite(r.normalizedSeconds) && r.normalizedSeconds > 0);
    const avg2 = (xs) => xs.length ? xs.reduce((a2, b2) => a2 + b2, 0) / xs.length : null;
    return { ...g, entryKmh: avg2(rr.map((r) => r.samples?.[0]?.speedKmh).filter(Number.isFinite)), exitKmh: avg2(rr.map((r) => r.samples?.at(-1)?.speedKmh).filter(Number.isFinite)) };
  }).sort((a2, b2) => a2.mean - b2.mean);
  if (ranked.length < 2 || ranked.some((g) => g.n < 3)) return { status: "insufficient", groups: ranked };
  const [a, b] = ranked;
  const gap = b.mean - a.mean;
  const noise = Math.sqrt(a.sd ** 2 / a.n + b.sd ** 2 / b.n);
  return { status: gap > 2 * noise && gap > 0 ? "provisional" : "uncertain", candidate: a.skiId, gap, groups: ranked };
}

// preview/session-comparison.mjs
function compareSessions(sessions) {
  const ids = /* @__PURE__ */ new Set(), results = [];
  for (const s of sessions) {
    if (!s.id || ids.has(s.id)) throw new Error("Duplicate or missing session ID");
    ids.add(s.id);
    const c = s.conditions ?? {};
    const conditions = { airC: Number.isFinite(c.airC) ? c.airC : null, snowC: Number.isFinite(c.snowC) ? c.snowC : null, snow: typeof c.snow === "string" && c.snow.trim() ? c.snow : null };
    const result = recommend(s.runs);
    results.push({ id: s.id, conditions, status: result.status, candidate: result.status === "provisional" ? result.candidate : null, groups: result.groups.map((g) => ({ ...g, setup: s.setups?.[g.skiId] ?? null })) });
  }
  return results;
}

// preview/reference-history.mjs
function referenceHistory(sessions, referenceSkiId = null) {
  const results = compareSessions(sessions);
  return results.map((s) => {
    const ref = s.groups.find((g) => g.skiId === referenceSkiId);
    const usable = ref && ref.n >= 3 && ref.mean > 0;
    return { ...s, referenceSkiId, referenceStatus: !referenceSkiId ? "not_selected" : usable ? "available" : "unavailable", groups: s.groups.map((g) => ({ ...g, relativePercent: usable && g.n >= 3 && g.context === ref.context ? 100 * (g.mean / ref.mean - 1) : null })) };
  });
}

// preview/season.mjs
function comparison(d, ref) {
  const n = d.normalization;
  const variants = /* @__PURE__ */ new Map();
  for (const { row, preparation: p } of d.results) {
    const id = row.ski_pair_id;
    if (!variants.has(id)) variants.set(id, /* @__PURE__ */ new Set());
    variants.get(id).add(JSON.stringify([p?.wax, p?.grind, p?.structure]));
  }
  const runs = d.results.map(({ row: r }) => ({
    id: r.test_order,
    skiId: r.ski_pair_id,
    courseId: d.source.courseId,
    normalizedSeconds: n?.result[r.test_order],
    excluded: variants.get(r.ski_pair_id).size !== 1 || r.valid_for_comparison !== true,
    modelVersion: n?.model.version,
    referenceEntryMps: n?.referenceEntryMps
  }));
  return referenceHistory([{ id: "session", runs }], ref)[0].groups;
}
function rank(history, ref, available, target, prep) {
  const key2 = (d) => JSON.stringify([
    d.source.courseId,
    String(d.source.activityId ?? d.id ?? d.session.tested_at ?? "").replace(
      /^0+(?=\d)/,
      ""
    )
  ]);
  const counts = /* @__PURE__ */ new Map();
  for (const d of history) counts.set(key2(d), (counts.get(key2(d)) ?? 0) + 1);
  const scores = [];
  if ([target.snowType, target.moisture, target.hardness, target.quality].some(
    (v) => !v || v === "unknown"
  ))
    return scores;
  for (const ski of new Set(available)) {
    const values = [];
    for (const d of history) {
      if (counts.get(key2(d)) !== 1) continue;
      const s = d.session;
      if (!Number.isFinite(target.airTempC) || !Number.isFinite(s.air_temp_c) || s.air_temp_c < 0 !== target.airTempC < 0 || Math.abs(s.air_temp_c - target.airTempC) > (Math.abs(target.airTempC) <= 2 ? 1 : 3) || s.snow_type !== target.snowType || s.snow_moisture !== target.moisture || s.track_condition !== target.hardness || d.trackQuality !== target.quality)
        continue;
      const groups = comparison(d, ref), g = groups.find((x) => x.skiId === ski), r = groups.find((x) => x.skiId === ref);
      if (g?.relativePercent == null) continue;
      const matches = (id) => {
        const p = d.results.find((x) => x.row.ski_pair_id === id)?.preparation;
        return ["wax", "grind", "structure"].every(
          (k) => typeof p?.[k] === "string" && p[k].trim() && p[k] === prep[id]?.[k]
        );
      };
      if (!matches(ski) || !matches(ref)) continue;
      const se = ski === ref ? 0 : 100 * Math.hypot(
        g.sd / Math.sqrt(g.n) / r.mean,
        g.mean * r.sd / Math.sqrt(r.n) / r.mean ** 2
      );
      values.push({ delta: g.relativePercent, se });
    }
    const n = values.length;
    if (!n) continue;
    const mean = values.reduce((a, x) => a + x.delta, 0) / n;
    const within = Math.hypot(...values.map((x) => x.se)) / n;
    const between = n > 1 ? Math.sqrt(
      values.reduce((a, x) => a + (x.delta - mean) ** 2, 0) / (n * (n - 1))
    ) : 0;
    scores.push({ ski, n, mean, se: Math.max(within, between) });
  }
  return scores.sort((a, b) => a.mean - b.mean);
}
function glide22(g, r) {
  if (!r || !g || !r.skiId || !r.context || g.context !== r.context || ![r, g].every(
    (x) => x.n >= 3 && Number.isFinite(x.mean) && x.mean > 0 && Number.isFinite(x.sd) && x.sd >= 0
  ))
    return null;
  return {
    version: "GI22.0",
    index: 100 * (2 - g.mean / r.mean),
    se: g.skiId === r.skiId ? 0 : 100 * Math.hypot(
      g.sd / Math.sqrt(g.n) / r.mean,
      g.mean * r.sd / Math.sqrt(r.n) / r.mean ** 2
    )
  };
}
function trend(rows, n) {
  const data = rows.filter((r) => r.valid_for_comparison === true).map((r) => ({
    order: r.test_order,
    v: r.entry_speed_kmh,
    t: r.elapsed_seconds,
    y: n?.result?.[r.test_order]
  })).filter((r) => [r.t, r.y].every((x) => Number.isFinite(x) && x > 0)).sort((a, b) => a.order - b.order);
  const avg2 = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  function stats(key2) {
    const xs = data.map((r) => r[key2]), mean = avg2(xs), m = Math.floor(xs.length / 2), paired = data.filter((r) => Number.isFinite(r.v) && r.v > 0), speed = avg2(paired.map((r) => r.v)), time2 = avg2(paired.map((r) => r[key2]));
    const u = paired.map((r) => r.v - speed), v = paired.map((r) => r[key2] - time2), den = Math.hypot(...u) * Math.hypot(...v);
    return {
      mean,
      sd: xs.length > 1 ? Math.hypot(...xs.map((x) => x - mean)) / Math.sqrt(xs.length - 1) : null,
      delta: m >= 2 ? avg2(xs.slice(-m)) - avg2(xs.slice(0, m)) : null,
      r: paired.length >= 3 && den ? u.reduce((s, x, i) => s + x * v[i], 0) / den : null
    };
  }
  return { data, raw: stats("t"), norm: stats("y") };
}

// preview/weather.mjs
function describeWeather(w, source, zone) {
  if (!w) return "V\xE4der saknas. Ange temperatur vid behov.";
  if (w.error) return "Open-Meteo \xB7 " + w.error;
  const fmt3 = (n, u) => Number.isFinite(n) ? n.toLocaleString("sv-SE", { maximumFractionDigits: 2 }) + " " + u : "\u2013";
  const label = {
    forecast: "Prognos",
    estimated: "Uppskattat",
    synthetic: w.forecast ? "Simulerad prognos" : "Syntetiskt"
  }[w.source] ?? "Ok\xE4nt";
  const extra = {
    manual: " \xB7 manuellt angiven temperatur",
    measured: " \xB7 uppm\xE4tt temperatur enligt anv\xE4ndaren"
  }[source] ?? "";
  return label + (w.provider ? " \xB7 Open-Meteo" : "") + " \xB7 " + (zone ? new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(w.hour)) + " (" + zone + ")" : w.hour.replace("T", " ").replace("Z", " UTC")) + " \xB7 " + fmt3(w.airTempC, "\xB0C") + " \xB7 nederb\xF6rd " + fmt3(w.precipitationMm, "mm/h") + " \xB7 vind " + fmt3(w.windMps, "m/s") + " " + fmt3(w.windDegrees, "\xB0") + (w.partial ? " \xB7 ofullst\xE4ndig timme, f\xF6rs\xF6k igen" : "") + (w.stale ? " \xB7 \xE4ldre cache, os\xE4kert" : "") + extra;
}
function weatherMatch(a, b) {
  if (!a || !b || a.stale || b.stale) return "unknown";
  const wet = (x) => x.precipitationMm >= 0.2;
  if ([a, b].every((x) => Number.isFinite(x.precipitationMm)) && wet(a) !== wet(b))
    return "different";
  if ([a, b].every((x) => Number.isFinite(x.windMps)) && Math.abs(a.windMps - b.windMps) > 3)
    return "different";
  if ([a, b].some(
    (x) => !Number.isFinite(x.windMps) || !Number.isFinite(x.precipitationMm)
  ))
    return "unknown";
  return "similar";
}

// preview/insights.mjs
var add3 = (root, tag, text = "", cls = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  root.append(node);
  return node;
};
var signed = (n) => (n > 0 ? "+" : "") + fmt2(n, 2);
var avg = (a) => a.reduce((s, n) => s + n, 0) / a.length;
var snow = {
  artificial: "Konstsn\xF6",
  natural: "Natursn\xF6",
  mixed: "Blandsn\xF6",
  fresh: "Nysn\xF6",
  transformed: "Omvandlad sn\xF6"
};
var local = (d) => new Date(d).toLocaleDateString("sv-SE");
var time = (d) => new Date(d).toLocaleTimeString("sv-SE", {
  hour: "2-digit",
  minute: "2-digit"
});
function ranking(groups, ref) {
  const base = groups.find((g) => g.skiId === ref);
  return groups.map((g) => ({ ...g, score: glide22(g, base) })).filter((g) => g.score).sort((a, b) => b.score.index - a.score.index);
}
function evolution(rows, n, base) {
  const data = trend(rows, n).data.map((r) => ({
    ...r,
    gi: 100 * (2 - r.y / base.mean)
  }));
  const half = Math.floor(data.length / 2);
  const first = data.slice(0, half), last = data.slice(data.length - half);
  const change = half >= 2 ? avg(last.map((r) => r.gi)) - avg(first.map((r) => r.gi)) : null;
  return { data, first, last, change };
}
function plot(root, points, label, tick) {
  if (!points.length) {
    add3(root, "p", "Uppgifter saknas f\xF6r den h\xE4r skalan.");
    return;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 320 178");
  svg.setAttribute("class", "giPlot");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    "Glidindex efter " + label + ". H\xF6gre \xE4r b\xE4ttre."
  );
  root.append(svg);
  function draw2(tag, attrs, text) {
    const e = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    svg.append(e);
    return e;
  }
  const xs = points.map((p) => p.x), lo = Math.min(...xs), hi = Math.max(...xs);
  const span = Math.max(
    0.2,
    Math.ceil(
      Math.max(...points.map((p) => Math.abs(p.y - 100) + (p.se ?? 0))) * 10
    ) / 10
  );
  const x = (v) => lo === hi ? 174 : 58 + 232 * (v - lo) / (hi - lo), y = (v) => 78 - (v - 100) * 58 / span;
  for (const v of [100 + span, 100, 100 - span]) {
    draw2("line", {
      x1: 49,
      x2: 303,
      y1: y(v),
      y2: y(v),
      stroke: v === 100 ? "#557284" : "#ccdae1"
    });
    draw2("text", { x: 45, y: y(v) + 4, "text-anchor": "end" }, fmt2(v, 1));
  }
  const labels = lo === hi ? [lo] : [lo, hi];
  if (label === "\xC5knummer" && hi - lo >= 6) {
    labels.splice(1, 0, Math.round((lo + hi) / 2));
  }
  for (const v of labels) {
    draw2("text", { x: x(v), y: 154, "text-anchor": "middle" }, tick(v));
  }
  draw2("text", { x: 175, y: 174, "text-anchor": "middle" }, label);
  const last = /* @__PURE__ */ new Map();
  for (const p of points) {
    const prev = last.get(p.id);
    if (prev && label === "\xC5knummer") {
      draw2("line", {
        x1: x(prev.x),
        y1: y(prev.y),
        x2: x(p.x),
        y2: y(p.y),
        stroke: p.color,
        "stroke-width": 1.6,
        opacity: 0.65
      });
    }
    last.set(p.id, p);
    if (p.se) {
      draw2("line", {
        x1: x(p.x),
        x2: x(p.x),
        y1: y(p.y + p.se),
        y2: y(p.y - p.se),
        stroke: p.color,
        "stroke-width": 2
      });
    }
  }
  const caption = add3(
    root,
    "small",
    "Tryck p\xE5 en punkt f\xF6r att se v\xE4rden.",
    "pointInfo"
  );
  for (const p of points) {
    draw2("circle", {
      cx: x(p.x),
      cy: y(p.y),
      r: 4.7,
      fill: p.color,
      stroke: "white"
    });
    const dot = draw2("circle", {
      cx: x(p.x),
      cy: y(p.y),
      r: 10,
      fill: "transparent",
      tabindex: 0,
      "aria-label": p.info
    });
    dot.onclick = dot.onfocus = () => caption.textContent = p.info;
  }
}
var guide = "100 = referensskidan. 105 = 5 % kortare normaliserad glidtid. H\xF6gre \xE4r b\xE4ttre.";
function sessionView(root, groups, rows, ref, n, pairs, name) {
  const ranked = ranking(groups, ref), base = ranked.find((g) => g.skiId === ref);
  if (!base) {
    add3(
      root,
      "p",
      "V\xE4lj en referens med minst tre j\xE4mf\xF6rbara \xE5k och samma preparering genom passet."
    );
    return;
  }
  const best = ranked[0];
  const hero = add3(root, "div", "", "result");
  hero.style.borderColor = pairColor(pairs, best.skiId);
  add3(
    hero,
    "small",
    ranked.length === 1 ? "Endast referens" : fmt2(best.score.index, 2) === fmt2(ranked[1].score.index, 2) ? "Delad ledning" : "H\xF6gst glidindex"
  );
  add3(hero, "b", name(best.skiId) + " \xB7 " + fmt2(best.score.index, 2));
  add3(
    root,
    "small",
    ranked.length > 1 ? "H\xF6gre \xE4r b\xE4ttre. Skillnaden kan bero p\xE5 slumpen." : "J\xE4mf\xF6rbara par saknas."
  );
  const table = add3(root, "div", "", "ranking");
  const pts = [], legend = [];
  for (const g of ranked) {
    const { index, se } = g.score, id = g.skiId, color = pairColor(pairs, id);
    const line = add3(table, "div", "", "giRow");
    line.style.borderColor = color;
    const rank2 = ranked.findIndex(
      (r) => fmt2(r.score.index, 2) === fmt2(index, 2)
    ) + 1;
    const left = add3(line, "div");
    add3(left, "b", rank2 + ". " + name(id));
    add3(left, "small", g.n + " giltiga av " + rows.get(id).length + " \xE5k");
    const right = add3(line, "div");
    add3(right, "b", fmt2(index, 2));
    add3(
      right,
      "small",
      id === ref ? "Referens" : signed(index - 100) + " \xB7 \xB1 " + fmt2(se, 2)
    );
    const { data, first, last, change } = evolution(rows.get(id), n, base);
    for (const r of data) {
      pts.push({
        id,
        color,
        x: r.order,
        y: r.gi,
        info: name(id) + " \xB7 \xE5k " + r.order + " \xB7 GI " + fmt2(r.gi, 2) + " \xB7 " + fmt2(r.v) + " km/h in"
      });
    }
    const speed = (a) => {
      const values = a.map((r) => r.v).filter(Number.isFinite);
      return values.length ? fmt2(avg(values)) : "\u2013";
    };
    legend.push({
      id,
      color,
      text: "GI " + fmt2(avg(first.map((r) => r.gi)), 2) + " \u2192 " + fmt2(avg(last.map((r) => r.gi)), 2) + " \xB7 " + speed(first) + " \u2192 " + speed(last) + " km/h in",
      change
    });
  }
  for (const [id] of rows) {
    if (!ranked.some((g) => g.skiId === id)) {
      add3(
        root,
        "small",
        name(id) + " \xB7 index saknas. Kr\xE4ver tre giltiga \xE5k med enhetlig preparering."
      );
    }
  }
  const why = add3(root, "details");
  add3(why, "summary", "S\xE5 ber\xE4knas index och os\xE4kerhet");
  add3(
    why,
    "p",
    "100 \xD7 (2 \u2212 parets normaliserade medeltid / referensens medeltid). En procent kortare tid ger 101. Referensen \xE4r alltid 100 mot sig sj\xE4lv. SE uppskattar os\xE4kerheten i b\xE5da medeltiderna vid oberoende \xE5k. \xC4ndrat sp\xE5r ing\xE5r inte. Rangordningen visar uppm\xE4tt skillnad, ingen s\xE4ker vinnare."
  );
  add3(
    why,
    "p",
    guide + " Referens " + name(ref) + ". \xB1 visar ett standardfel."
  );
  add3(root, "h4", "Utveckling under passet");
  add3(
    root,
    "small",
    "Glidindex per giltigt \xE5k mot samma referensmedel. H\xF6gre \xE4r b\xE4ttre."
  );
  plot(
    root,
    pts.sort((a, b) => a.x - b.x),
    "\xC5knummer",
    String
  );
  root.append(table, why);
  add3(root, "b", "Tidiga \u2192 sena \xE5k");
  add3(
    root,
    "small",
    "Lika stora halvor per par. Mitt\xE5ket utel\xE4mnas vid udda antal."
  );
  for (const l of legend) {
    const row = add3(root, "div", "", "giLegend");
    row.style.borderColor = l.color;
    add3(row, "b", name(l.id));
    add3(row, "small", l.text);
    if (l.change !== null && l.change < -5e-3) {
      add3(
        row,
        "small",
        "M\xF6jlig f\xF6rs\xE4mring \xB7 " + signed(l.change) + " po\xE4ng.",
        "warning"
      );
    }
  }
  add3(
    root,
    "small",
    "F\xF6r\xE4ndringen kan bero p\xE5 sp\xE5r, fart eller skidor. Orsaken \xE4r os\xE4ker."
  );
  add3(root, "h4", "V\xE4der under passet");
  if (n.hours?.length) {
    for (const { hour, weather: w } of n.hours) {
      add3(
        root,
        "small",
        time(hour) + " \xB7 " + (w ? fmt2(w.airTempC) + " \xB0C \xB7 vind " + fmt2(w.windMps) + " m/s \xB7 " + fmt2(w.precipitationMm) + " mm" : "uppgift saknas")
      );
    }
  } else {
    add3(
      root,
      "small",
      "Timserie saknas. Ange start och slut under \xD6ppna och komplettera test f\xF6r att h\xE4mta v\xE4der."
    );
  }
}
function historyPlot(root, points, name, pairs, courses = false) {
  if (!points.length) return add3(root, "p", "Temperatur saknas.");
  const scroll = add3(root, "div");
  scroll.style.overflowX = "auto";
  const width = Math.max(270, points.length * 117);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "giPlot");
  svg.setAttribute("viewBox", "0 0 " + width + " 246");
  svg.style.minWidth = width + "px";
  scroll.append(svg);
  function mark(tag, attrs, text = "") {
    const e = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.textContent = text;
    svg.append(e);
    return e;
  }
  const scores = points.map((p) => p.g.score);
  const lo = Math.min(99, ...scores.map((v) => v.index - v.se)), hi = Math.max(101, ...scores.map((v) => v.index + v.se));
  const y = (v) => 46 + 130 * (hi - v) / (hi - lo);
  mark("line", {
    x1: 0,
    x2: width,
    y1: y(100),
    y2: y(100),
    stroke: "#53768a",
    "stroke-dasharray": "4 3"
  });
  const caption = add3(
    root,
    "small",
    "Streckad linje vid 100. Tryck p\xE5 en punkt f\xF6r detaljer."
  );
  points.forEach(({ s, g }, i) => {
    const x = (i + 0.5) * width / points.length, { index, se } = g.score, color = pairColor(pairs, g.skiId);
    const label = (v, t) => mark(
      "text",
      { x, y: v, "text-anchor": "middle", fill: color, "font-weight": 600 },
      t
    );
    const top = y(index + se), bottom = y(index - se);
    label(18, name(g.skiId).slice(0, 13));
    label(top - 6, fmt2(index, 2));
    mark("line", {
      x1: x,
      x2: x,
      y1: top,
      y2: bottom,
      stroke: color,
      "stroke-width": 2
    });
    for (const v of [top, bottom]) {
      mark("line", { x1: x - 7, x2: x + 7, y1: v, y2: v, stroke: color });
    }
    const info = name(g.skiId) + " \xB7 " + local(s.tested_at) + (courses ? " \xB7 " + s.session_name : "") + " \xB7 GI " + fmt2(index, 2) + " \xB1 " + fmt2(se, 2);
    mark("circle", { cx: x, cy: y(index), r: 5, fill: color });
    const hit = mark("circle", {
      cx: x,
      cy: y(index),
      r: 19,
      fill: "transparent",
      tabindex: 0,
      "aria-label": info
    });
    hit.onclick = hit.onfocus = () => caption.textContent = info;
    label(209, local(s.tested_at));
    label(
      230,
      courses ? s.session_name.slice(0, 13) : fmt2(s.air_temp_c) + " \xB0C"
    );
  });
}
function crossCourseGroups(entries) {
  const groups = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    const { s, n, g } = entry;
    const owner = s.test_results[0]?.athlete_id;
    if (!owner || !s.course_id || !s.discipline || !n.model?.version || !s.test_results.every((r) => r.athlete_id === owner) || !Number.isFinite(g.score?.index) || g.n < 3) continue;
    const key2 = JSON.stringify([owner, s.discipline, n.model.version, g.skiId]);
    if (!groups.has(key2)) groups.set(key2, []);
    groups.get(key2).push(entry);
  }
  return [...groups.values()].filter(
    (list) => new Set(list.map((e) => e.s.course_id)).size > 1
  );
}
function skiView(root, history, id, ref, pairs, name) {
  root.replaceChildren();
  const names = add3(root, "div", "", "duo names");
  for (const [title, key2] of [
    ["Vald skida", id],
    ["Referensskida", ref]
  ]) {
    const heading = add3(names, "h3", title + " \xB7 " + name(key2), "giLegend");
    heading.style.borderColor = pairColor(pairs, key2);
  }
  const chosen = /* @__PURE__ */ new Set([id]), choices = add3(root, "details");
  add3(choices, "summary", "J\xE4mf\xF6r fler skidpar");
  for (const [key2, text] of pairs) {
    if (key2 !== id && key2 !== ref) {
      const label = add3(choices, "label", text, "giLegend");
      label.style.borderColor = pairColor(pairs, key2);
      const box = add3(label, "input");
      box.type = "checkbox";
      box.style.width = "24px";
      label.prepend(box);
      box.onchange = () => {
        if (box.checked) chosen.add(key2);
        else chosen.delete(key2);
        render();
      };
    }
  }
  const out = add3(root, "div");
  render();
  function render() {
    out.replaceChildren();
    const buckets = /* @__PURE__ */ new Map();
    for (const s of history) {
      const n = s.normalization_snapshot;
      if (!n?.result || !n.model?.version || !(n.referenceEntryMps > 0)) {
        continue;
      }
      const results = s.test_results.map((row) => ({
        row,
        preparation: row.preparation_snapshot
      }));
      const all = ranking(
        comparison(
          { source: { courseId: s.course_id }, results, normalization: n },
          ref
        ),
        ref
      );
      const g = all.find((g2) => g2.skiId === id);
      if (!g) continue;
      const key2 = JSON.stringify([
        s.course_id,
        s.discipline,
        n.model.version,
        s.test_results[0]?.athlete_id
      ]);
      if (!buckets.has(key2)) buckets.set(key2, []);
      buckets.get(key2).push({ s, g, n, all });
    }
    if (id !== ref) {
      for (const entries of crossCourseGroups([...buckets.values()].flat())) {
        const card = add3(out, "article");
        add3(card, "h3", "J\xE4mf\xF6r testbackar");
        add3(card, "p", name(id) + " \xB7 " + name(ref) + " = 100 i varje pass");
        add3(
          card,
          "small",
          "Samma \xE5kare, stil och modell. GI j\xE4mf\xF6r paret med referensen inom varje pass. Backe, sn\xF6 och preparering kan p\xE5verka skillnaden."
        );
        entries.sort(
          (a, b) => Date.parse(a.s.tested_at) - Date.parse(b.s.tested_at)
        );
        historyPlot(
          card,
          entries.map(({ s, g }) => ({ s, g, x: Date.parse(s.tested_at) })),
          name,
          pairs,
          true
        );
        for (const { s, g } of entries) {
          const line = add3(card, "div", "", "giLegend");
          line.style.borderColor = pairColor(pairs, id);
          add3(line, "b", local(s.tested_at) + " \xB7 " + s.session_name);
          add3(
            line,
            "small",
            "GI " + fmt2(g.score.index, 2) + " \xB1 " + fmt2(g.score.se, 2) + " \xB7 " + g.n + " \xE5k \xB7 " + fmt2(s.air_temp_c) + " \xB0C \xB7 " + (snow[s.snow_type] ?? "Sn\xF6typ saknas")
          );
        }
        add3(
          card,
          "small",
          "\xB1 ett standardfel. Enbart pass med minst tre giltiga \xE5k per par."
        );
      }
    }
    const older = history.filter(
      (s) => s.legacy && s.test_results.some((r) => chosen.has(r.ski_pair_id))
    );
    const legacyRef = commonReference(history, ref);
    for (const s of older) {
      const section = add3(out, "article");
      add3(
        section,
        "h3",
        s.session_name + " \xB7 " + s.tested_at.slice(0, 10) + " \xB7 " + name(id)
      );
      sectionView(section, s, legacyRef, name, /* @__PURE__ */ new Set([...chosen, legacyRef]));
    }
    if (!buckets.size && !older.length) {
      add3(out, "p", "Inga j\xE4mf\xF6rbara dagar f\xF6r det h\xE4r paret och referensen.");
    }
    for (const list of buckets.values()) {
      let draw2 = function() {
        chart.replaceChildren();
        const byDate = axis.value === "date";
        const points = list.flatMap(
          ({ s, all: all2 }) => all2.filter((g) => chosen.has(g.skiId)).map((g) => ({
            s,
            g,
            x: byDate ? Date.parse(s.tested_at) : s.air_temp_c
          }))
        ).filter((p) => Number.isFinite(p.x)).sort((a, b) => a.x - b.x);
        historyPlot(chart, points, name, pairs);
        for (const key2 of chosen) {
          if (!points.some((p) => p.g.skiId === key2)) {
            add3(chart, "small", name(key2) + " saknar j\xE4mf\xF6rbara v\xE4rden.");
          }
        }
        add3(chart, "small", "L\xE4ngre stapel betyder st\xF6rre os\xE4kerhet.");
      };
      const card = add3(out, "article");
      list.sort(
        (a, b) => Date.parse(b.s.tested_at) - Date.parse(a.s.tested_at)
      );
      const { s: first, n, g: latest, all } = list[0];
      add3(card, "h3", first.session_name);
      const value = latest.score.index;
      const hero = add3(card, "div", "", "result");
      hero.style.borderColor = pairColor(pairs, id);
      const position = 1 + all.filter(
        (g) => Number(g.score.index.toFixed(2)) > Number(value.toFixed(2))
      ).length;
      add3(
        hero,
        "small",
        local(first.tested_at) + " \xB7 " + latest.n + " \xE5k \xB7 plats " + position + " av " + all.length
      );
      add3(hero, "b", "GI " + fmt2(value, 2));
      add3(
        hero,
        "span",
        list.length > 1 ? signed(value - list[1].g.score.index) + " po\xE4ng sedan f\xF6rra testet" : "F\xF6rsta j\xE4mf\xF6rbara testet"
      );
      const days = new Set(list.map((p) => local(p.s.tested_at))).size;
      add3(
        card,
        "small",
        days + (days === 1 ? " testdag" : " testdagar") + " \xB7 ingen statistiskt s\xE4kerst\xE4lld trend."
      );
      const detail = add3(card, "details");
      add3(detail, "summary", "Underlag och os\xE4kerhet");
      add3(detail, "p", guide);
      add3(
        detail,
        "small",
        first.session_name + " \xB7 " + (first.discipline === "skate" ? "Skate" : "Klassiskt") + " \xB7 " + n.model.version
      );
      add3(
        detail,
        "p",
        fmt2(value, 2) === fmt2(100, 2) ? "Samma index som referensen." : fmt2(Math.abs(value - 100), 2) + " % " + (value > 100 ? "kortare" : "l\xE4ngre") + " normaliserad tid \xE4n " + name(ref) + "."
      );
      if (id === ref) {
        add3(
          card,
          "small",
          "Du j\xE4mf\xF6r paret med sig sj\xE4lvt. V\xE4lj ett annat referenspar f\xF6r att se skillnader."
        );
      }
      const label = add3(card, "label", "Visa glidindex efter", "axis"), axis = add3(label, "select");
      axis.add(new Option("Datum", "date"));
      axis.add(new Option("Temperatur", "temp"));
      const chart = add3(card, "div");
      card.append(detail);
      add3(
        detail,
        "p",
        "Staplarna visar \xB1 ett standardfel. Temperaturdiagrammet utel\xE4mnar dagar utan temperatur."
      );
      axis.onchange = draw2;
      draw2();
      for (const { s, g, n: n2 } of list.sort(
        (a, b) => b.s.tested_at.localeCompare(a.s.tested_at)
      )) {
        const box = add3(detail, "div", "", "giLegend");
        box.style.borderColor = pairColor(pairs, id);
        add3(
          box,
          "b",
          local(s.tested_at) + " \xB7 GI " + fmt2(g.score.index, 2) + " \xB1 " + fmt2(g.score.se, 2)
        );
        add3(
          box,
          "small",
          g.n + " \xE5k \xB7 " + fmt2(s.air_temp_c) + " \xB0C \xB7 " + (snow[s.snow_type] ?? "Sn\xF6typ saknas")
        );
        if (n2.weather) {
          add3(
            box,
            "small",
            describeWeather(
              n2.weather,
              n2.temperatureSource,
              Intl.DateTimeFormat().resolvedOptions().timeZone
            )
          );
        }
        const p = s.test_results.find(
          (r) => r.ski_pair_id === id
        )?.preparation_snapshot;
        add3(
          box,
          "small",
          "Valla " + (p?.wax || "\u2013") + " \xB7 slip " + (p?.grind || "\u2013") + " \xB7 struktur " + (p?.structure || "\u2013")
        );
        if (n2.observation) add3(box, "p", n2.observation);
      }
    }
  }
}

// preview/race-place.mjs
function element(parent, tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  parent.append(node);
  return node;
}
function valid(point) {
  return Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}
function key(point) {
  return [point.lat.toFixed(5), point.lon.toFixed(5)].join(", ");
}
function supported(zone) {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("sv", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
function placeControls({
  controls,
  config,
  site,
  lat,
  lon,
  style,
  race,
  places,
  locations,
  forecast,
  raceInstant: raceInstant2,
  update
}) {
  const top = element(controls, "div", "", "placeTop");
  controls.prepend(top);
  const notice = element(top, "small");
  notice.setAttribute("role", "status");
  const results = element(top, "div", "", "matches");
  const selected = element(controls, "small", "", "placeSelected");
  const coordinate = () => ({ lat: lat.valueAsNumber, lon: lon.valueAsNumber });
  const zone = element(element(config, "label", "Lokal tidszon"), "select");
  zone.add(new Option("V\xE4lj tidszon", ""));
  for (const z of Intl.supportedValuesOf?.("timeZone") ?? [
    "Europe/Stockholm",
    "Europe/Oslo",
    "Europe/Helsinki",
    "Europe/Zurich",
    "America/New_York",
    "America/Vancouver",
    "Asia/Tokyo"
  ])
    zone.add(new Option(z, z));
  function setZone(value) {
    if (!supported(value)) value = "";
    if (value && ![...zone.options].some((o) => o.value === value))
      zone.add(new Option(value, value));
    zone.value = value;
  }
  const date = element(
    element(controls, "label", "T\xE4vlingsdatum och starttid \xB7 lokal tid"),
    "input"
  );
  date.type = "datetime-local";
  date.value = race.localStart ?? "";
  const button = element(controls, "button", "H\xE4mta prognos");
  const info = element(controls, "p");
  info.setAttribute("role", "status");
  const detail = element(config, "small");
  const manual = element(controls, "details");
  element(manual, "summary", "Ange v\xE4der sj\xE4lv");
  const grid = element(manual, "div", "", "duo");
  function number(name, min, max) {
    const field = element(element(grid, "label", name), "input");
    field.type = "number";
    field.step = "any";
    field.min = min;
    field.max = max;
    return field;
  }
  const air = number("Temperatur \xB0C", -60, 55), wind = number("Vind m/s", 0, 100), rain = number("Nederb\xF6rd mm/h", 0, 500);
  air.required = true;
  const clear = element(grid, "button", "Rensa v\xE4der");
  element(
    manual,
    "small",
    "Temperatur kr\xE4vs. Vind och nederb\xF6rd \xE4r valfria. Egna v\xE4rden ger en prelimin\xE4r bed\xF6mning."
  );
  let revision = 0, selection = 0;
  function invalidate() {
    revision++;
    info.textContent = detail.textContent = "";
    update(null);
  }
  function reset() {
    for (const field of [air, wind, rain]) field.value = "";
    invalidate();
  }
  clear.onclick = reset;
  function enter() {
    invalidate();
    if (![air, wind, rain].every((f) => f.validity.valid)) {
      info.textContent = "Kontrollera temperaturen, vinden och nederb\xF6rden.";
      return;
    }
    const data = {
      source: "manual",
      airTempC: air.valueAsNumber,
      windMps: wind.value === "" ? null : wind.valueAsNumber,
      precipitationMm: rain.value === "" ? null : rain.valueAsNumber
    };
    info.textContent = "Eget v\xE4der \xB7 " + fmt2(data.airTempC) + " \xB0C";
    update(data);
  }
  air.oninput = wind.oninput = rain.oninput = enter;
  function stamp() {
    return zone.value ? raceInstant2(date.value, zone.value) : NaN;
  }
  async function load() {
    reset();
    const current = revision, t = stamp(), point = coordinate();
    if (!valid(point) || !zone.value) {
      config.open = true;
      info.textContent = "Kontrollera koordinater och tidszon.";
      return;
    }
    if (!Number.isFinite(t) || t < Date.now() || t > Date.now() + 15 * 864e5) {
      info.textContent = "V\xE4lj en entydig lokal tid inom 15 dagar eller ange v\xE4der sj\xE4lv.";
      return;
    }
    info.textContent = "H\xE4mtar prognos\u2026";
    let result;
    try {
      result = await forecast(null, new Date(t).toISOString(), point);
    } catch {
    }
    if (current !== revision || !controls.isConnected) return;
    if (!result || result.error || !Number.isFinite(result.airTempC)) {
      info.textContent = "Prognos saknas. F\xF6rs\xF6k igen eller ange v\xE4der sj\xE4lv.";
      manual.open = true;
      return;
    }
    manual.open = false;
    info.textContent = (result.source === "synthetic" ? "Simulerad prognos \xB7 " + zone.value + " \xB7 " : "Prognos \xB7 ") + fmt2(result.airTempC) + " \xB0C \xB7 " + fmt2(result.windMps) + " m/s \xB7 " + fmt2(result.precipitationMm) + " mm/h" + (result.stale || result.partial ? " \xB7 Os\xE4kra v\xE4rden" : "");
    detail.textContent = describeWeather(result, void 0, zone.value);
    update(result);
  }
  button.onclick = load;
  date.oninput = reset;
  style.onchange = () => {
    if (air.value) enter();
    else if (date.value) load();
    else reset();
  };
  let currentLabel = site.selectedOptions[0].text;
  setZone(site.selectedIndex === 0 ? race.timeZone : "Europe/Stockholm");
  function summary() {
    selected.textContent = currentLabel + " \xB7 " + (zone.value || "V\xE4lj tidszon");
  }
  summary();
  const save = element(config, "button", "Spara plats p\xE5 enheten");
  const purge = element(config, "button", "Rensa sparade platser");
  const memory = element(config, "small");
  let saved = [];
  const recent = locations?.recent ?? [];
  if (locations?.key)
    try {
      saved = JSON.parse(localStorage.getItem(locations.key) ?? "[]").filter(
        (p) => valid(p) && typeof p.label === "string" && supported(p.zone)
      ).slice(0, 8);
    } catch {
      saved = [];
    }
  save.hidden = !locations?.key;
  function options() {
    while (site.options.length > places.length) site.remove(places.length);
    for (const p of saved)
      site.add(new Option("\u2605 " + p.label, "saved:" + key(p)));
    for (const p of recent)
      if (!saved.some((s) => key(s) === key(p)))
        site.add(new Option("Senast \xB7 " + p.label, "recent:" + key(p)));
    purge.hidden = !saved.length && !recent.length;
  }
  options();
  function remember() {
    const p = { ...coordinate(), zone: zone.value, label: currentLabel };
    if (!valid(p) || !p.zone) return;
    recent.splice(
      0,
      recent.length,
      p,
      ...recent.filter((item) => key(p) !== key(item)).slice(0, 4)
    );
    options();
    site.value = (saved.some((s) => key(s) === key(p)) ? "saved:" : "recent:") + key(p);
  }
  save.onclick = () => {
    const p = { ...coordinate(), zone: zone.value, label: currentLabel };
    if (!valid(p) || !p.zone) {
      memory.textContent = "V\xE4lj plats och tidszon f\xF6rst.";
      return;
    }
    const next = [p, ...saved.filter((s) => key(s) !== key(p))].slice(0, 8);
    try {
      localStorage.setItem(locations.key, JSON.stringify(next));
      saved = next;
      remember();
      memory.textContent = "Sparad bland snabbval p\xE5 denna enhet.";
    } catch {
      memory.textContent = "Webbl\xE4saren till\xE5ter inte lagring.";
    }
  };
  purge.onclick = () => {
    try {
      if (locations?.key) localStorage.removeItem(locations.key);
    } catch {
      memory.textContent = "Kunde inte rensa platserna.";
      return;
    }
    saved = [];
    recent.length = 0;
    if (site.selectedIndex >= places.length) site.selectedIndex = 0;
    options();
    memory.textContent = "Sparade platser rensade.";
  };
  function cancel() {
    selection++;
    notice.textContent = memory.textContent = "";
    results.replaceChildren();
    return selection;
  }
  function changed() {
    summary();
    if (date.value && zone.value && valid(coordinate())) load();
    else reset();
  }
  function choose(p) {
    cancel();
    lat.value = p.lat;
    lon.value = p.lon;
    currentLabel = p.label;
    const zones = p.timeZones ?? [p.zone];
    setZone(zones.length === 1 ? zones[0] : "");
    zone.disabled = false;
    config.open = !zone.value;
    if (!zone.value) {
      site.selectedIndex = 0;
      notice.textContent = "Tidszonen \xE4r os\xE4ker. V\xE4lj den under platsinst\xE4llningar.";
    } else remember();
    changed();
  }
  site.onchange = () => {
    cancel();
    const index = site.selectedIndex;
    if (index >= places.length) {
      const p = [...saved, ...recent].find(
        (item) => site.value.endsWith(":" + key(item))
      );
      if (p) choose(p);
      return;
    }
    const [label, a, b] = places[index];
    lat.value = a ?? "";
    lon.value = b ?? "";
    currentLabel = index === 0 && race.name ? race.name : label;
    setZone(index === 0 ? race.timeZone : "Europe/Stockholm");
    config.open = index === 0;
    zone.disabled = index !== 0;
    changed();
  };
  zone.disabled = site.selectedIndex !== 0;
  zone.onchange = () => {
    cancel();
    changed();
  };
  const apply = element(config, "button", "Anv\xE4nd koordinater");
  zone.parentElement.before(apply);
  lat.min = -90;
  lat.max = 90;
  lon.min = -180;
  lon.max = 180;
  lat.oninput = lon.oninput = () => {
    cancel();
    site.selectedIndex = 0;
    currentLabel = "Egen plats";
    zone.disabled = false;
    setZone("");
    summary();
    reset();
  };
  async function resolve(point, label, id) {
    if (!valid(point)) {
      notice.textContent = "Ogiltiga koordinater.";
      return;
    }
    let timeZones = [];
    try {
      timeZones = await locations?.zones(point) ?? [];
    } catch {
    }
    if (id !== selection || !controls.isConnected) return;
    choose({ ...point, label, timeZones });
  }
  apply.onclick = () => {
    const point = coordinate(), id = cancel();
    if (!valid(point)) {
      memory.textContent = "Latitud \u221290 till 90, longitud \u2212180 till 180.";
      return;
    }
    if (zone.value && site.selectedIndex === 0)
      choose({ ...point, label: key(point), zone: zone.value });
    else resolve(point, key(point), id);
  };
  if (!locations) return;
  const row = element(top, "div", "", "placeSearch");
  top.prepend(row);
  const query = element(row, "input");
  query.type = "search";
  query.maxLength = 150;
  query.placeholder = "Ort, skidort eller adress";
  query.setAttribute("aria-label", "S\xF6k ort, skidanl\xE4ggning eller adress");
  query.autocomplete = "off";
  const search = element(row, "button", "S\xF6k");
  const gps = element(row, "button", "GPS");
  gps.setAttribute("aria-label", "GPS \xB7 anv\xE4nd min position");
  query.oninput = () => {
    cancel();
    if (query.value.trim())
      notice.textContent = "S\xF6k med Photon och Open-Meteo. Undvik privata adresser.";
  };
  query.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      search.click();
    }
  };
  search.onclick = async () => {
    const id = cancel(), q = query.value.trim();
    if (q.length < 2) {
      notice.textContent = "Skriv minst tv\xE5 tecken.";
      return;
    }
    notice.textContent = "S\xF6ker\u2026";
    try {
      const list = await locations.search(q);
      if (id !== selection || !controls.isConnected) return;
      notice.textContent = list.length ? "V\xE4lj r\xE4tt plats \xB7 \xA9 OpenStreetMap, Photon \xB7 GeoNames, Open-Meteo" : "Ingen tr\xE4ff. L\xE4gg till ort eller land.";
      for (const p of list) {
        const hit = element(results, "button", p.label);
        if (list.some((x) => x !== p && x.label === p.label))
          element(hit, "small", key(p));
        hit.onclick = () => {
          query.value = "";
          choose(p);
        };
      }
    } catch (error) {
      if (id === selection)
        notice.textContent = error.status === 429 ? "V\xE4nta en sekund och s\xF6k igen." : "S\xF6kningen misslyckades. F\xF6rs\xF6k igen eller anv\xE4nd koordinater.";
    }
  };
  gps.onclick = () => {
    const id = cancel();
    if (!navigator.geolocation) {
      notice.textContent = "GPS saknas. Anv\xE4nd s\xF6kning eller koordinater.";
      return;
    }
    notice.textContent = "H\xE4mtar position\u2026";
    const failed = (e) => {
      if (id === selection)
        notice.textContent = e?.code === 1 ? "\xC5tkomst till position nekades. S\xF6k en plats i st\xE4llet." : "Position saknas. S\xF6k en plats i st\xE4llet.";
    };
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (id !== selection) return;
          const point = {
            lat: +coords.latitude.toFixed(4),
            lon: +coords.longitude.toFixed(4)
          };
          resolve(point, "GPS \xB7 " + key(point), id);
        },
        failed,
        { timeout: 1e4, maximumAge: 6e4 }
      );
    } catch {
      failed();
    }
  };
  element(
    config,
    "small",
    "S\xF6ktext skickas till Photon (\xA9 OpenStreetMap). Text utan siffror eller kommatecken s\xF6ks \xE4ven hos Open-Meteo (GeoNames). GPS anv\xE4nds p\xE5 beg\xE4ran. Prognosen anv\xE4nder avrundad plats hos Open-Meteo. Senaste val beh\xE5lls under sessionen. Sparade platser finns i den h\xE4r webbl\xE4saren."
  );
}

// preview/race.mjs
function raceInstant(local2, zone) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local2)) return NaN;
  const utc = Date.parse(local2 + ":00Z");
  if (!Number.isFinite(utc)) return NaN;
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  });
  const wall = (t) => Date.parse(format.format(new Date(t)).replace(" ", "T") + ":00Z");
  const matches = /* @__PURE__ */ new Set();
  for (const sample2 of [utc - 864e5, utc, utc + 864e5]) {
    const instant = utc + sample2 - wall(sample2);
    if (wall(instant) === utc) matches.add(instant);
  }
  return matches.size === 1 ? [...matches][0] : NaN;
}
function temperatureReason(test, forecast) {
  if (!Number.isFinite(test) || !Number.isFinite(forecast)) return "";
  const diff = Math.abs(test - forecast), limit = Math.abs(forecast) <= 2 ? 1 : 3, cross = forecast < 0 !== test < 0;
  if (!cross && diff <= limit) return "";
  return "Valt test " + fmt2(test) + " \xB0C, prognos " + fmt2(forecast) + " \xB0C. Skillnaden \xE4r " + fmt2(diff) + " \xB0C. Till\xE5ten skillnad \xE4r h\xF6gst " + limit + " \xB0C." + (cross ? " Temperaturerna ligger p\xE5 olika sidor om fryspunkten." : "") + " Testet r\xE4knas inte med.";
}
function decision(scores, total, uncertain) {
  const first = scores[0];
  if (uncertain || total < 2 || scores.length !== total || scores.some(
    (s) => s.n < 3 || !Number.isFinite(s.mean) || !Number.isFinite(s.se) || s.se < 0
  ))
    return { status: "insufficient", ids: [] };
  const tied = scores.filter(
    (s) => s.mean - first.mean <= 4.303 * (s.se + first.se)
  );
  return {
    status: tied.length === 1 ? "best" : "close",
    ids: tied.map((s) => s.ski)
  };
}
function raceView(parent, history, ref, skis, models, forecast, race = {}, locations) {
  const add4 = (tag, text = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  const verdict = add4("article");
  verdict.className = "verdict";
  verdict.setAttribute("aria-live", "polite");
  const title = document.createElement("h2"), why = document.createElement("p"), facts = document.createElement("small");
  const latest = history[0];
  if (latest?.normalization_snapshot?.result) {
    const n = latest.normalization_snapshot;
    const groups = ranking(
      comparison(
        {
          source: { courseId: latest.course_id },
          results: latest.test_results.map((row) => ({
            row,
            preparation: row.preparation_snapshot
          })),
          normalization: n
        },
        ref
      ),
      ref
    );
    const best = groups[0], pairs = skis.map((s) => [s.id, s.pair_code]);
    const name = (id) => skis.find((p) => p.id === id)?.pair_code ?? "\u2013";
    const near = groups.filter(
      (g) => best.score.index - g.score.index <= 2 * (best.score.se + g.score.se)
    );
    if (groups.length > 1) {
      verdict.append(
        add4("h2", near.map((g) => name(g.skiId)).join(" \xB7 ")),
        add4(
          "p",
          "Senaste glidtestet \xB7 " + new Date(latest.tested_at).toLocaleDateString("sv-SE") + " \xB7 " + (near.length > 1 ? "J\xE4mnt mellan kandidaterna." : "H\xF6gst uppm\xE4tt index f\xF6r " + name(best.skiId) + ".") + " Skillnaden mellan de tv\xE5 fr\xE4msta \xE4r " + fmt2(best.score.index - groups[1].score.index, 2) + " po\xE4ng. Ett test r\xE4cker inte f\xF6r ett s\xE4kert t\xE4vlingsval."
        )
      );
      for (const g of near) {
        const row = add4(
          "p",
          name(g.skiId) + " \xB7 GI " + fmt2(g.score.index, 2) + " \xB7 " + g.n + " \xE5k"
        );
        row.className = "giLegend";
        row.style.borderColor = pairColor(pairs, g.skiId);
        verdict.append(row);
      }
      verdict.append(
        add4("small", name(ref) + " \xE4r referens. " + guide),
        add4(
          "p",
          fmt2(latest.air_temp_c) + " \xB0C \xB7 " + describeWeather(
            n.weather,
            n.temperatureSource,
            Intl.DateTimeFormat().resolvedOptions().timeZone
          )
        )
      );
    } else
      verdict.append(
        add4(
          "p",
          "Senaste glidtestet saknar tv\xE5 j\xE4mf\xF6rbara par med vald referens."
        )
      );
  }
  const recent = add4("details");
  recent.hidden = !verdict.children.length;
  recent.append(add4("summary", "Senaste glidtestet"), ...verdict.childNodes);
  const controls = add4("div");
  controls.className = "raceControls";
  const fields = add4("div");
  fields.className = "duo";
  const config = add4("details");
  config.append(add4("summary", "Spara plats, koordinater och tidszon"));
  const conditions = add4("small");
  const picks = add4("div");
  verdict.append(controls, conditions, title, picks, why, facts);
  const select = add4("select");
  select.setAttribute("aria-label", "F\xF6rh\xE5llanden inf\xF6r lopp");
  history.forEach(
    (s, i) => select.add(
      new Option(
        s.tested_at.slice(0, 10) + " \xB7 " + s.session_name + " \xB7 " + fmt2(s.air_temp_c) + " \xB0C",
        i
      )
    )
  );
  const field = (title2, type, value) => {
    const label = add4("label", title2), e = document.createElement(type === "select" ? "select" : "input");
    if (type !== "select") {
      e.type = type;
      e.value = value ?? "";
      if (type === "number") e.step = "any";
    }
    label.append(e);
    return e;
  };
  const site = field("T\xE4vlingsplats", "select");
  const places = [
    ["Egen plats", race.lat, race.lon],
    ["Berga by, S\xE4len", 61.106, 13.312],
    ["Mora", 61.005, 14.54],
    ["Oxberg", 61.12, 14.17],
    ["\xD6stersund", 63.19, 14.66],
    ["Falun", 60.62, 15.66]
  ];
  places.forEach(
    ([name], i) => site.add(new Option(i === 0 && race.name ? race.name : name, i))
  );
  site.selectedIndex = Number.isFinite(race.lat) ? 0 : 1;
  const lat = field("Latitud", "number"), lon = field("Longitud", "number");
  function locate() {
    [, lat.value, lon.value] = places[site.selectedIndex];
    if (site.selectedIndex === 0 && !Number.isFinite(race.lat))
      lat.value = lon.value = "";
  }
  locate();
  const style = field("T\xE4vlingsstil", "select");
  for (const [key2, name] of [
    ["classic", "Klassiskt"],
    ["skate", "Skate"]
  ])
    style.add(new Option(name, key2));
  style.value = race.discipline ?? history[0]?.discipline ?? "classic";
  fields.append(site.parentElement, style.parentElement);
  controls.append(fields);
  config.append(lat.parentElement, lon.parentElement);
  const source = add4("details");
  source.append(
    add4("summary", "F\xF6rh\xE5llanden och j\xE4mf\xF6relsetest"),
    add4("small", "V\xE4lj ett test med liknande sn\xF6, sp\xE5r och preparering."),
    select
  );
  let prediction = null;
  if (forecast)
    placeControls({
      controls,
      config,
      site,
      lat,
      lon,
      style,
      race,
      places,
      locations,
      forecast,
      raceInstant,
      update(value) {
        prediction = value;
        if (Number.isFinite(prediction?.airTempC) && !manualTest) {
          const anchor = history[select.selectedIndex];
          const candidates = history.filter(
            (s) => s.discipline === style.value && s.test_results[0]?.athlete_id === anchor?.test_results[0]?.athlete_id && s.normalization_snapshot?.result && Number.isFinite(s.air_temp_c) && !temperatureReason(s.air_temp_c, prediction.airTempC) && weatherMatch(s.normalization_snapshot.weather, prediction) !== "different" && s.test_results.some(
              (r) => r.ski_pair_id === ref && r.valid_for_comparison
            )
          );
          const distance = (s) => Math.abs(s.air_temp_c - prediction.airTempC) + (weatherMatch(s.normalization_snapshot.weather, prediction) === "unknown" ? 3 : 0);
          const best = candidates.sort((a, b) => distance(a) - distance(b))[0];
          if (best) select.selectedIndex = history.indexOf(best);
        }
        show();
      }
    });
  parent.append(source, recent);
  controls.append(config);
  parent.prepend(verdict);
  const former = add4("article");
  const more = add4("details");
  const summary = document.createElement("summary");
  summary.textContent = "Statistik och urval";
  const output = document.createElement("div");
  more.append(summary, output, former);
  function show() {
    picks.replaceChildren();
    conditions.textContent = "";
    facts.textContent = "";
    output.replaceChildren();
    former.replaceChildren();
    const line = (text) => {
      const e = document.createElement("p");
      e.textContent = text;
      output.append(e);
    };
    const target = history[select.selectedIndex];
    if (!target) {
      title.textContent = "Otillr\xE4ckligt underlag";
      why.textContent = "Spara ett test f\xF6r att j\xE4mf\xF6ra skidparen.";
      return;
    }
    const athlete = target.test_results[0]?.athlete_id;
    const available = skis.filter(
      (p) => p.is_available && models.some((m) => m.id === p.model_id && m.discipline === style.value)
    );
    if (target.legacy) {
      const base = commonReference(history, ref);
      const name2 = (id) => skis.find((p) => p.id === id)?.pair_code ?? "\u2013";
      const groups = sectionGroups(target, base).filter(
        (g) => g.usable && available.some((p) => p.id === g.key)
      ).sort((a, b) => b.relative - a.relative);
      const match = style.value === target.discipline && (!prediction || Number.isFinite(prediction.airTempC) && !temperatureReason(target.air_temp_c, prediction.airTempC));
      const usable2 = match && groups.length >= 2 && groups.some((g) => g.key === base);
      title.textContent = usable2 ? "Historiskt riktm\xE4rke \xB7 " + name2(groups[0].key) : "Otillr\xE4ckligt j\xE4mf\xF6relseunderlag";
      why.textContent = "\xC4ldre delstr\xE4ckor \xB7 referens " + name2(base) + " = 100. Valla och struktur saknas. Ingen s\xE4ker t\xE4vlingsrekommendation.";
      facts.textContent = usable2 ? groups.map((g) => name2(g.key) + " " + fmt2(g.relative, 2)).join(" \xB7 ") : "Kontrollera stil, temperatur och antal j\xE4mf\xF6rbara \xE5k.";
      line(
        "Endast samma \xE5kare och pass. Minst tre \xE5k per par. En spridning \xF6ver 10 % av medelv\xE4rdet utesluter paret fr\xE5n urvalet. Ingen sammanv\xE4gning med FIT-index."
      );
      former.hidden = true;
      return;
    }
    const data = history.filter(
      (s) => s.discipline === style.value && s.course_id === target.course_id && s.test_results.length && s.test_results.every((r) => r.athlete_id === athlete) && s.normalization_snapshot?.model?.version === target.normalization_snapshot?.model?.version
    ).map((s) => ({
      session: s,
      trackQuality: s.track_quality,
      normalization: s.normalization_snapshot,
      source: { activityId: s.garmin_activity_id, courseId: s.course_id },
      results: s.test_results.map((row) => ({
        row,
        preparation: row.preparation_snapshot
      }))
    }));
    const prep = Object.fromEntries(
      target.test_results.map((r) => [r.ski_pair_id, r.preparation_snapshot])
    );
    const weather = prediction ?? target.normalization_snapshot?.weather;
    const relevant = data.filter(
      (d) => weatherMatch(d.normalization?.weather, weather) !== "different"
    );
    const uncertain = !prediction || target.discipline !== style.value || relevant.some((d) => d.session.archivedFit || d.normalization?.approvedABC) || relevant.some(
      (d) => weatherMatch(d.normalization?.weather, weather) === "unknown"
    ) || prediction?.source === "manual" || !!prediction?.partial || !!prediction?.stale || !!prediction && prediction.airTempC == null;
    line(
      data.length - relevant.length + " tester bortvalda p\xE5 grund av nederb\xF6rd eller vind." + (!prediction || prediction.stale ? " S\xE4ker prognos saknas." : "")
    );
    if (weather?.provider)
      line("V\xE4dermodell fr\xE5n Open-Meteo \xB7 uppskattning per timme");
    const scores = rank(
      relevant,
      ref,
      available.map((s) => s.id),
      {
        airTempC: prediction?.airTempC ?? target.air_temp_c,
        snowType: target.snow_type,
        moisture: target.snow_moisture,
        hardness: target.track_condition,
        quality: target.track_quality
      },
      prep
    );
    const name = (id) => skis.find((s) => s.id === id)?.pair_code ?? "\u2013";
    line(
      "Referens " + name(ref) + " \xB7 GI22.0 = 100, h\xF6gre \xE4r b\xE4ttre. Matchar sn\xF6, sp\xE5r och preparering inom 3 \xB0C, 1 \xB0C n\xE4ra noll."
    );
    const old = data.find((d) => d.session === target);
    const previous = old?.normalization?.result && old.normalization.model?.version && old.normalization.referenceEntryMps > 0 ? ranking(comparison(old, ref), ref).filter(
      (g) => available.some((a) => a.id === g.skiId)
    ) : [];
    if (previous.length) {
      const heading = document.createElement("h3");
      heading.textContent = "Historik \xB7 " + target.tested_at.slice(0, 10);
      const text = document.createElement("p");
      text.textContent = "Glidindex mot " + name(ref) + " \xB7 " + previous.map((g) => name(g.skiId) + " " + fmt2(g.score.index, 2)).join(" \xB7 ");
      former.append(heading, text);
    }
    former.hidden = !former.children.length;
    line("Historiska r\xE5tider \xB7 " + target.tested_at.slice(0, 10));
    for (const ski of available) {
      const rows = target.test_results.filter((r) => r.ski_pair_id === ski.id);
      if (rows.length)
        line(
          name(ski.id) + " \xB7 " + fmt2(
            rows.reduce((a, r) => a + Number(r.elapsed_seconds), 0) / rows.length,
            2
          ) + " s \xB7 " + rows.length + " \xE5k"
        );
    }
    line("Prelimin\xE4ra kandidater \xB7 j\xE4mf\xF6rbara tester");
    for (const g of scores)
      line(
        name(g.ski) + " \xB7 " + fmt2(100 - g.mean, 2) + " GI22.0 (h\xF6gre \xE4r b\xE4ttre) \xB7 " + g.n + " test \xB7 standardfel " + fmt2(g.se, 2) + " procentenheter"
      );
    if (!available.length) line("Inga tillg\xE4ngliga skidpar i vald stil.");
    if (!prediction) line("Prognos saknas. Visar bara historisk j\xE4mf\xF6relse.");
    for (const ski of available) {
      if (scores.some((g) => g.ski === ski.id)) continue;
      const issues = [];
      if (style.value !== target.discipline)
        issues.push("v\xE4lj ett test med r\xE4tt stil");
      for (const [k, v] of Object.entries({
        sn\u00F6typ: target.snow_type,
        sn\u00F6fuktighet: target.snow_moisture,
        h\u00E5rdhet: target.track_condition,
        sp\u00E5rkvalitet: target.track_quality
      }))
        if (!v || v === "unknown") issues.push(k + " saknas");
      if (!Number.isFinite(target.air_temp_c)) issues.push("temperatur saknas");
      for (const id of /* @__PURE__ */ new Set([ski.id, ref])) {
        const prefix = id === ski.id ? "" : "referens " + name(id) + " \xB7 ";
        const rows = target.test_results.filter((r) => r.ski_pair_id === id);
        if (rows.filter(
          (r) => r.valid_for_comparison && target.normalization_snapshot?.result?.[r.test_order] > 0
        ).length < 3)
          issues.push(prefix + "f\xE4rre \xE4n tre godk\xE4nda \xE5k");
        const absent = Object.entries({
          wax: "valla",
          grind: "slipning",
          structure: "struktur"
        }).filter(([k]) => !prep[id]?.[k]?.trim()).map(([, v]) => v);
        if (absent.length) issues.push(prefix + "saknar " + absent.join(", "));
      }
      if (prediction && Number.isFinite(prediction.airTempC) && (Math.abs(prediction.airTempC - target.air_temp_c) > (Math.abs(prediction.airTempC) <= 2 ? 1 : 3) || prediction.airTempC < 0 !== target.air_temp_c < 0))
        issues.push("temperaturen avviker");
      if (weatherMatch(target.normalization_snapshot?.weather, weather) === "different")
        issues.push("vind eller nederb\xF6rd avviker");
      line(
        name(ski.id) + " \xB7 " + (issues.join(" \xB7 ") || "ingen matchande kombination av \xE5kare, modell och preparering")
      );
    }
    if (target.archivedFit || target.normalization_snapshot?.approvedABC || relevant.some((d) => d.session.archivedFit || d.normalization?.approvedABC))
      line(
        "\xC5k i block kan p\xE5verkas av \xE4ndrat sp\xE5r. Upprepa med v\xE4xlande \xE5kordning."
      );
    const blocked = target.archivedFit || target.normalization_snapshot?.approvedABC || relevant.some((d) => d.session.archivedFit || d.normalization?.approvedABC);
    const result = decision(scores, available.length, !!blocked || uncertain);
    const reasons = [];
    if (result.status === "best")
      reasons.push(
        "Paret har l\xE4gst relativ tid. Skillnaden \xE4r st\xF6rre \xE4n den ber\xE4knade os\xE4kerheten."
      );
    else if (result.status === "close")
      reasons.push(
        "Det g\xE5r inte att skilja de h\xE4r paren \xE5t med tillr\xE4cklig s\xE4kerhet."
      );
    else {
      if (!available.length || target.discipline !== style.value)
        reasons.push("V\xE4lj ett test och skidpar i t\xE4vlingsstilen.");
      else if (scores.length < available.length)
        reasons.push(
          "Alla par g\xE5r inte att j\xE4mf\xF6ra. Se vad som saknas under Statistik och urval."
        );
      if (scores.length < 2 || scores.some((s) => s.n < 3))
        reasons.push("Det beh\xF6vs minst tre j\xE4mf\xF6rbara tester per par.");
      if (!prediction) reasons.push("H\xE4mta prognosen f\xF6r loppet.");
      else if (prediction.stale || prediction.airTempC == null || relevant.some(
        (d) => weatherMatch(d.normalization?.weather, weather) === "unknown"
      ))
        reasons.push("V\xE4deruppgifterna \xE4r os\xE4kra.");
      if (blocked)
        reasons.push(
          "\xC5ken k\xF6rdes i block. Sp\xE5ret kan ha f\xF6r\xE4ndrats. V\xE4xla skidpar i n\xE4sta test."
        );
    }
    const mismatch = temperatureReason(target.air_temp_c, prediction?.airTempC);
    if (mismatch) reasons.unshift(mismatch);
    if (weatherMatch(target.normalization_snapshot?.weather, prediction) === "different")
      reasons.push("Vind eller nederb\xF6rd skiljer sig fr\xE5n det valda testet.");
    for (const detail of reasons) line(detail);
    const min = available.length && scores.length === available.length ? Math.min(...scores.map((s) => s.n)) : 0;
    const different = weatherMatch(target.normalization_snapshot?.weather, prediction) === "different";
    let reason, next;
    if (result.status === "best") {
      reason = "Snabbast i j\xE4mf\xF6rbara tester med tydlig marginal.";
      next = "Anv\xE4nd samma preparering som i testerna.";
    } else if (result.status === "close") {
      reason = "Tiderna ligger f\xF6r n\xE4ra varandra f\xF6r ett s\xE4kert val.";
      next = "J\xE4mf\xF6r kandidaterna igen p\xE5 t\xE4vlingssn\xF6n.";
    } else if (!available.length || target.discipline !== style.value) {
      reason = "Testet och skidparen beh\xF6ver ha samma stil.";
      next = "\xC4ndra stil eller v\xE4lj ett annat test.";
    } else if (!prediction) {
      reason = "Det saknas en prognos f\xF6r starttiden.";
      next = "V\xE4lj starttid och h\xE4mta prognosen.";
    } else if (mismatch) {
      reason = "Testet var " + fmt2(target.air_temp_c) + " \xB0C och prognosen \xE4r " + fmt2(prediction.airTempC) + " \xB0C. Temperaturerna matchar inte.";
      next = "V\xE4lj ett test n\xE4rmare prognostemperaturen.";
    } else if (different) {
      reason = "Vind eller nederb\xF6rd skiljer sig fr\xE5n testet.";
      next = "V\xE4lj ett test i liknande v\xE4der.";
    } else if (relevant.some(
      (d) => weatherMatch(d.normalization?.weather, weather) === "unknown"
    ) || prediction.stale || prediction.airTempC == null) {
      reason = "V\xE4deruppgifterna r\xE4cker inte f\xF6r ett s\xE4kert val.";
      next = "Kontrollera testv\xE4dret och uppdatera prognosen.";
    } else if (prediction.source === "manual") {
      reason = "Egna v\xE4rden anv\xE4nds.";
      next = "Kontrollera f\xF6rh\xE5llandena vid start.";
    } else if (scores.length < available.length) {
      reason = "Alla skidpar g\xE5r inte att j\xE4mf\xF6ra.";
      next = "Kontrollera preparering och \xE5k under Statistik och urval.";
    } else if (blocked) {
      reason = "\xC5ken gjordes i block och sp\xE5ret kan ha \xE4ndrats.";
      next = "V\xE4xla mellan paren i n\xE4sta test.";
    } else {
      reason = "Det finns f\xF6r f\xE5 j\xE4mf\xF6rbara tester.";
      next = "Testa paren igen under liknande f\xF6rh\xE5llanden.";
    }
    const choices = scores.map((g) => ({
      id: g.ski,
      gi: 100 - g.mean,
      count: g.n
    }));
    let fallback;
    if (choices.length < 2 && Number.isFinite(prediction?.airTempC)) {
      const matches = relevant.filter(
        (d) => d.normalization?.result && Number.isFinite(d.session.air_temp_c) && !temperatureReason(d.session.air_temp_c, prediction.airTempC) && [
          "snow_type",
          "snow_moisture",
          "track_condition",
          "track_quality"
        ].every(
          (k) => !target[k] || target[k] === "unknown" || d.session[k] === target[k]
        )
      ).sort(
        (a, b) => Math.abs(a.session.air_temp_c - prediction.airTempC) - Math.abs(b.session.air_temp_c - prediction.airTempC)
      );
      for (const d of matches) {
        const groups = ranking(comparison(d, ref), ref).filter(
          (g) => available.some((a) => a.id === g.skiId)
        );
        if (groups.length < 2) continue;
        fallback = d.session;
        choices.splice(
          0,
          choices.length,
          ...groups.map((g) => ({ id: g.skiId, gi: g.score.index, count: 1 }))
        );
        break;
      }
    }
    const usable = choices.length >= 2 && (!prediction || Number.isFinite(prediction.airTempC));
    const tied = usable && fmt2(choices[0].gi, 2) === fmt2(choices[1].gi, 2);
    title.textContent = !usable ? !prediction ? "H\xE4mta prognos f\xF6r skidval" : "Inget j\xE4mf\xF6rbart skidval" : tied ? "Delad f\xF6rstaplats" : result.status === "best" ? "T\xE4vlingsval" : result.status === "close" ? "J\xE4mna kandidater" : "Prelimin\xE4ra val";
    if (usable) {
      const pairs = skis.map((s) => [s.id, s.pair_code]);
      for (const [i, g] of choices.entries()) {
        if (i >= 2 && fmt2(g.gi, 2) !== fmt2(choices[1].gi, 2)) break;
        const row = add4("div");
        row.className = "pick";
        row.style.borderColor = pairColor(pairs, g.id);
        row.append(
          add4(
            "small",
            tied ? "Likv\xE4rdigt" : i ? "Andrahandsval" : "F\xF6rstahandsval"
          ),
          add4("b", name(g.id)),
          add4("span", "GI " + fmt2(g.gi, 2))
        );
        picks.append(row);
      }
    }
    if (usable)
      line(
        "Visade val \xB7 " + choices.slice(0, 2).map((g) => name(g.id) + " \xB7 " + g.count + " test").join(" / ")
      );
    const caution = result.status === "insufficient" ? "Otillr\xE4ckligt underlag f\xF6r t\xE4vlingsval. " : result.status === "close" ? "Ingen s\xE4ker vinnare. " : "";
    why.textContent = (usable ? "Skillnad " + fmt2(choices[0].gi - choices[1].gi, 2) + " po\xE4ng. " : "") + caution + (fallback ? "Enbart testet " + fallback.tested_at.slice(0, 10) + ". Sn\xF6 eller preparering kan skilja sig." : reason);
    if (fallback && weatherMatch(fallback.normalization_snapshot.weather, prediction) === "unknown")
      why.append(" V\xE4dermatchningen \xE4r os\xE4ker.");
    if (blocked && !why.textContent.includes("block"))
      why.append(" \xC5k i block kan p\xE5verka resultatet.");
    line(
      "GI j\xE4mf\xF6r normaliserade tider mot " + name(ref) + " = 100. H\xF6gre \xE4r b\xE4ttre. I ett enskilt test visas \xE4ven par inom tv\xE5 g\xE5nger summan av standardfelen fr\xE5n det h\xF6gsta indexet. T\xE4vlingsval kr\xE4ver minst tre j\xE4mf\xF6rbara test per par och en marginal \xF6ver 4,303 g\xE5nger summan av standardfelen. Det \xE4r en f\xF6rsiktighetsregel, inte en garanti."
    );
    if (fallback) next = "Kontrollera preparering och testa p\xE5 t\xE4vlingssn\xF6n.";
    if (prediction?.source === "manual") {
      why.append(" Egna v\xE4derv\xE4rden ger ett prelimin\xE4rt val.");
      if (!mismatch && !different)
        next = "Kontrollera f\xF6rh\xE5llandena vid start.";
    }
    const step = document.createElement("strong");
    step.textContent = "N\xE4sta steg \xB7 " + next;
    why.append(document.createElement("br"), step);
    const snow2 = {
      natural: "Natursn\xF6",
      artificial: "Konstsn\xF6",
      mixed: "Blandsn\xF6",
      fresh: "Nysn\xF6",
      transformed: "Omvandlad sn\xF6"
    };
    conditions.textContent = (prediction ? "Test " + target.tested_at.slice(0, 10) : "Utan prognos \xB7 testv\xE4der") + " \xB7 " + (snow2[target.snow_type] ?? "Ok\xE4nd sn\xF6typ") + " \xB7 " + fmt2(target.air_temp_c) + " \xB0C";
    facts.textContent = "Strikt j\xE4mf\xF6relse \xB7 " + scores.length + " av " + available.length + " par j\xE4mf\xF6rbara \xB7 " + (min < 3 ? min + " av 3 n\xF6dv\xE4ndiga j\xE4mf\xF6rbara tester" : "minst " + min + " j\xE4mf\xF6rbara tester per par");
  }
  let manualTest = false;
  select.onchange = () => {
    manualTest = true;
    show();
  };
  show();
}

// preview/test-storage.mjs
async function saveTestDraft(client, draft, expectedOwner) {
  if (!draft?.source || !Array.isArray(draft.results) || !draft.results.length) throw Error("Invalid draft");
  const { data: auth, error: authError } = await client.auth.getUser();
  if (expectedOwner && auth?.user?.id !== expectedOwner || authError || !auth?.user?.id) throw Error("Authentication required");
  const { data, error } = await client.rpc("skidmatch_save_test_v15", { draft });
  if (error) throw Error("Test not confirmed saved; retry safely");
  if (!data || typeof data.sessionId !== "string" || !["saved", "existing"].includes(data.status)) throw Error("Unconfirmed save");
  return data;
}

// preview/test-draft.mjs
var required = (v, n) => {
  if (typeof v !== "string" || !v.trim()) throw Error(n);
  return v.trim();
};
var positive = (v, n) => {
  if (!Number.isFinite(v) || v <= 0) throw Error(n);
  return v;
};
var optional = (v, allowed) => {
  if (v == null || v === "") return null;
  if (!allowed.includes(v)) throw Error("Invalid condition");
  return v;
};
function buildTestDraft({ activityId, course, athleteId, testedAt, discipline, conditions = {}, runs, assignments, registry, preparation = {}, normalization = null }) {
  if (typeof activityId !== "string" || !/^\d{1,20}$/.test(activityId)) throw Error("Invalid activity");
  const courseId = required(course.id, "course"), athlete = required(athleteId, "athlete");
  if (!["classic", "skate"].includes(discipline) || !Number.isFinite(Date.parse(testedAt))) throw Error("Invalid session");
  const air = conditions.airTempC ?? null;
  if (air !== null && (!Number.isFinite(air) || air < -50 || air > 40)) throw Error("Invalid temperature");
  const ids = new Set(registry.map((s) => s.id));
  if (!runs.length || new Set(runs.map((r) => r.run)).size !== runs.length) throw Error("Invalid runs");
  const results = runs.map((r) => {
    const ski = assignments[r.run];
    if (!ids.has(ski)) throw Error("Unassigned ski");
    const ab = positive(r.abS, "AB"), bc = positive(r.bcS, "BC"), ac = positive(r.acS, "AC");
    if (Math.abs(ab + bc - ac) > 0.03) throw Error("Split mismatch");
    if (!Number.isInteger(r.run) || r.run < 1) throw Error("Invalid order");
    const prep = preparation[ski] ?? {};
    return { row: { athlete_id: athlete, ski_pair_id: ski, test_order: r.run, elapsed_seconds: ac, stabilization_elapsed_seconds: ab, test_elapsed_seconds: bc, entry_speed_kmh: Number.isFinite(r.entryMps) && r.entryMps > 0 ? r.entryMps * 3.6 : null, timing_source: "gps", valid_for_comparison: Number.isFinite(r.gpsErrorM) && r.gpsErrorM >= 0 && r.gpsErrorM <= 10 }, preparation: { wax: prep.wax ?? null, grind: prep.grind ?? null, structure: prep.structure ?? null }, original: structuredClone(r) };
  });
  if (normalization !== null && (normalization.model?.version !== "abc-physics-v1" || !normalization.result || Object.values(normalization.result).some((v) => v !== null && (!Number.isFinite(v) || v <= 0)))) throw Error("Invalid normalization");
  return { normalization: structuredClone(normalization), source: { provider: "garmin", activityId, courseId }, session: { course_id: courseId, session_name: required(course.name, "name"), tested_at: new Date(testedAt).toISOString(), discipline, snow_type: optional(conditions.snowType, ["natural", "artificial", "mixed", "fresh", "transformed"]) ?? "unknown", snow_moisture: optional(conditions.moisture, ["dry", "moist", "wet"]), track_condition: optional(conditions.hardness, ["soft", "medium", "hard", "icy"]) ?? "unknown", air_temp_c: air, test_distance_m: Math.round(positive(course.testDistanceM, "distance")), notes: conditions.notes ?? null }, trackQuality: optional(conditions.quality, ["poor", "normal", "good"]), results };
}

// preview/server/fit-glide.mjs
var G = 9.81;
var profH = (p, s) => {
  const x = Math.max(0, s / p.step_m), i = Math.min(Math.floor(x), p.h.length - 2), u = x - i;
  return p.h[i] + u * (p.h[i + 1] - p.h[i]);
};
function simTimes(v0, mu, k, Ls, prof, ds = 0.5) {
  let v2 = v0 * v0, t = 0, s = 0;
  const out = [];
  const Lmax = Ls[Ls.length - 1];
  let next = 0;
  while (s < Lmax - 1e-9) {
    const step = Math.min(ds, Ls[next] - s);
    const slope = (profH(prof, s + step) - profH(prof, s)) / step;
    t += step / Math.sqrt(v2);
    v2 += 2 * step * (-G * slope - mu * G - k * v2);
    if (v2 < 0.05) return Ls.map(() => Infinity);
    s += step;
    if (s >= Ls[next] - 1e-9) {
      out.push(t);
      next++;
    }
  }
  while (out.length < Ls.length) out.push(t);
  return out;
}
function fitMu(v0, T, k, L, prof) {
  let lo = -0.3, hi = 0.4;
  for (let i = 0; i < 45; i++) {
    const m = (lo + hi) / 2;
    if (simTimes(v0, m, k, [L], prof)[0] < T) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

// preview/server/normalize-abc.mjs
var median = (xs) => {
  const a = [...xs].sort((a2, b) => a2 - b);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
};
function normalizeABC(runs, opt) {
  const { massKg, cdaM2, rho } = opt;
  if (![massKg, cdaM2, rho].every((v) => Number.isFinite(v) && v > 0)) throw Error("Invalid model parameters");
  const good = runs.filter((r) => r.entryMps !== null && Number.isFinite(r.entryMps) && r.entryMps > 0 && Number.isFinite(r.acS) && r.acS > 0 && Number.isFinite(r.gpsErrorM) && r.gpsErrorM <= 10 && Number.isFinite(r.abM + r.bcM) && r.abM > 0 && r.bcM > 0);
  const result = Object.fromEntries(runs.map((r) => [r.run, null]));
  const model = { version: "abc-physics-v1", massKg, cdaM2, rho };
  if (!good.length) return { status: "insufficient", result, model };
  const L = median(good.map((r) => r.abM + r.bcM)), vref = opt.referenceEntryMps ?? median(good.map((r) => r.entryMps));
  if (!Number.isFinite(vref) || vref <= 0 || L < 10 || L > 5e3) throw Error("Invalid reference");
  const n = Math.ceil(L / 2), step = L / n;
  const profiles = good.filter((r) => Math.abs((r.abM + r.bcM) / L - 1) <= 0.05).flatMap((r) => {
    const p = r.profile;
    if (p.length < 2 || p.some((x, i) => x.distanceM === null || x.altitudeM === null || !Number.isFinite(x.distanceM) || !Number.isFinite(x.altitudeM) || i > 0 && x.distanceM <= p[i - 1].distanceM)) return [];
    const length = p.at(-1).distanceM;
    if (Math.abs(length / (r.abM + r.bcM) - 1) > 0.02 || Math.abs(p[0].distanceM) > 0.1) return [];
    const h = Array.from({ length: n + 1 }, (_, i) => {
      const d = i / n * length;
      const j = p.findIndex((x) => x.distanceM >= d);
      if (j <= 0) return p[0].altitudeM;
      const a = p[j - 1], b = p[j];
      return a.altitudeM + (b.altitudeM - a.altitudeM) * (d - a.distanceM) / (b.distanceM - a.distanceM);
    });
    return [h.map((x) => x - h[0])];
  });
  if (profiles.length < 3) return { status: "insufficient_profile", result, model };
  const profile = { step_m: step, h: Array.from({ length: n + 1 }, (_, i) => median(profiles.map((p) => p[i]))) };
  const k = rho * cdaM2 / (2 * massKg);
  const fittedMus = [];
  const eligible = [];
  for (const r of good) {
    if (Math.abs((r.abM + r.bcM) / L - 1) > 0.05) continue;
    const mu = fitMu(r.entryMps, r.acS, k, L, profile);
    const fitted = simTimes(r.entryMps, mu, k, [L], profile)[0];
    const normalized = simTimes(vref, mu, k, [L], profile)[0];
    if (Number.isFinite(normalized) && Math.abs(fitted - r.acS) <= 0.1) {
      result[r.run] = normalized;
      fittedMus.push(mu);
      eligible.push(r);
    }
  }
  const glide = {};
  const referenceMu = fittedMus.length >= 3 ? median(fittedMus) : null;
  for (const r of eligible) {
    const a = r.abS, b = r.bcS;
    if (a === void 0 || b === void 0 || ![a, b].every((x) => Number.isFinite(x) && x > 0) || Math.abs(a + b - r.acS) > 0.03) continue;
    const relative = 100 * (r.bcM / b) / (r.abM / a);
    const split = L * r.abM / (r.abM + r.bcM);
    const times = referenceMu === null ? [] : simTimes(r.entryMps, referenceMu, k, [split, L], profile);
    const expected = times.length === 2 && times.every(Number.isFinite) && times[0] > 0 && times[1] > times[0] ? 100 * ((L - split) / (times[1] - times[0])) / (split / times[0]) : null;
    glide[r.run] = { relative, expected, corrected: expected !== null && expected > 0 ? 100 * relative / expected : null };
  }
  return { status: fittedMus.length ? "provisional" : "insufficient", result, model, referenceEntryMps: vref, courseLengthM: L, profile, glide, referenceMu };
}

// preview/isolated.mjs
function mount(root, { skid, garmin, bridge, model, host, fetcher = fetch }) {
  if (!host?.browser && skid === garmin || new URL(bridge).protocol !== "https:")
    throw Error("Invalid isolated configuration");
  let epoch = 0, controller;
  function clear() {
    epoch++;
    controller?.abort();
    root.replaceChildren();
    root.textContent = "Session avslutad";
  }
  const subs = (host?.browser ? [] : host?.linkedOwner ? [garmin] : [skid, garmin]).map(
    (c) => c.auth.onAuthStateChange((event) => {
      if (!["INITIAL_SESSION", "TOKEN_REFRESHED"].includes(event)) clear();
    }).data.subscription
  );
  const destroy = () => {
    clear();
    subs.forEach((s) => s.unsubscribe());
    window.removeEventListener("pagehide", destroy);
  };
  if (!host?.browser) window.addEventListener("pagehide", destroy);
  function el(parent, tag, text = "") {
    const e = document.createElement(tag);
    e.textContent = text;
    parent.append(e);
    return e;
  }
  function input(parent, name, type = "text") {
    const e = el(el(parent, "label", name), "input");
    e.type = type;
    return e;
  }
  function select(parent, name, items) {
    const e = el(el(parent, "label", name), "select");
    for (const [id, title] of items) e.add(new Option(title, id));
    return e;
  }
  async function start() {
    clear();
    const version = epoch;
    controller = new AbortController();
    const signal = controller.signal;
    const guard = () => {
      if (version !== epoch) throw Error("Expired");
    };
    const view = document.createElement("main");
    root.replaceChildren(view);
    const status = el(view, "p", "Verifierar sessioner\u2026");
    const exit = el(view, "button", host?.local ? "Avsluta test" : "Logga ut");
    if (host?.browser)
      exit.remove();
    else exit.className = "exit";
    if (!host?.browser) {
      const actions = el(view, "div");
      actions.className = "sessionBar";
      actions.append(status, exit);
    }
    exit.onclick = () => {
      if (host) return host.logout();
      destroy();
      Promise.allSettled(
        [skid, garmin].map((c) => c.auth.signOut({ scope: "local" }))
      );
    };
    try {
      let openTab = function(index) {
        panels.forEach((p, i) => {
          p.hidden = i !== index;
          tabs[i].setAttribute("aria-pressed", String(index === i));
        });
        window.scrollTo(0, 0);
      }, localDay = function(offset) {
        const d = /* @__PURE__ */ new Date();
        d.setDate(d.getDate() + offset);
        return [
          d.getFullYear(),
          String(d.getMonth() + 1).padStart(2, "0"),
          String(d.getDate()).padStart(2, "0")
        ].join("-");
      }, editor = function(a, s) {
        const n = s.normalization_snapshot;
        const quick = el(a, "details");
        quick.className = "quickNote";
        a.querySelector(".insights").after(quick);
        el(
          quick,
          "summary",
          n.observation ? "\xC4ndra observation" : "L\xE4gg till observation"
        );
        const box = el(a, "details");
        el(box, "summary", "\xD6ppna och komplettera test");
        const msg = el(box, "p");
        msg.role = "status";
        const menus = {};
        for (const [key2, label, options] of [
          [
            "snow_type",
            "Sn\xF6typ",
            {
              natural: "Natursn\xF6",
              artificial: "Konstsn\xF6",
              mixed: "Blandsn\xF6",
              fresh: "Nysn\xF6",
              transformed: "Omvandlad sn\xF6"
            }
          ],
          [
            "snow_moisture",
            "Sn\xF6fuktighet",
            { dry: "Torr", moist: "Fuktig", wet: "V\xE5t" }
          ],
          [
            "track_condition",
            "H\xE5rdhet",
            { soft: "Mjuk", medium: "Medel", hard: "H\xE5rd", icy: "Isig" }
          ],
          [
            "track_quality",
            "Kvalitet",
            { poor: "D\xE5lig", normal: "Normal", good: "Bra" }
          ]
        ]) {
          const e = select(box, label, [
            ["", "Ok\xE4nd"],
            ...Object.entries(options)
          ]);
          e.value = s[key2] === "unknown" ? "" : s[key2] ?? "";
          menus[key2] = e;
        }
        const air = input(box, "Egen temperatur \xB0C", "number");
        air.step = "any";
        air.placeholder = "Tomt beh\xE5ller sparat v\xE4rde";
        const controls = {};
        for (const r of s.test_results) {
          const id = r.ski_pair_id;
          if (controls[id]) continue;
          const group = el(box, "details");
          el(group, "summary", lookup(id) + " \xB7 preparering");
          controls[id] = {};
          for (const [key2, title] of Object.entries({
            wax: "Valla",
            grind: "Slipning",
            structure: "Struktur"
          })) {
            const e = input(group, title);
            e.maxLength = 120;
            e.defaultValue = r.preparation_snapshot?.[key2] ?? "";
            controls[id][key2] = e;
          }
        }
        const time2 = input(
          box,
          "Teststart i enhetens tidszon",
          "datetime-local"
        );
        const end = input(
          box,
          "Frivilligt testslut f\xF6r timv\xE4der, enhetens tidszon",
          "datetime-local"
        );
        const chips = el(quick, "div");
        chips.className = "chips";
        const note = el(el(quick, "label", "Egen observation"), "textarea");
        note.rows = 3;
        note.maxLength = 400;
        note.value = n.observation ?? "";
        for (const label of [
          "Sugmotst\xE5nd",
          "F\xF6r\xE4ndrad sn\xF6",
          "F\xF6rs\xE4mrat glid"
        ]) {
          const button = el(chips, "button", label);
          button.onclick = () => {
            const lines = note.value.split("\n").filter(Boolean);
            const next = (lines.includes(label) ? lines.filter((l) => l !== label) : [...lines, label]).join("\n");
            if (next.length <= 400) note.value = next;
            else note.focus();
          };
        }
        const saveNote = el(quick, "button", "Spara observation");
        const feedback = el(quick, "small");
        feedback.role = "status";
        saveNote.onclick = async () => {
          saveNote.disabled = true;
          try {
            const value = note.value.trim();
            await host.revise({
              sessionId: s.id,
              version: s.revisions.length,
              observation: value
            });
            await refresh();
            if (history.find((x) => x.id === s.id)?.normalization_snapshot?.observation !== value)
              throw Error();
            status.textContent = value ? "Observation sparad" : "Observation borttagen";
            status.scrollIntoView({ block: "center" });
          } catch (error) {
            saveNote.disabled = false;
            feedback.textContent = error.status === 409 ? "Testet har \xE4ndrats. L\xE4s om historiken." : "Kunde inte bekr\xE4fta sparandet. L\xE4s om historiken.";
          }
        };
        if (n.fullSession) {
          time2.parentElement.hidden = end.parentElement.hidden = true;
        }
        if (n.weatherEnd) {
          const d = new Date(n.weatherEnd);
          end.value = new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
        }
        const prior = n.autoStart ?? n.weatherInstant ?? (!n.approvedABC ? s.tested_at : null);
        if (prior) {
          const d = new Date(prior);
          time2.value = new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
        } else {
          time2.min = s.tested_at.slice(0, 10) + "T00:00";
          time2.max = s.tested_at.slice(0, 10) + "T23:59";
          el(
            box,
            "small",
            "Garmin gav bara datum. Ange klockslag f\xF6r " + s.tested_at.slice(0, 10) + "."
          );
        }
        el(
          box,
          "small",
          "V\xE4der h\xE4mtas fr\xE5n Open-Meteo med avrundad plats (0,01\xB0). Egen temperatur har f\xF6retr\xE4de."
        );
        const save = el(box, "button", "Spara \xE4ndringar"), retry = el(box, "button", "Spara och h\xE4mta v\xE4der");
        if (n.fullSession) retry.hidden = true;
        async function submit(weather) {
          if (weather && (!time2.value || !time2.checkValidity())) {
            msg.textContent = "Ange testets datum och tid.";
            time2.focus();
            return;
          }
          if (weather && end.value && (!(end.valueAsNumber > time2.valueAsNumber) || end.valueAsNumber - time2.valueAsNumber > 23 * 36e5)) {
            msg.textContent = "Ange ett slut inom 23 timmar efter start.";
            return;
          }
          const prep = {};
          for (const [id, entries] of Object.entries(controls))
            if (Object.values(entries).some((e) => e.value !== e.defaultValue))
              prep[id] = Object.fromEntries(
                Object.entries(entries).map(([k, e]) => [k, e.value])
              );
          save.disabled = retry.disabled = true;
          try {
            await host.revise({
              sessionId: s.id,
              version: s.revisions.length,
              end: weather && end.value ? new Date(end.value).toISOString() : void 0,
              fields: Object.fromEntries(
                Object.entries(menus).map(([k, e]) => [
                  k,
                  e.value || (["track_condition", "snow_type"].includes(k) ? "unknown" : null)
                ])
              ),
              air: air.value === "" ? void 0 : air.valueAsNumber,
              prep,
              weather,
              instant: weather ? new Date(time2.value).toISOString() : void 0
            });
            await refresh();
            status.textContent = "\xC4ndringar sparade";
            openTab(1);
          } catch (e) {
            save.disabled = retry.disabled = false;
            msg.textContent = e.status === 409 ? "Nyare \xE4ndring finns. L\xE4s om historiken." : "Kontrollera v\xE4rdena och f\xF6rs\xF6k igen.";
            msg.scrollIntoView();
          }
        }
        save.onclick = () => submit(false);
        retry.onclick = () => submit(true);
        const log = el(box, "details");
        el(log, "summary", "\xC4ndringshistorik \xB7 " + s.revisions.length);
        for (const { at, patch } of s.revisions.slice().reverse()) {
          el(
            log,
            "p",
            new Date(at).toLocaleString("sv-SE") + " \xB7 " + fmt2(patch.fields.air_temp_c) + " \xB0C \xB7 " + [
              patch.fields.snow_type,
              patch.fields.snow_moisture,
              patch.fields.track_condition,
              patch.fields.track_quality
            ].filter(Boolean).join(" \xB7 ")
          );
          for (const [id, p] of Object.entries(patch.prep))
            el(
              log,
              "small",
              lookup(id) + " \xB7 " + Object.values(p).map((v) => v || "\u2013").join(" / ")
            );
          if (patch.meta.weather)
            el(
              log,
              "small",
              describeWeather(
                patch.meta.weather,
                void 0,
                Intl.DateTimeFormat().resolvedOptions().timeZone
              )
            );
        }
      }, render = function() {
        for (const node of output.querySelectorAll("details[data-pair]")) {
          if (node.open) expanded.add(node.dataset.pair);
          else expanded.delete(node.dataset.pair);
        }
        output.replaceChildren();
        historyRef.value = ref.value;
        selectedPair.onchange();
        const matches = (r) => !prepFilter.value.trim() || ["wax", "grind", "structure"].some(
          (k) => String(r.preparation_snapshot?.[k] ?? "").toLowerCase().includes(prepFilter.value.trim().toLowerCase())
        );
        for (const s of history) {
          if (wet.value && s.snow_moisture !== wet.value || qualityFilter.value && s.track_quality !== qualityFilter.value || !s.test_results.some(
            (r) => (!ski.value || r.ski_pair_id === ski.value) && matches(r)
          ) || course.value && course.value !== (s.legacy ? "legacy" : s.course_id) || day.value && !s.tested_at.startsWith(day.value) || snow2.value && s.snow_type !== snow2.value || temp.value !== "" && s.air_temp_c !== temp.valueAsNumber || ski.value && !s.test_results.some((r) => r.ski_pair_id === ski.value))
            continue;
          const a = el(output, "article");
          el(
            a,
            "h3",
            s.tested_at.slice(0, 10) + " \xB7 " + s.test_results.length + " glid\xE5k"
          );
          el(
            a,
            "p",
            s.session_name + " \xB7 " + ({
              unknown: "Ok\xE4nd sn\xF6typ",
              natural: "Natursn\xF6",
              artificial: "Konstsn\xF6",
              mixed: "Blandsn\xF6",
              fresh: "Nysn\xF6",
              transformed: "Omvandlad sn\xF6"
            }[s.snow_type] ?? s.snow_type) + " \xB7 " + fmt2(s.air_temp_c) + " \xB0C"
          );
          if (s.legacy) {
            sectionView(
              a,
              s,
              commonReference(history, ref.value),
              lookup,
              ski.value ? /* @__PURE__ */ new Set([ski.value]) : null
            );
            continue;
          }
          const n = s.normalization_snapshot;
          const insights = el(a, "div");
          insights.className = "insights";
          if (n?.observation)
            insights.after(el(a, "p", "Egen observation \xB7 " + n.observation));
          if (n?.hours?.length) {
            const h = el(a, "details");
            el(
              h,
              "summary",
              "Passv\xE4der \xB7 timv\xE4rden, lokala avvikelser m\xF6jliga"
            );
            const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
            const clock = (t) => new Date(t).toLocaleString("sv-SE", {
              dateStyle: "short",
              timeStyle: "medium"
            });
            if (n.autoStart)
              el(
                h,
                "p",
                n.timingSource + " \xB7 " + clock(n.autoStart) + " \u2013 " + clock(n.autoEnd) + " \xB7 " + zone
              );
            for (const item of n.hours) {
              el(
                h,
                "p",
                item.weather ? describeWeather(item.weather, void 0, zone) : clock(item.hour) + " \xB7 v\xE4der saknas"
              );
              for (const r of s.test_results) {
                const start2 = n.starts?.[r.test_order];
                if (Math.floor(Date.parse(start2) / 36e5) === Math.floor(Date.parse(item.hour) / 36e5))
                  el(
                    h,
                    "small",
                    "\xC5k " + r.test_order + " \xB7 " + lookup(r.ski_pair_id) + " \xB7 " + clock(start2)
                  );
              }
            }
          } else if (n)
            el(
              a,
              "small",
              "Fullst\xE4ndiga timv\xE4rden saknas. Om \xE5ktider inte kan h\xE4mtas kan du ange passets tider i redigeringen."
            );
          if (host?.revise && n && !s.archivedFit) {
            if (!n.weather && n.approvedABC)
              el(
                a,
                "small",
                n.weatherInstant ? "V\xE4der saknas. F\xF6rs\xF6k igen under \xD6ppna och komplettera test." : "V\xE4der saknas \xB7 ange teststart under \xD6ppna och komplettera test."
              );
            editor(a, s);
          }
          if (s.archivedFit) {
            el(a, "small", "Garmin FIT \xB7 omr\xE4knat med samma fysikmodell. A\u2013B " + fmt2(s.test_results[0].gps.abM, 2) + " m \xB7 B\u2013C " + fmt2(s.test_results[0].gps.bcM, 2) + " m \xB7 sn\xF6 " + fmt2(s.snow_temp_c) + " \xB0C. Preparering saknas.");
          }
          if (n?.approvedABC || s.archivedFit)
            insights.before(
              el(
                a,
                "small",
                "\xC5k i block \xB7 sp\xE5rf\xF6r\xE4ndringar kan p\xE5verka resultatet."
              )
            );
          if (n?.weather || n?.weatherStatus || n?.temperatureSource) {
            const source = el(a, "details");
            el(source, "summary", "V\xE4derk\xE4lla och m\xE4tning");
            if (n.weatherStatus)
              el(source, "small", "Open-Meteo \xB7 " + n.weatherStatus);
            if (n?.weather)
              el(
                source,
                "small",
                describeWeather(
                  n.weather,
                  n.temperatureSource,
                  Intl.DateTimeFormat().resolvedOptions().timeZone
                )
              );
            else if (n?.temperatureSource)
              el(
                source,
                "small",
                {
                  measured: "Uppm\xE4tt med termometer",
                  manual: "Manuellt angiven temperatur",
                  missing: "V\xE4derdata saknas"
                }[n.temperatureSource] ?? ""
              );
          }
          if (host?.profiles) {
            const graph = el(a, "details");
            el(graph, "summary", "J\xE4mf\xF6r sparade kurvor");
            let loaded = false;
            graph.ontoggle = async () => {
              if (!graph.open || loaded) return;
              loaded = true;
              const status2 = el(graph, "small", "H\xE4mtar profiler\u2026");
              try {
                const runs = s.archivedFit ? archivedProfiles(s) : await host.profiles(s.id);
                guard();
                if (!runs.length) throw Error();
                status2.textContent = "Gemensam skala \xB7 visa eller d\xF6lj skidpar";
                overlay(
                  graph,
                  runs,
                  runs.map((r) => ({ value: r.ski_pair_id })),
                  pairs
                );
              } catch {
                status2.textContent = "Kunde inte l\xE4sa profilerna.";
              }
            };
          }
          const results = s.test_results.map((row) => ({
            row,
            preparation: row.preparation_snapshot
          }));
          const groups = /* @__PURE__ */ new Map();
          for (const { row: r } of results) {
            if (!groups.has(r.ski_pair_id)) groups.set(r.ski_pair_id, []);
            groups.get(r.ski_pair_id).push(r);
          }
          const panelsByPair = /* @__PURE__ */ new Map();
          for (const [id, runs] of groups) {
            const details = el(a, "details");
            panelsByPair.set(id, details);
            details.dataset.pair = JSON.stringify([
              s.id ?? s.garmin_activity_id,
              id
            ]);
            details.open = expanded.has(details.dataset.pair);
            const mean = (key2) => {
              const values = runs.map((r) => r[key2]).filter(
                (v) => v != null && v !== "" && Number.isFinite(Number(v))
              ).map(Number);
              return values.length ? values.reduce((x, y) => x + y, 0) / values.length : null;
            };
            el(
              details,
              "summary",
              lookup(id) + " \xB7 " + runs.length + " \xE5k \xB7 " + fmt2(mean("elapsed_seconds"), 2) + " s \xB7 r\xE5 medeltid"
            );
            el(
              details,
              "p",
              "Medel ing\xE5ngsfart: " + fmt2(mean("entry_speed_kmh"), 1) + " km/h \xB7 r\xE5a m\xE4tv\xE4rden"
            );
            if (s.archivedFit) {
              const orig = el(details, "details");
              el(orig, "summary", "Manuella original och GPS-tider");
              for (const r of runs) el(orig, "p", "\xC5k " + r.ordinal + " \xB7 manuellt " + fmt2(r.abS, 2) + " + " + fmt2(r.bcS, 2) + " s \xB7 GPS " + fmt2(r.gps.abS, 2) + " + " + fmt2(r.gps.bcS, 2) + " s");
            }
            const raw = runs.map((r) => r.elapsed_seconds).filter(Number.isFinite);
            const sd = raw.length > 1 ? Math.sqrt(
              raw.reduce(
                (sum, t) => sum + (t - mean("elapsed_seconds")) ** 2,
                0
              ) / (raw.length - 1)
            ) : null;
            el(
              details,
              "p",
              "R\xE5tid \xB7 SD " + fmt2(sd, 3) + " s \xB7 SE " + fmt2(sd === null ? null : sd / Math.sqrt(raw.length), 3) + " s"
            );
            for (const r of runs)
              el(
                details,
                "div",
                "\xC5k " + r.test_order + " \xB7 " + fmt2(r.elapsed_seconds, 2) + " s \xB7 " + fmt2(r.entry_speed_kmh, 1) + " km/h" + (r.exclusion_reason ? " \xB7 " + r.exclusion_reason : "")
              );
          }
          if (!s.test_results.length || !n?.result || !n.model?.version || !(n.referenceEntryMps > 0) || results.every(({ row }) => !row.valid_for_comparison)) {
            el(a, "small", "Prelimin\xE4r normalisering \xB7 j\xE4mf\xF6relse sp\xE4rrad");
            continue;
          }
          const compared = comparison(
            { source: { courseId: s.course_id }, results, normalization: n },
            ref.value
          );
          const base = compared.find((g) => g.skiId === ref.value);
          sessionView(insights, compared, groups, ref.value, n, pairs, lookup);
          if (!base || base.n < 3) {
            for (const g of compared.filter((g2) => g2.n >= 3)) {
              const switchRef = el(insights, "button", "Anv\xE4nd " + lookup(g.skiId) + " som referens");
              switchRef.onclick = () => {
                ref.value = g.skiId;
                render();
              };
            }
          }
          for (const g of compared) {
            const panel = panelsByPair.get(g.skiId), score = glide22(g, base), t = trend(groups.get(g.skiId), n);
            el(
              panel,
              "strong",
              score ? "GI22.0 " + fmt2(score.index, 2) + " \xB7 SE " + fmt2(score.se, 2) : "Index saknas"
            );
            el(
              panel,
              "p",
              "Samma \xE5k \xB7 r\xE5 / normaliserad SD " + fmt2(t.raw.sd, 3) + " / " + fmt2(t.norm.sd, 3) + " s \xB7 korrelation med ing\xE5ngsfart " + fmt2(t.raw.r, 2) + " / " + fmt2(t.norm.r, 2)
            );
            el(
              panel,
              "p",
              (g === base ? "Referens\xE5k \xB7 " : "") + "Sista halvan minus f\xF6rsta (minst tv\xE5 per halva) \xB7 r\xE5 / normaliserad " + fmt2(t.raw.delta, 2) + " / " + fmt2(t.norm.delta, 2) + " s. Sp\xE5r och skidor kan b\xE5da p\xE5verka."
            );
            for (const r of t.data)
              el(
                panel,
                "div",
                "#" + r.order + " \xB7 " + (n.starts?.[r.order] ?? "tid saknas") + " \xB7 " + fmt2(r.v) + " km/h \xB7 " + fmt2(r.t, 2) + " \u2192 " + fmt2(r.y, 2) + " s"
              );
            el(
              panelsByPair.get(g.skiId),
              "p",
              lookup(g.skiId) + " \xB7 normaliserad medeltid " + fmt2(g.mean, 2) + " s \xB7 SE " + fmt2(g.sd === null ? null : g.sd / Math.sqrt(g.n), 3) + " s \xB7 " + fmt2(score?.index, 2) + " GI \xB7 " + g.n + " \xE5k \xB7 SD " + fmt2(g.sd, 2) + " s"
            );
          }
        }
        if (host) {
          race.replaceChildren();
          raceView(
            race,
            history,
            ref.value,
            skis,
            models,
            host.forecast,
            host.race,
            host.locations
          );
        }
        if (!output.children.length) el(output, "p", "Inga tester");
      }, show = function(x, testedAt) {
        const c = courses.find((c2) => c2.id === x.courseId);
        if (!c || !x.runs.length || history.some(
          (h) => h.course_id === c.id && h.garmin_activity_id === x.activityId
        ))
          return;
        const card = el(review, "article");
        el(card, "h2", c.name + " \xB7 " + testedAt);
        if (x.activityStart)
          el(
            card,
            "p",
            "Automatiskt h\xE4mtat fr\xE5n Garmin \xB7 " + x.runs.length + " glid\xE5k. Kontrollera \xE5ken och v\xE4lj skidpar f\xF6re lagring."
          );
        if (host?.synthetic)
          el(
            card,
            "small",
            testedAt.endsWith("-04") ? "Kontrollfall med lika tider" : "Varierade syntetiska \xE5k. Den 4 februari har lika tider."
          );
        const identity2 = el(card, "div");
        identity2.className = "duo";
        const athlete = select(
          identity2,
          "\xC5kare",
          athletes.map((a, i) => [
            a.id,
            a.name ?? "\xC5kare " + (i + 1) + " \xB7 " + a.id.slice(-6)
          ])
        );
        const discipline = select(identity2, "Stil", [
          ["classic", "Klassiskt"],
          ["skate", "Skate"]
        ]);
        const interval = el(card, "div");
        interval.className = "duo";
        const from = input(interval, "Fr\xE5n \xE5k", "number"), to = input(interval, "Till \xE5k", "number"), pair = select(card, "Skidor", pairs);
        const apply = el(card, "button", "Tilldela intervall");
        const choices = x.runs.map(
          (r) => select(
            card,
            "\xC5k " + r.run + " \xB7 " + fmt2(r.acS, 2) + " s \xB7 " + (Number.isFinite(r.entryMps) ? fmt2(r.entryMps * 3.6) : "\u2013") + " km/h",
            [["", "V\xE4lj"], ...pairs]
          )
        );
        let redraw = () => {
        };
        if (host) {
          const graph = el(card, "details");
          el(graph, "summary", "J\xE4mf\xF6r hastighet A\u2013B\u2013C");
          el(
            graph,
            "small",
            "Gemensam skala. B och C visar medianavst\xE5nd. V\xE4lj vilka kurvor som ska visas."
          );
          redraw = overlay(graph, x.runs, choices, pairs);
        }
        const eligible = () => skis.filter(
          (s) => s.is_available === true && models.some(
            (m) => m.id === s.model_id && m.discipline === discipline.value
          )
        );
        discipline.onchange = () => {
          for (const e of [pair, ...choices]) {
            e.replaceChildren();
            if (e !== pair) e.add(new Option("V\xE4lj", ""));
            for (const s of eligible()) e.add(new Option(s.pair_code, s.id));
          }
          redraw();
        };
        if (!eligible().length && models.some((m) => m.discipline === "skate"))
          discipline.value = "skate";
        if (x.assignmentIds) discipline.value = "skate";
        discipline.onchange();
        let confirmCourse, startTime;
        if (x.proposal) {
          choices.forEach((e, i) => e.value = x.assignmentIds[i]);
          redraw();
          el(
            card,
            "p",
            "F\xF6rslag fr\xE5n Garmin-mark\xF6rer. Kontrollera punkterna och skidparen. \xC4ndrat sp\xE5r under \xE5kblocken kan p\xE5verka resultatet. Ange teststart f\xF6r timv\xE4der."
          );
          x.proposal.forEach(
            (p, i) => el(
              card,
              "p",
              "ABC"[i] + " \xB7 " + p.lat.toFixed(6) + ", " + p.lon.toFixed(6)
            )
          );
          const details = el(card, "details");
          el(details, "summary", "Deltider och GPS-avvikelse");
          el(
            details,
            "small",
            "Modellen antar 4 kg utrustning. Open-Meteo f\xE5r avrundad plats (0,01\xB0)."
          );
          for (const r of x.runs)
            el(
              details,
              "p",
              "\xC5k " + r.run + " \xB7 AB " + fmt2(r.abS, 2) + " s \xB7 BC " + fmt2(r.bcS, 2) + " s \xB7 GPS " + fmt2(r.gpsErrorM, 1) + " m"
            );
          startTime = input(
            card,
            "Teststart (lokal tid p\xE5 enheten, valfritt)",
            "time"
          );
          confirmCourse = input(
            card,
            "Jag godk\xE4nner A, B, C och \xE5kordningen f\xF6r detta test",
            "checkbox"
          );
        }
        apply.onclick = () => {
          const a = from.valueAsNumber, b = to.valueAsNumber;
          if (Number.isInteger(a) && Number.isInteger(b) && a >= 1 && a <= b && b <= choices.length)
            choices.slice(a - 1, b).forEach((e) => e.value = pair.value);
          redraw();
        };
        const conditions = el(card, "div");
        conditions.className = "conditions";
        identity2.after(conditions);
        el(conditions, "h4", "F\xF6rh\xE5llanden");
        const w = x.weather;
        el(
          conditions,
          "small",
          w && !w.error ? fmt2(w.airTempC) + " \xB0C \xB7 " + fmt2(w.windMps) + " m/s \xB7 " + fmt2(w.precipitationMm) + " mm/h" + (w.stale || w.partial ? " \xB7 Os\xE4kra v\xE4rden" : "") : "V\xE4der saknas. Ange temperatur vid behov."
        );
        const weatherInfo = el(card, "details");
        el(weatherInfo, "summary", "V\xE4derk\xE4lla och tid");
        el(
          weatherInfo,
          "small",
          describeWeather(
            w,
            void 0,
            Intl.DateTimeFormat().resolvedOptions().timeZone
          )
        );
        const snowGrid = el(conditions, "div");
        snowGrid.className = "duo";
        const airSource = select(
          conditions,
          "Temperaturk\xE4lla vid egen inmatning",
          [
            ["manual", "Manuellt angiven"],
            ["measured", "Uppm\xE4tt med termometer"]
          ]
        );
        const air = input(conditions, "Lufttemperatur \xB0C", "number"), notes = input(card, "Kommentar");
        air.step = "any";
        if (x.weather?.airTempC != null)
          air.placeholder = "Tomt anv\xE4nder " + fmt2(x.weather.airTempC) + " \xB0C";
        const menu = (label, items) => select(snowGrid, label, [
          ["", "Ok\xE4nt"],
          ...items.map((v) => [
            v,
            {
              natural: "Natursn\xF6",
              artificial: "Konstsn\xF6",
              mixed: "Blandsn\xF6",
              fresh: "Nysn\xF6",
              transformed: "Omvandlad sn\xF6",
              dry: "Torr",
              moist: "Fuktig",
              wet: "V\xE5t",
              soft: "Mjuk",
              medium: "Medel",
              hard: "H\xE5rd",
              icy: "Isig",
              poor: "D\xE5lig",
              normal: "Normal",
              good: "Bra"
            }[v] ?? v
          ])
        ]);
        const snowType = menu("Sn\xF6typ", [
          "natural",
          "artificial",
          "mixed",
          "fresh",
          "transformed"
        ]), moisture = menu("Sn\xF6fuktighet", ["dry", "moist", "wet"]), hardness = menu("H\xE5rdhet", ["soft", "medium", "hard", "icy"]), quality = menu("Kvalitet", ["poor", "normal", "good"]);
        const observation = input(
          card,
          "Frivillig observation om sugmotst\xE5nd, sn\xF6 och glid"
        );
        observation.maxLength = 400;
        const setups = pairs.map(([id, name]) => {
          const d = el(card, "details");
          el(d, "summary", name);
          const w2 = input(d, "Glidvalla"), g = input(d, "Slipning"), h = input(d, "Handstruktur");
          return () => [
            id,
            { wax: w2.value, grind: g.value, structure: h.value }
          ];
        });
        card.append(weatherInfo);
        const save = el(card, "button", "Godk\xE4nn och spara");
        save.onclick = async () => {
          save.disabled = true;
          try {
            await check();
            const selection = {
              ...x,
              course: {
                ...c,
                testDistanceM: c.test_distance_m ?? x.runs[0].bcM
              },
              testedAt,
              athleteId: athlete.value,
              discipline: discipline.value,
              registry: eligible(),
              assignments: Object.fromEntries(
                x.runs.map((r, i) => [r.run, choices[i].value])
              ),
              conditions: {
                airTempC: air.value === "" ? null : air.valueAsNumber,
                airSource: airSource.value,
                notes: notes.value,
                snowType: snowType.value,
                moisture: moisture.value,
                hardness: hardness.value,
                quality: quality.value
              },
              preparation: Object.fromEntries(setups.map((f) => f()))
            };
            const {
              conditions: conditions2,
              assignments,
              preparation,
              discipline: style,
              athleteId
            } = selection;
            const draft = host ? null : buildTestDraft({
              ...selection,
              normalization: normalizeABC(x.runs, model)
            });
            const result = host ? await host.save(
              x.ticket,
              {
                observation: observation.value,
                confirmCourse: confirmCourse?.checked,
                instant: startTime?.value ? (/* @__PURE__ */ new Date(testedAt + "T" + startTime.value)).toISOString() : void 0,
                conditions: conditions2,
                assignments,
                preparation,
                discipline: style,
                athleteId
              },
              signal
            ) : await saveTestDraft(
              {
                auth: skid.auth,
                rpc: (name, args) => {
                  guard();
                  return skid.rpc(name, args).abortSignal(signal);
                }
              },
              draft,
              uid
            );
            guard();
            card.remove();
            status.textContent = "L\xE4ser tillbaka historiken\u2026";
            for (const e of [
              ski,
              course,
              day,
              snow2,
              temp,
              wet,
              qualityFilter,
              prepFilter
            ])
              e.value = "";
            await refresh();
            guard();
            openTab(1);
            status.textContent = result.status === "saved" ? "Sparat" : "Redan sparat";
            status.scrollIntoView({ block: "nearest" });
          } catch {
            save.disabled = false;
            status.textContent = "Kontrollera val och historik. Lagring eller \xE5terl\xE4sning kunde inte bekr\xE4ftas.";
          }
        };
      };
      async function identity(c) {
        const { data, error } = await c.auth.getUser().catch(() => ({ error: true }));
        guard();
        if (error || !data?.user?.id) {
          clear();
          throw Error();
        }
        return data.user.id;
      }
      const uid = host?.linkedOwner ?? await identity(skid), gid = host?.browser ? null : await identity(garmin);
      async function check() {
        if (!host?.linkedOwner && await identity(skid) !== uid || !host?.browser && await identity(garmin) !== gid) {
          clear();
          throw Error();
        }
        guard();
      }
      async function rows(table, fields) {
        const { data, error } = host ? { data: await host.rows(table, signal) } : await skid.from(table).select("created_by," + fields).eq("created_by", uid).limit(500).abortSignal(signal);
        guard();
        if (error || !Array.isArray(data) || data.length >= 500 || data.some((x) => x.created_by !== uid))
          throw Error();
        return data;
      }
      const skis = await rows(
        "ski_pairs",
        "id,pair_code,is_available,model_id"
      ), models = await rows("ski_models", "id,discipline"), courses = (await rows("test_courses", "id,name,is_active,test_distance_m")).filter((x) => x.is_active), athletes = await rows("athletes", "id");
      const pairs = skis.map((x) => [x.id, x.pair_code]);
      const lookup = (id) => skis.find((x) => x.id === id)?.pair_code ?? "Tidigare par";
      const all = [["", "Alla"]];
      const nav = el(view, "nav"), test = el(view, "section"), past = el(view, "section"), race = el(view, "section");
      const individual = el(view, "section");
      const panels = [test, past, race, individual];
      const tabs = ["Glidtest", "Historik", "Inf\xF6r loppet", "Skidhistorik"].map(
        (label, i) => {
          const b = el(nav, "button", label);
          b.onclick = () => openTab(i);
          return b;
        }
      );
      if (host?.courses) {
        const panel = el(view, "section");
        const button = el(nav, "button", "Testbackar");
        button.style.gridColumn = "1 / -1";
        const index = panels.length;
        tabs.push(button);
        panels.push(panel);
        button.onclick = () => openTab(index);
        host.courses(panel, courses, (c) => {
          guard();
          courses.push(c);
          course.add(new Option(c.name, c.id));
          search.disabled = false;
          status.textContent = "";
        });
      }
      openTab(0);
      status.role = "status";
      const date = input(test, "S\xF6kdatum", "date");
      date.value = host?.synthetic ? "2026-02-01" : localDay(0);
      const days = el(test, "div");
      days.className = "duo";
      const today = el(days, "button", "Idag"), yesterday = el(days, "button", "Ig\xE5r");
      const search = el(test, "button", "Hitta glidtester");
      const review = el(test, "section");
      const changed = () => {
        review.replaceChildren();
        status.textContent = "";
      };
      date.oninput = date.onchange = changed;
      today.onclick = () => {
        date.value = localDay(0);
        changed();
      };
      yesterday.onclick = () => {
        date.value = localDay(-1);
        changed();
      };
      const bar = el(past, "div");
      bar.className = "duo filters";
      const ref = select(bar, "Referenspar", pairs);
      const hint = el(
        past,
        "small",
        "V\xE4lj ett par som k\xF6rts i alla test du vill j\xE4mf\xF6ra. Det f\xE5r index 100. \xD6vriga par j\xE4mf\xF6rs med det i varje pass."
      );
      const filters = el(past, "details");
      el(filters, "summary", "Filtrera tester");
      filters.append(hint);
      bar.append(filters);
      const ski = select(filters, "Skidpar", [...all, ...pairs]), course = select(filters, "Bana", [
        ...all,
        ...courses.map((c) => [c.id, c.name])
      ]), day = input(filters, "Datum", "date"), snow2 = select(filters, "Sn\xF6typ", [
        ...all,
        ["natural", "Natursn\xF6"],
        ["artificial", "Konstsn\xF6"],
        ["mixed", "Blandsn\xF6"],
        ["fresh", "Nysn\xF6"],
        ["transformed", "Omvandlad sn\xF6"]
      ]), temp = input(filters, "Lufttemperatur \xB0C", "number");
      const wet = select(filters, "Sn\xF6fuktighet", [
        ...all,
        ["dry", "Torr"],
        ["moist", "Fuktig"],
        ["wet", "V\xE5t"]
      ]), qualityFilter = select(filters, "Sp\xE5rkvalitet", [
        ...all,
        ["poor", "D\xE5lig"],
        ["normal", "Normal"],
        ["good", "Bra"]
      ]), prepFilter = input(filters, "Preparering (valla, slip eller struktur)");
      const pick = el(individual, "div");
      pick.className = "duo";
      const selectedPair = select(pick, "V\xE4lj skidpar", pairs);
      const historyRef = select(pick, "Referenspar", pairs);
      if (pairs.length > 1) selectedPair.selectedIndex = 1;
      const profile = el(individual, "section");
      selectedPair.onchange = () => skiView(profile, history, selectedPair.value, ref.value, pairs, lookup);
      historyRef.onchange = () => {
        ref.value = historyRef.value;
        render();
      };
      const output = el(past, "section");
      let history = [], initialReference = true;
      const expanded = /* @__PURE__ */ new Set();
      for (const e of [
        ref,
        ski,
        course,
        day,
        snow2,
        temp,
        wet,
        qualityFilter,
        prepFilter
      ])
        e.oninput = render;
      async function refresh() {
        const data = await rows(
          "test_sessions",
          "id,course_id,session_name,tested_at,garmin_activity_id,snow_type,air_temp_c,normalization_snapshot,test_results(created_by,ski_pair_id,test_order,elapsed_seconds,entry_speed_kmh,valid_for_comparison,preparation_snapshot)"
        );
        const seen = /* @__PURE__ */ new Set();
        history = data.map(fitHistory).filter((s) => {
          if (s.test_results.some((r) => r.created_by !== uid)) throw Error();
          const key2 = s.garmin_activity_id ? s.course_id + "/" + String(s.garmin_activity_id).replace(/^0+(?=\d)/, "") : s.id;
          if (seen.has(key2)) return false;
          seen.add(key2);
          return true;
        });
        if (initialReference && history.some((s) => s.archivedFit)) {
          initialReference = false;
          const coverage = (key2) => history.reduce((score, s) => {
            const usable = s.test_results.filter((r) => r.ski_pair_id === key2 && r.valid_for_comparison && s.normalization_snapshot?.result?.[r.test_order] > 0);
            return score + (usable.length >= 3 ? history.length + 1 + Number(!!s.archivedFit) : 0);
          }, 0);
          const best = pairs.map(([key2]) => key2).sort((a, b) => coverage(b) - coverage(a))[0];
          if (best && coverage(best) > coverage(ref.value)) ref.value = best;
          if (selectedPair.value === ref.value && pairs.length > 1)
            selectedPair.value = pairs.find(([key2]) => key2 !== ref.value)[0];
          const linked = new Set(history.flatMap((s) => s.test_results.map((r) => r.athlete_id)));
          if (linked.size === 1) athletes.sort((a, b) => Number(linked.has(b.id)) - Number(linked.has(a.id)));
        }
        if (history.some((s) => s.legacy) && !course.querySelector('option[value="legacy"]')) course.add(new Option("\xC4ldre pass \xB7 delstr\xE4ckor", "legacy"));
        render();
      }
      await refresh();
      await check();
      if (history.length) openTab(1);
      status.textContent = courses.length ? host?.local ? "Lokal demo \xB7 v\xE4lj 1\u20134 februari 2026" : host?.linkedOwner ? "" : "Separata sessioner verifierade" : "Ingen aktiv A\u2013B\u2013C-bana. Registrera en testbana f\xF6re s\xF6kning.";
      search.disabled = !courses.length;
      search.onclick = () => runSearch();
      async function runSearch(upload) {
        const testedAt = date.value;
        if (!testedAt) {
          status.textContent = "V\xE4lj ett giltigt s\xF6kdatum.";
          return;
        }
        date.disabled = today.disabled = yesterday.disabled = true;
        search.disabled = true;
        review.replaceChildren();
        try {
          await check();
          const bearer = async (c) => {
            const { data, error } = await c.auth.getSession();
            guard();
            if (error || !data.session?.access_token) throw Error();
            return "Bearer " + data.session.access_token;
          };
          const headers = {
            ...host?.browser ? {} : { authorization: await bearer(garmin) },
            ...host?.linkedOwner ? {} : { "x-skid-session": await bearer(skid) },
            "content-type": "application/json"
          };
          guard();
          const r = await fetcher(bridge, {
            method: "POST",
            headers,
            body: JSON.stringify({
              date: testedAt,
              ...host?.synthetic === false || host?.browser ? { zone: Intl.DateTimeFormat().resolvedOptions().timeZone } : {},
              ...upload
            }),
            redirect: "error",
            cache: "no-store",
            signal
          });
          guard();
          if (r.status === 429) {
            status.textContent = "Anropsgr\xE4ns n\xE5dd. V\xE4nta " + (await r.json()).retryAfter + " sekunder.";
            return;
          }
          if ([401, 403].includes(r.status)) {
            clear();
            return;
          }
          if (!r.ok) throw Error();
          const body = await r.json();
          await check();
          body.candidates.forEach((x) => show(x, testedAt));
          for (const row of body.files ?? []) {
            const box = el(review, "article");
            el(box, "h2", "Garmin \xB7 " + row.startLocal.slice(11, 16));
            el(
              box,
              "p",
              {
                unavailable: "GPS-tj\xE4nsten \xE4r inte aktiverad. F\xF6r det h\xE4r passet beh\xF6vs originalfilen.",
                download: "Aktiviteten hittades men FIT-filen kunde inte h\xE4mtas och verifieras. F\xF6rs\xF6k igen eller v\xE4lj Garmin-originalet.",
                parse: "FIT-filen h\xE4mtades men kunde inte tolkas.",
                analysis: "FIT-filen l\xE4stes men GPS-analysen misslyckades.",
                noGps: "FIT-filen saknar l\xE4sbara GPS-punkter.",
                unrecognized: "Ingen registrerad testbacke k\xE4ndes igen. Inget komplett \xE5k genom A, B och C hittades.",
                single: "Ett komplett GPS-\xE5k hittades p\xE5 en registrerad bana. Minst tv\xE5 kr\xE4vs p\xE5 samma bana.",
                runs: "F\xE4rre \xE4n tv\xE5 kompletta GPS-\xE5k p\xE5 registrerad bana.",
                course: "GPS-sp\xE5ret kunde inte kopplas till exakt en registrerad testbacke."
              }[row.reason] ?? "Aktiviteten hittades men FIT-h\xE4mtning eller GPS-analys misslyckades. F\xF6rs\xF6k igen eller anv\xE4nd reservimport."
            );
            el(
              box,
              "p",
              "\xD6ppna aktiviteten i Garmin Connect p\xE5 webben och v\xE4lj Exportera original. V\xE4lj ZIP- eller FIT-filen h\xE4r f\xF6r att hitta glid\xE5ken med GPS. Anv\xE4nd samma tidszon som vid testet."
            );
            const file = input(box, "Originalfil", "file");
            file.accept = ".fit,.zip";
            file.onchange = async () => {
              const f = file.files[0];
              if (!f) return;
              if (!f.size || f.size > 8 * 1024 * 1024) {
                status.textContent = "V\xE4lj en fil p\xE5 h\xF6gst 8 MB.";
                return;
              }
              try {
                const bytes = new Uint8Array(await f.arrayBuffer());
                if (!box.isConnected || date.value !== testedAt || search.disabled)
                  return;
                let raw = "";
                for (let i = 0; i < bytes.length; i += 16384)
                  raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
                await runSearch({
                  activityId: row.activityId,
                  fit: btoa(raw),
                  zone: Intl.DateTimeFormat().resolvedOptions().timeZone
                });
              } catch {
                status.textContent = "Filen kunde inte l\xE4sas.";
              }
            };
          }
          const messages = {
            imported: "Aktiviteterna \xE4r redan importerade. Se Historik.",
            filtered: "Inga l\xE4ngdskidaktiviteter p\xE5 valt datum.",
            empty: "Inga Garmin-aktiviteter p\xE5 valt datum. Kontrollera synkroniseringen och lokalt startdatum.",
            course: "GPS-punkter saknas f\xF6r den registrerade banan.",
            runs: "Inga glid\xE5k identifierades p\xE5 registrerad bana. Minst tv\xE5 kr\xE4vs.",
            invalid: "Filen kunde inte tolkas. S\xF6k igen och v\xE4lj Garmin-originalet.",
            mismatch: "Aktivitet, starttid eller datum st\xE4mmer inte. Kontrollera tidszon och s\xF6k igen."
          };
          status.textContent = body.reviewRequired ? "Referensen eller 15 \xE5k kunde inte bekr\xE4ftas. Ingen lagring." : body.distanceRejected ? "Minst ett test utesl\xF6ts eftersom uppm\xE4tta avst\xE5nd avviker fr\xE5n banans A\u2013B eller B\u2013C eller totall\xE4ngd." : body.incomplete ? "Tekniskt fel eller ofullst\xE4ndig s\xF6kning \u2013 f\xF6rs\xF6k igen senare" : body.files?.length && !body.candidates.length ? "Reservimport med GPS-analys p\xE5 registrerad bana" : review.children.length ? "Granska f\xF6re lagring" : messages[body.reason] ?? "Inga glid\xE5k identifierades p\xE5 registrerad bana.";
        } catch {
          status.textContent = "S\xF6kningen misslyckades. Kontrollera anslutning och beh\xF6righet.";
        } finally {
          date.disabled = today.disabled = yesterday.disabled = search.disabled = false;
        }
      }
    } catch {
      if (epoch === version) {
        clear();
        root.textContent = "\xC5tkomst nekad eller register otillg\xE4ngligt";
        if (host?.browser) {
          el(root, "button", "L\xE4s om").onclick = () => location.reload();
          el(root, "button", "Logga ut").onclick = () => host.logout();
        }
      }
    }
  }
  start();
  return destroy;
}

// host/embedded.mjs
async function embed(container, { access, owner, logout, signal, expired, edge }) {
  const shadow = container.attachShadow({ mode: "closed" });
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "./skidmatch21.css";
  const root = document.createElement("section");
  shadow.append(css, root);
  let id, detach;
  async function api(action, params = {}) {
    const token = await access();
    if (signal.aborted || !token) throw Error();
    const response = await fetch(edge?.url ?? "/integration-api", {
      method: "POST",
      mode: edge ? "cors" : "same-origin",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      signal,
      headers: {
        "content-type": "application/json",
        ...edge ? { authorization: "Bearer " + token, apikey: edge.key } : { "x-vasalopp-session": "Bearer " + token },
        ...id ? { "x-lab": id } : {}
      },
      body: JSON.stringify({ ...params, action })
    });
    const body = await response.json();
    if (!response.ok) {
      if ([401, 403, 409].includes(response.status) && !signal.aborted) {
        expired();
      }
      throw Object.assign(Error(), { status: response.status, body });
    }
    return body;
  }
  const opened = await api("open");
  if (opened.needsLink) {
    root.textContent = "Verifiera kontokopplingen i den privata Skidmatch-vyn f\xF6rst.";
    return;
  }
  if (opened.subject !== owner || !opened.owner) throw Error();
  id = opened.id;
  const registry = await api("registry");
  if (signal.aborted) return;
  const host = {
    linkedOwner: opened.owner,
    ...edge ? {
      courses: (panel, list, done) => coursePanel(
        panel,
        list,
        (course) => api("createCourse", { course }),
        done,
        (params) => api("courseList", params)
      )
    } : {},
    browser: true,
    logout,
    referenceDate: opened.referenceDate,
    rows: (t) => t === "test_sessions" ? api("history", {
      includeLegacy: true,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone
    }) : registry[t],
    profiles: (sessionId) => api("profiles", { sessionId }),
    revise: (params) => api("revise", params),
    locations: {
      search: async (query) => (await api("placeSearch", { query })).places,
      zones: async (point) => (await api("placeZone", { point })).timeZones,
      key: "skidmatch.places." + opened.owner,
      recent: []
    },
    forecast: async (courseId, instant, point) => (await api("forecast", { courseId, instant, point })).weather,
    save: (ticket, selection) => api("save", { ticket, selection })
  };
  const fetcher = async (_, init) => {
    try {
      return Response.json(await api("search", JSON.parse(init.body)));
    } catch (e) {
      return Response.json(e.body ?? {}, { status: e.status ?? 502 });
    }
  };
  detach = mount(root, { host, fetcher, bridge: location.origin });
  signal.addEventListener(
    "abort",
    () => {
      detach?.();
      shadow.replaceChildren();
    },
    { once: true }
  );
}
export {
  embed
};
