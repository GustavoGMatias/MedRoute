"use strict";

const $ = id => document.getElementById(id);
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const number = new Intl.NumberFormat("pt-BR");
const scenario = {
  directed: false,
  source: 0,
  destination: null,
  nodes: [
    { id: 0, name: "Centro de Distribuição", short: "CD", type: "depot", x: 70, y: 212 },
    { id: 1, name: "Hospital de Emergência e Trauma Senador Humberto Lucena", short: "Trauma", type: "hospital", x: 256, y: 55 },
    { id: 2, name: "Hospital Universitário Lauro Wanderley", short: "HULW", type: "hospital", x: 255, y: 277 },
    { id: 3, name: "Hospital Napoleão Laureano", short: "Laureano", type: "hospital", x: 462, y: 174 },
    { id: 4, name: "Hospital São Vicente de Paulo", short: "São Vicente", type: "hospital", x: 446, y: 400 },
    { id: 5, name: "Hospital Nossa Senhora das Neves", short: "HNSN", type: "hospital", x: 650, y: 286 },
    { id: 6, name: "Hospital General Edson Ramalho", short: "Edson Ramalho", type: "hospital", x: 606, y: 48 },
  ],
  edges: [
    { id: 7, from: 0, to: 1, weight: 8 }, { id: 8, from: 0, to: 2, weight: 4 },
    { id: 9, from: 1, to: 2, weight: 6 }, { id: 10, from: 1, to: 3, weight: 9 },
    { id: 11, from: 2, to: 3, weight: 5 }, { id: 12, from: 2, to: 4, weight: 7 },
    { id: 13, from: 3, to: 4, weight: 3 }, { id: 14, from: 3, to: 5, weight: 6 },
    { id: 15, from: 4, to: 5, weight: 8 },
  ],
};
let state, results, request, nextId, editorKind, editing;
let mode = "academic", pane;
let camera = { x: 0, y: 0, scale: 1 }, viewport = { width: 1, height: 1 };
let gesture, graphFrame, cameraFrame, compact = false, fittedScale = 1;
const nodeViews = new Map(), edgeViews = new Map();
const playback = { path: [], segments: [], position: 0, frame: null, last: null };
const svg = $("graph");

function html(tag, text, attributes = {}) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text != null) element.textContent = text;
  return element;
}

function vector(tag, attributes = {}, text) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text != null) element.textContent = text;
  return element;
}

function findNode(id) { return state.nodes.find(node => node.id === id); }
function selectValue(select) { return select.value === "" ? null : Number(select.value); }

function vertexIndex(id) {
  return state.nodes.findIndex(node => node.id === id);
}

function label(id) {
  return mode === "academic" ? String(vertexIndex(id)) : findNode(id).name;
}

function graphLabel(id) {
  return mode === "academic" ? label(id) : findNode(id).short || label(id);
}

function distanceText(distance) {
  return distance === null ? "∞" : number.format(distance);
}

function setStatus(message, error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
}

function options(select, selected, placeholder) {
  select.replaceChildren();
  if (placeholder) select.append(html("option", placeholder, { value: "" }));
  for (const node of state.nodes) select.append(html("option", label(node.id), { value: node.id }));
  select.value = selected ?? "";
}

// O seletor nativo continua acessível. O texto visível pode quebrar em várias linhas.
function displayChoice(select) {
  const text = select.selectedOptions[0]?.textContent ?? "";
  select.nextElementSibling.textContent = text;
  select.nextElementSibling.classList.toggle("named", mode === "practical" || select.value === "");
}

function updateControls() {
  const ready = Boolean(results);
  options($("source"), state.source, state.nodes.length ? null : "Sem vértices");
  options($("destination"), state.destination, "Escolher");
  displayChoice($("source"));
  displayChoice($("destination"));
  $("source").disabled = !state.nodes.length;
  $("destination-field").hidden = !ready;
  $("destination").disabled = !ready;
  $("open-inspector").hidden = !ready;
  $("calculate").hidden = ready;
  $("calculate").disabled = !state.nodes.length || Boolean(request);
  $("directed").checked = state.directed;
  const vertices = state.nodes.length, edges = state.edges.length;
  $("graph-summary").textContent = `${vertices} vértice${vertices === 1 ? "" : "s"} · ${edges} aresta${edges === 1 ? "" : "s"}`;
  $("graph-type").textContent = state.directed ? "Direcionado" : "Não direcionado";
}

function showResults() {
  $("pane-results").classList.toggle("with-names", mode === "practical");
  const body = $("results");
  body.replaceChildren();
  $("results-description").textContent = "Origem · " + label(state.source);
  for (const result of results ?? []) {
    const row = html("tr");
    row.classList.toggle("highlight", result.id === state.destination);
    const button = html("button", label(result.id), { type: "button", "aria-pressed": result.id === state.destination });
    button.addEventListener("click", () => {
      $("drawer").close();
      setDestination(result.id);
    });
    const destination = html("td");
    destination.append(button);
    const path = result.path.map(label).join(" → ");
    const status = result.id === state.source ? "Origem" : result.distance === null ? "Inalcançável" : "Alcançável";
    row.append(destination, html("td", distanceText(result.distance)), html("td", path || "—"), html("td", status));
    body.append(row);
  }
}

function tableWithColumns(table, names, corner) {
  const headings = html("tr");
  headings.append(html("th", corner, { scope: "col" }));
  for (const name of names) headings.append(html("th", name, { scope: "col" }));
  const header = html("thead"), body = html("tbody");
  header.append(headings);
  table.replaceChildren(header, body);
  return body;
}

function showMatrix() {
  const ids = state.nodes.map(node => node.id);
  const weights = new Map();
  for (const { from, to, weight } of state.edges) {
    weights.set(`${from}:${to}`, weight);
    if (!state.directed) weights.set(`${to}:${from}`, weight);
  }
  const body = tableWithColumns($("matrix"), ids.keys(), "De / Para");
  for (const from of ids) {
    const row = html("tr");
    row.append(html("th", vertexIndex(from), { scope: "row" }));
    for (const to of ids) {
      const weight = from === to ? 0 : weights.get(`${from}:${to}`) ?? -1;
      const cell = html("td", weight < 0 ? "−1" : number.format(weight));
      cell.classList.toggle("absent", weight === -1);
      cell.classList.toggle("matrix-focus", from === state.source);
      cell.classList.toggle("matrix-selected", from === state.source && to === state.destination);
      row.append(cell);
    }
    body.append(row);
  }
}

function showVectors() {
  const body = tableWithColumns($("vectors"), state.nodes.keys(), "Vértice");
  const distances = html("tr"), predecessors = html("tr");
  distances.append(html("th", "distancias", { scope: "row" }));
  predecessors.append(html("th", "veio_de", { scope: "row" }));
  for (const node of state.nodes) {
    const result = results?.find(row => row.id === node.id);
    const path = result?.path ?? [];
    distances.append(html("td", result ? distanceText(result.distance) : "—"));
    predecessors.append(html("td", !result ? "—" : path.length > 1 ? vertexIndex(path.at(-2)) : "−1"));
  }
  body.append(distances, predecessors);
}

function updateInspection() {
  if (!$("drawer").open) return;
  if (pane === "results") showResults();
  if (pane === "matrix") showMatrix();
  if (pane === "vectors") showVectors();
}

function updateReadout(selected) {
  $("readout").hidden = !selected;
  document.querySelector(".player").hidden = playback.segments.length === 0;
  const value = $("route-distance"), caption = $("route-caption");
  if (!selected) {
    value.textContent = caption.textContent = caption.title = "";
    return;
  }
  const distance = distanceText(selected.distance);
  const explanation = selected.distance === null ? `${graphLabel(selected.id)} · inalcançável`
    : selected.path.map(graphLabel).join(" → ");
  for (const [element, text] of [[value, distance], [caption, explanation]]) {
    if (element.textContent === text) continue;
    element.textContent = text;
    if (!motion.matches) {
      element.getAnimations().forEach(animation => animation.cancel());
      element.animate([{ opacity: .48, translate: "0 3px" }, { opacity: 1, translate: "0 0" }],
        { duration: 240, easing: "ease-out" });
    }
  }
  caption.title = selected.path.length ? selected.path.map(label).join(" → ") : explanation;
  value.classList.toggle("long", distance.length > 4);
  $("readout").classList.toggle("has-route", selected?.path.length > 0);
}

function invalidate(message = "Grafo alterado. Execute para calcular.") {
  request?.abort();
  request = null;
  results = null;
  state.destination = null;
  $("results-description").textContent = "";
  $("results").replaceChildren();
  $("vectors").replaceChildren();
  $("matrix").replaceChildren();
  setStatus(state.nodes.length ? message : "");
  updateControls();
  updateInspection();
  updateRoute();
}

async function calculate() {
  if (!findNode(state.source) || request || results) return;
  const controller = new AbortController();
  request = controller;
  updateControls();
  setStatus("Calculando caminhos mínimos…");
  const ids = state.nodes.map(node => node.id);
  const payload = {
    count: ids.length, directed: state.directed, source: ids.indexOf(state.source),
    edges: state.edges.map(edge => [ids.indexOf(edge.from), ids.indexOf(edge.to), edge.weight]),
  };
  try {
    const response = await fetch("/api/routes", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload), signal: controller.signal,
    });
    const data = await response.json();
    if (request !== controller) return;
    if (!response.ok) {
      setStatus(data.error || "Não foi possível calcular. Tente novamente.", true);
      return;
    }
    results = data.results.map((row, index) => ({
      id: ids[index], distance: row.distance, path: row.path.map(vertex => ids[vertex]),
    }));
    updateInspection();
    updateRoute();
    setStatus("Escolha o destino no grafo ou na lista.");
  } catch {
    if (request === controller) setStatus("Falha no cálculo. Verifique o servidor local.", true);
  } finally {
    if (request === controller) {
      request = null;
      updateControls();
      if (results && !$("drawer").open && document.activeElement === document.body) {
        $("destination").focus({ preventScroll: true });
      }
    }
  }
}

function setSource(id) {
  if (state.source === id) return;
  state.source = id;
  invalidate("Origem alterada. Execute para calcular.");
}

function setDestination(id) {
  if (!results) return;
  state.destination = id;
  $("destination").value = id ?? "";
  displayChoice($("destination"));
  setStatus(id === null ? "Escolha o destino no grafo ou na lista." : "");
  updateRoute(true);
}

function selectVertex(id) {
  if (results) setDestination(id);
  else setSource(id);
}

const compactProjection = .68;
function projection() { return compact ? compactProjection : 1.04; }

function edgeGeometry(edge, opposite) {
  const a = findNode(edge.from), b = findNode(edge.to);
  const fromX = a.x * projection(), toX = b.x * projection();
  const dx = toX - fromX, dy = b.y - a.y;
  const size = Math.hypot(dx, dy) || 1;
  const ux = dx / size, uy = dy / size;
  const padding = node => mode === "practical" && node.type === "depot"
    ? 18 / Math.max(Math.abs(ux), Math.abs(uy)) : 21;
  const start = Math.min(padding(a), size / 3);
  const end = Math.min(padding(b) + (state.directed ? 1 : 0), size / 3);
  const bend = opposite ? 30 : 0;
  const cx = (fromX + toX) / 2 - uy * bend, cy = (a.y + b.y) / 2 + ux * bend;
  const ax = fromX + ux * start, ay = a.y + uy * start;
  const bx = toX - ux * end, by = b.y - uy * end;
  // Put the weight beside the line. Opposite arcs each use their outside normal.
  const side = opposite || ux < 0 ? 1 : -1;
  const offset = 16 * side;
  return {
    path: `M ${ax} ${ay} Q ${cx} ${cy} ${bx} ${by}`,
    x: (ax + bx) / 4 + cx / 2 - uy * offset, y: (ay + by) / 4 + cy / 2 + ux * offset,
  };
}

function updatePositions() {
  for (const [id, group] of nodeViews) {
    const node = findNode(id);
    group.setAttribute("transform", `translate(${node.x * projection()} ${node.y})`);
  }
  for (const { edge, base, weightLabel, route, opposite } of edgeViews.values()) {
    const shape = edgeGeometry(edge, opposite);
    base.setAttribute("d", shape.path);
    route.setAttribute("d", shape.path);
    weightLabel.setAttribute("transform", `translate(${shape.x} ${shape.y})`);
  }
}

const nodeHitRadius = 33;

function buildGraph(added) {
  for (const layer of ["nodes", "edges", "weights", "routes"]) $(layer).replaceChildren();
  nodeViews.clear();
  edgeViews.clear();
  const directions = new Set(state.edges.map(edge => `${edge.from}:${edge.to}`));
  for (const edge of state.edges) {
    const base = vector("path", { class: "edge" });
    const route = vector("path", { class: "route", pathLength: 1, visibility: "hidden" });
    if (state.directed) base.setAttribute("marker-end", "url(#arrow)");
    const weightLabel = vector("g", { class: "weight", "pointer-events": "none" });
    weightLabel.append(vector("text", {}, edge.weight));
    $("edges").append(base);
    $("routes").append(route);
    $("weights").append(weightLabel);
    const opposite = state.directed && directions.has(`${edge.to}:${edge.from}`);
    edgeViews.set(edge.id, { edge, base, route, weightLabel, opposite });
  }

  state.nodes.forEach((node, index) => {
    const group = vector("g", { class: `vertex ${node.type}`, "data-node": node.id,
      tabindex: 0, role: "button", "aria-label": (mode === "academic" ? "Vértice " : "") + label(node.id) });
    const symbol = vector("g");
    const square = mode === "practical" && node.type === "depot";
    symbol.append(vector("title", {}, label(node.id)), vector("circle", { class: "hit", r: nodeHitRadius }),
      vector("circle", { class: "replay-ring", r: 32 }),
      square ? vector("rect", { class: "halo", x: -23, y: -23, width: 46, height: 46 })
        : vector("circle", { class: "halo", r: 26 }),
      square ? vector("rect", { class: "core", x: -18, y: -18, width: 36, height: 36 })
        : vector("circle", { class: "core", r: 21 }),
      vector("text", { class: "index", y: .55 }, index));
    if (mode === "practical") {
      const name = graphLabel(node.id);
      symbol.append(vector("text", { class: "caption", y: 45 }, name.length > 27 ? name.slice(0, 26) + "…" : name));
    }
    symbol.append(vector("text", { class: "state-label", y: -32 }));
    group.append(symbol);
    $("nodes").append(group);
    nodeViews.set(node.id, group);
    if (added === node.id && !motion.matches) {
      symbol.animate([{ opacity: 0, transform: "scale(.68)" }, { opacity: 1, transform: "scale(1)" }],
        { duration: 220, easing: "ease-out" });
    }
  });
  $("map-empty").hidden = Boolean(state.nodes.length);
  updatePositions();
}

function pausePlayback() {
  cancelAnimationFrame(playback.frame);
  playback.frame = null;
  playback.last = null;
}

function drawPlayback() {
  const { segments, path, position, frame } = playback;
  const count = segments.length;
  const visible = motion.matches ? Math.floor(position) : position;
  for (let i = 0; i < count; i++) {
    const segment = segments[i];
    const portion = Math.max(0, Math.min(1, visible - i));
    if (segment.drawn === portion) continue;
    segment.drawn = portion;
    const { route, weightLabel, reverse } = segment;
    route.setAttribute("visibility", portion ? "visible" : "hidden");
    weightLabel.classList.toggle("active", portion > 0);
    if (portion < 1) {
      route.setAttribute("stroke-dasharray", "1 1");
      route.setAttribute("stroke-dashoffset", (reverse ? -1 : 1) * (1 - portion));
      route.removeAttribute("marker-end");
    } else {
      route.removeAttribute("stroke-dasharray");
      route.removeAttribute("stroke-dashoffset");
      if (state.directed) route.setAttribute("marker-end", "url(#arrow-active)");
    }
  }
  const completed = Math.floor(position);
  const current = frame !== null || position > completed ? path[completed + 1] : null;
  for (const [id, node] of nodeViews) {
    const index = path.indexOf(id);
    node.classList.toggle("on-route", index >= 0 && index <= completed);
    node.classList.toggle("replay-current", id === current);
    node.classList.toggle("replay-moving", id === current && frame !== null);
  }
  $("replay-progress").max = count || 1;
  $("replay-progress").value = visible;
  $("replay-count").textContent = count ? `${completed}/${count}` : "—";
  const action = frame === null ? "Reproduzir caminho final" : "Pausar caminho final";
  if ($("replay-play").title !== action) {
    $("replay-glyph").setAttribute("d", frame === null ? "M6 3L21 12 6 21Z" : "M6 4H9V20H6ZM15 4H18V20H15Z");
    $("replay-play").setAttribute("aria-label", action);
    $("replay-play").title = action;
  }
  $("replay-play").disabled = !count;
  $("replay-reset").disabled = !position;
  $("replay-prev").disabled = !position;
  $("replay-next").disabled = !count || position >= count;
  $("replay-speed").disabled = !count;
  const segment = segments[completed];
  $("operation").hidden = !count || position >= count;
  const detail = segment ? `Caminho final · ${graphLabel(path[completed])} → ${graphLabel(path[completed + 1])} (peso ${number.format(segment.edge.weight)})` : "";
  if ($("operation").textContent !== detail) {
    $("operation").textContent = detail;
    $("operation").title = detail;
  }
}

function play() {
  if (!playback.segments.length || playback.frame !== null) return;
  if (playback.position >= playback.segments.length) playback.position = 0;
  const tick = now => {
    const speed = Number($("replay-speed").value);
    if (playback.last !== null) {
      playback.position = Math.min(playback.segments.length, playback.position + (now - playback.last) * speed / 800);
    }
    playback.last = now;
    if (playback.position >= playback.segments.length) pausePlayback();
    else playback.frame = requestAnimationFrame(tick);
    drawPlayback();
  };
  playback.frame = requestAnimationFrame(tick);
  drawPlayback();
}

function stepTo(position) {
  pausePlayback();
  playback.position = Math.max(0, Math.min(position, playback.segments.length));
  drawPlayback();
}

function updateRoute(animate = false, position = null) {
  pausePlayback();
  const selected = results?.find(row => row.id === state.destination);
  playback.path = selected?.path ?? [];
  const byId = new Map(results?.map(row => [row.id, row]));
  for (const [id, node] of nodeViews) {
    const origin = id === state.source, target = id === state.destination;
    const result = byId.get(id);
    const inaccessible = result?.distance === null;
    const finalized = Boolean(result && !inaccessible);
    node.classList.toggle("origin", origin);
    node.classList.toggle("selected", target);
    node.classList.toggle("unreachable", inaccessible);
    node.classList.toggle("finalized", finalized);
    node.setAttribute("aria-pressed", results ? target : origin);
    node.querySelector("title").textContent = label(id) + (results ? " · Escolher destino" : " · Escolher origem");
    node.querySelector(".state-label").textContent = inaccessible ? "∞" : "";
    const description = [mode === "academic" ? "Vértice " + label(id) : label(id)];
    if (origin) description.push("origem");
    if (target) description.push("destino");
    if (inaccessible) description.push("inalcançável");
    if (finalized) description.push("distância final " + distanceText(result.distance));
    node.setAttribute("aria-label", description.join(", "));
  }
  const connections = new Map();
  for (const view of edgeViews.values()) {
    const { route, weightLabel, edge } = view;
    route.setAttribute("visibility", "hidden");
    weightLabel.classList.remove("active");
    connections.set(`${edge.from}:${edge.to}`, view);
    if (!state.directed) connections.set(`${edge.to}:${edge.from}`, view);
  }
  playback.segments = [];
  for (let i = 1; i < playback.path.length; i++) {
    const from = playback.path[i - 1], to = playback.path[i];
    const view = connections.get(`${from}:${to}`);
    playback.segments.push({ ...view, reverse: view.edge.from !== from });
  }
  updateReadout(selected);
  const autoplay = animate && !motion.matches && playback.segments.length;
  playback.position = position ?? (autoplay ? 0 : playback.segments.length);
  if (autoplay) play();
  else drawPlayback();
}

function applyCamera() {
  $("camera").setAttribute("transform", `translate(${camera.x} ${camera.y}) scale(${camera.scale})`);
  $("zoom-value").textContent = `${Math.round(camera.scale / fittedScale * 100)}%`;
}

function zoom(factor, point = { x: viewport.width / 2, y: viewport.height / 2 }) {
  cancelAnimationFrame(cameraFrame);
  const scale = Math.max(fittedScale * .4, Math.min(fittedScale * 4, camera.scale * factor));
  const ratio = scale / camera.scale;
  camera = { x: point.x - (point.x - camera.x) * ratio,
    y: point.y - (point.y - camera.y) * ratio, scale };
  applyCamera();
}

function centerGraph(animate = false) {
  cancelAnimationFrame(cameraFrame);
  const { width, height } = viewport;
  const bounds = $("camera").getBBox();
  const margin = compact ? 8 : 22;
  const scale = state.nodes.length ? Math.min(
    Math.max(1, width - margin) / Math.max(1, bounds.width),
    Math.max(1, height - margin) / Math.max(1, bounds.height),
    2,
  ) : 1;
  const target = {
    x: width / 2 - (bounds.x + bounds.width / 2) * scale,
    y: height / 2 - (bounds.y + bounds.height / 2) * scale,
    scale,
  };
  fittedScale = scale;
  if (!animate || motion.matches) {
    camera = target;
    applyCamera();
    return;
  }
  const from = camera, start = performance.now();
  const frame = now => {
    const progress = Math.min(1, (now - start) / 220);
    const mix = 1 - (1 - progress) ** 3;
    camera = { x: from.x + (target.x - from.x) * mix, y: from.y + (target.y - from.y) * mix,
      scale: from.scale + (target.scale - from.scale) * mix };
    applyCamera();
    if (progress < 1) cameraFrame = requestAnimationFrame(frame);
  };
  cameraFrame = requestAnimationFrame(frame);
}

function resizeGraph() {
  const { width, height } = svg.getBoundingClientRect();
  if (!width || height < 4) return;
  viewport = { width, height };
  svg.setAttribute("viewBox", `0 0 ${viewport.width} ${viewport.height}`);
  const narrowGraph = width < 510;
  if (compact !== narrowGraph) {
    const wasPlaying = playback.frame !== null, position = playback.position;
    compact = narrowGraph;
    buildGraph();
    updateRoute(wasPlaying, position);
  }
  centerGraph();
}

function pointerPoint(event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
}

svg.addEventListener("wheel", event => {
  event.preventDefault();
  zoom(Math.exp(-event.deltaY * .0015), pointerPoint(event));
}, { passive: false });
svg.addEventListener("pointerdown", event => {
  if (gesture || event.button !== 0) return;
  cancelAnimationFrame(cameraFrame);
  const element = event.target.closest("[data-node]");
  const node = element && findNode(Number(element.dataset.node));
  const point = pointerPoint(event);
  gesture = { pointer: event.pointerId, point, node,
    x: node ? node.x : camera.x, y: node ? node.y : camera.y, moved: false };
  element?.focus({ preventScroll: true });
  svg.setPointerCapture(event.pointerId);
});
svg.addEventListener("pointermove", event => {
  if (gesture?.pointer !== event.pointerId) return;
  const point = pointerPoint(event);
  const dx = point.x - gesture.point.x, dy = point.y - gesture.point.y;
  if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
  gesture.moved = true;
  svg.classList.add("dragging");
  if (gesture.node) {
    gesture.node.x = gesture.x + dx / (camera.scale * projection());
    gesture.node.y = gesture.y + dy / camera.scale;
    if (!graphFrame) graphFrame = requestAnimationFrame(() => {
      graphFrame = null;
      updatePositions();
    });
  } else {
    camera.x = gesture.x + dx;
    camera.y = gesture.y + dy;
    applyCamera();
  }
});

function endGesture(event) {
  if (gesture?.pointer !== event.pointerId) return;
  const { node, moved } = gesture;
  gesture = null;
  svg.classList.remove("dragging");
  if (node && !moved && event.type === "pointerup") selectVertex(node.id);
}
for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) svg.addEventListener(event, endGesture);
svg.addEventListener("keydown", event => {
  const element = event.target.closest("[data-node]");
  if (!element) return;
  const node = findNode(Number(element.dataset.node));
  if (["Enter", " "].includes(event.key)) {
    event.preventDefault();
    if (!event.repeat) selectVertex(node.id);
    return;
  }
  const delta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
  if (!delta) return;
  event.preventDefault();
  node.x += delta[0] * 10 / (camera.scale * projection());
  node.y += delta[1] * 10 / camera.scale;
  updatePositions();
});

function duplicate(from, to, except = null, directed = state.directed) {
  return state.edges.some(edge => edge.id !== except &&
    (edge.from === from && edge.to === to || !directed && edge.from === to && edge.to === from));
}

function renderEditor() {
  const units = editorKind === "node";
  const academicNode = units && mode === "academic";
  const form = $("editor-form"), list = $("editor-list");
  const items = units ? state.nodes : state.edges;
  const selected = items.find(item => item.id === editing);
  $("editor-status").textContent = "";
  const atLimit = items.length >= (units ? 32 : 256);
  $("editor-title").textContent = units ? "Vértices" : "Arestas";
  list.replaceChildren();
  if (!items.length) list.append(html("li", units ? "Nenhum vértice." : "Nenhuma aresta."));
  for (const item of items) {
    const description = units ? (academicNode ? "Vértice " : "") + label(item.id) :
      `${label(item.from)} ${state.directed ? "→" : "↔"} ${label(item.to)} · ${item.weight}`;
    const row = html("li");
    row.append(html("span", description));
    if (!academicNode) {
      const edit = html("button", "Editar", { type: "button", class: "button compact", "aria-label": "Editar " + description });
      edit.addEventListener("click", () => {
        editing = item.id;
        renderEditor();
        form.querySelector("input, select")?.focus();
      });
      row.append(edit);
    }
    const remove = html("button", "Remover", { type: "button", class: "button compact", "aria-label": "Remover " + description });
    remove.addEventListener("click", () => removeItem(item));
    row.append(remove);
    list.append(row);
  }
  form.replaceChildren();
  if (!academicNode) {
    const action = selected ? "Editar" : units ? "Novo" : "Nova";
    form.append(html("strong", action + (units ? " vértice" : " aresta")));
  }
  if (units && !academicNode) {
    const name = html("input", null, { id: "edit-name", required: "", maxlength: 96 });
    name.value = selected?.name ?? "";
    const type = html("select", null, { id: "edit-type" });
    type.append(html("option", "Hospital", { value: "hospital" }), html("option", "Centro de distribuição", { value: "depot" }));
    type.value = selected?.type ?? "hospital";
    form.append(html("label", "Nome da unidade", { for: name.id }), name,
      html("label", "Tipo de unidade", { for: type.id }), type);
  } else if (!units) {
    const from = html("select", null, { id: "edit-from", required: "" });
    const to = html("select", null, { id: "edit-to", required: "" });
    const weight = html("input", null, { id: "edit-weight", type: "number", min: 0, max: 2147483647, step: 1, required: "" });
    options(from, selected?.from ?? null, mode === "academic" ? "Escolha um vértice" : "Escolha uma unidade");
    options(to, selected?.to ?? null, mode === "academic" ? "Escolha um vértice" : "Escolha uma unidade");
    weight.value = selected?.weight ?? "";
    form.append(html("label", "Origem da conexão", { for: from.id }), from,
      html("label", "Destino da conexão", { for: to.id }), to, html("label", "Peso", { for: weight.id }), weight);
  }
  const actions = html("div", null, { class: "form-actions" });
  const save = html("button", selected ? "Salvar alterações" : units ? "Adicionar vértice" : "Adicionar aresta", { class: "button primary", type: "submit" });
  save.disabled = !selected && (atLimit || !units && state.nodes.length < 2);
  actions.append(save);
  if (selected) {
    const cancel = html("button", "Cancelar edição", { class: "button", type: "button" });
    cancel.addEventListener("click", () => { editing = null; renderEditor(); });
    actions.append(cancel);
  }
  const message = save.disabled ? atLimit ? "Limite do grafo atingido." : "Adicione dois vértices para criar uma aresta." : "";
  form.append(actions, html("div", message, { id: "editor-error", class: "status error", role: "alert" }));
}

function removeItem(item) {
  if (editorKind === "node") {
    if (!window.confirm(`Remover o vértice ${label(item.id)} e suas arestas?`)) return;
    const original = nodeViews.get(item.id);
    if (original && !motion.matches) {
      const ghost = original.cloneNode(true);
      ghost.removeAttribute("data-node");
      ghost.removeAttribute("tabindex");
      ghost.setAttribute("aria-hidden", "true");
      ghost.setAttribute("pointer-events", "none");
      $("camera").append(ghost);
      ghost.firstElementChild.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(.7)" }],
        { duration: 230, fill: "forwards" }).finished.then(() => ghost.remove(), () => ghost.remove());
    }
    state.nodes = state.nodes.filter(node => node.id !== item.id);
    state.edges = state.edges.filter(edge => edge.from !== item.id && edge.to !== item.id);
    if (state.source === item.id) state.source = state.nodes[0]?.id ?? null;
  } else {
    if (!window.confirm(`Remover a aresta ${label(item.from)} ${state.directed ? "→" : "↔"} ${label(item.to)}?`)) return;
    state.edges = state.edges.filter(edge => edge.id !== item.id);
  }
  if (editing === item.id) editing = null;
  buildGraph();
  invalidate();
  renderEditor();
  $("editor-status").textContent = editorKind === "node" ? "Vértice removido." : "Aresta removida.";
}

function freeNodePosition() {
  // Tenta primeiro a posição habitual e depois os demais espaços da grade.
  const columns = 6, rows = 5;
  for (let offset = 0; offset < columns * rows; offset++) {
    const slot = (state.nodes.length + offset) % (columns * rows);
    const x = (viewport.width * (.25 + slot % columns * .095) - camera.x) / (camera.scale * projection());
    const y = (viewport.height * (.22 + Math.floor(slot / columns) * .12) - camera.y) / camera.scale;
    // A projeção compacta é a mais estreita, inclusive após redimensionar a janela.
    const available = state.nodes.every(node =>
      Math.hypot((x - node.x) * compactProjection, y - node.y) >= 2 * nodeHitRadius);
    if (available) return { x, y };
  }
  return null;
}

function hasFraction(text) {
  // Verifica os dígitos à direita da vírgula após aplicar o expoente, sem arredondar.
  const [mantissa, exponent = "0"] = text.split(/[eE]/);
  const [whole, fraction = ""] = mantissa.split(".");
  const places = fraction.length - Number(exponent);
  return places > 0 && /[1-9]/.test((whole + fraction).slice(-places));
}

$("editor-form").addEventListener("submit", event => {
  event.preventDefault();
  const units = editorKind === "node";
  const items = units ? state.nodes : state.edges;
  const current = items.find(item => item.id === editing);
  const error = message => { $("editor-error").textContent = message; };
  if (!current && items.length >= (units ? 32 : 256)) return error("Limite do grafo atingido.");
  let added, refit = false;
  if (units) {
    let unitNumber = state.nodes.length;
    while (state.nodes.some(node => node.name === `Unidade ${unitNumber}`)) unitNumber++;
    const name = $("edit-name")?.value.trim() ?? `Unidade ${unitNumber}`;
    const type = $("edit-type")?.value ?? "hospital";
    if (!name || name.length > 96 || !["depot", "hospital"].includes(type)) return error("Informe um nome e um tipo válidos.");
    if (current) {
      if (current.name !== name) delete current.short;
      Object.assign(current, { name, type });
    } else {
      added = nextId++;
      let position = freeNodePosition();
      if (!position) {
        const rightmost = state.nodes.reduce((a, b) => a.x > b.x ? a : b);
        position = { x: rightmost.x + 2 * nodeHitRadius / compactProjection, y: rightmost.y };
        refit = true;
      }
      state.nodes.push({ id: added, name, type, ...position });
      state.source ??= added;
    }
  } else {
    const from = selectValue($("edit-from")), to = selectValue($("edit-to"));
    if (!findNode(from) || !findNode(to) || from === to) return error("Selecione dois vértices distintos.");
    const field = $("edit-weight");
    const weight = hasFraction(field.value) ? NaN : field.valueAsNumber;
    if (!Number.isSafeInteger(weight) || weight < 0 || weight > 2147483647) return error("Informe um peso inteiro entre 0 e 2147483647.");
    if (duplicate(from, to, editing)) return error("Essa aresta já existe no grafo.");
    if (current) Object.assign(current, { from, to, weight });
    else state.edges.push({ id: nextId++, from, to, weight });
  }
  editing = null;
  buildGraph(added);
  invalidate();
  if (refit || state.nodes.length === 1) centerGraph();
  renderEditor();
  $("editor-status").textContent = current ? "Alterações salvas." : units ? "Vértice adicionado." : "Aresta adicionada.";
  if (!current) $("editor-list").scrollTop = $("editor-list").scrollHeight;
  $("editor-form").querySelector("input, select, button")?.focus();
});

const inspectorTabs = [
  ["results", "Resultados"], ["matrix", "Matriz"], ["vectors", "Vetores"], ["complexity", "Complexidade"],
];
const networkTabs = [["node", "Vértices"], ["edge", "Arestas"], ["graph", "Opções do grafo"]];

function choosePane(key) {
  pane = key;
  const editor = key === "node" || key === "edge";
  $("settings-status").textContent = "";
  document.querySelector(".graph-note").hidden = key === "settings";
  $("vertex-key").hidden = mode !== "practical" || !["matrix", "vectors"].includes(key);
  if (!$("vertex-key").hidden) {
    $("vertex-key").querySelector("ol").replaceChildren(...state.nodes.map(node => html("li", node.name)));
  }
  for (const section of $("drawer").querySelectorAll(".drawer-body > section")) {
    section.hidden = section.id !== `pane-${editor ? "editor" : key}`;
  }
  for (const button of $("drawer-tabs").children) {
    button.setAttribute("aria-pressed", button.dataset.pane === key);
  }
  $("drawer").querySelector(".drawer-body").scrollTop = 0;
  if (editor) {
    editorKind = key;
    editing = null;
    renderEditor();
  }
  updateInspection();
}

function openDrawer(kind) {
  const { title, tabs } = {
    network: { title: "Editar grafo", tabs: networkTabs },
    inspector: { title: "Resultados e análise", tabs: inspectorTabs },
    settings: { title: "Configurações", tabs: [] },
  }[kind];
  $("drawer-title").textContent = title;
  $("drawer-tabs").hidden = !tabs.length;
  $("drawer-tabs").replaceChildren();
  for (const [key, text] of tabs) {
    const button = html("button", text, { "data-pane": key, type: "button" });
    button.addEventListener("click", () => choosePane(key));
    $("drawer-tabs").append(button);
  }
  $("drawer").showModal();
  choosePane(tabs.length ? tabs[0][0] : "settings");
}

function switchMode(nextMode) {
  if (mode === nextMode) return;
  const wasPlaying = playback.frame !== null, position = playback.position;
  mode = nextMode;
  const academic = mode === "academic";
  $("mode-academic").setAttribute("aria-pressed", academic);
  $("mode-practical").setAttribute("aria-pressed", !academic);
  $("hospital-info").hidden = academic;
  $("context-description").textContent = academic ? "Caminhos mínimos em grafos" : "João Pessoa · PB";
  updateControls();
  buildGraph();
  updateRoute(wasPlaying, position);
  centerGraph(true);
  if (!motion.matches) {
    $("nodes").animate([{ opacity: .56 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
  }
}

function restore(message = "") {
  state = structuredClone(scenario);
  nextId = 16;
  buildGraph();
  invalidate(message);
  resizeGraph();
  if ($("drawer").open) $("drawer").close();
}

$("route-form").addEventListener("submit", event => { event.preventDefault(); calculate(); });
$("source").addEventListener("change", event => setSource(selectValue(event.target)));
$("destination").addEventListener("change", event => setDestination(selectValue(event.target)));
$("directed").addEventListener("change", event => {
  const directed = event.target.checked;
  const message = $("settings-status");
  if (!directed && state.edges.some(edge => duplicate(edge.from, edge.to, edge.id, false))) {
    event.target.checked = true;
    message.textContent = "Remova uma das arestas em sentidos opostos antes de mudar o tipo da rede.";
    message.classList.add("error");
    return;
  }
  message.classList.remove("error");
  message.textContent = directed ? "Grafo direcionado." : "Grafo não direcionado.";
  state.directed = directed;
  buildGraph();
  invalidate();
});

$("zoom-in").addEventListener("click", () => zoom(1.2));
$("zoom-out").addEventListener("click", () => zoom(1 / 1.2));
$("center").addEventListener("click", () => centerGraph(true));
$("reset").addEventListener("click", () => {
  if (window.confirm("Restaurar o cenário demonstrativo? As alterações do grafo serão perdidas.")) {
    restore("Cenário restaurado. Execute para calcular.");
  }
});
$("open-settings").addEventListener("click", () => openDrawer("settings"));
$("open-network").addEventListener("click", () => openDrawer("network"));
$("open-inspector").addEventListener("click", () => openDrawer("inspector"));
$("close-drawer").addEventListener("click", () => $("drawer").close());
$("mode-academic").addEventListener("click", () => switchMode("academic"));
$("mode-practical").addEventListener("click", () => switchMode("practical"));

$("replay-play").addEventListener("click", () => {
  if (playback.frame === null) play();
  else {
    pausePlayback();
    drawPlayback();
  }
});
$("replay-prev").addEventListener("click", () => stepTo(Math.ceil(playback.position) - 1));
$("replay-next").addEventListener("click", () => stepTo(Math.floor(playback.position) + 1));
$("replay-reset").addEventListener("click", () => stepTo(0));

$("fullscreen").disabled = !document.fullscreenEnabled;
$("fullscreen").addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    setStatus("Tela cheia indisponível neste navegador.", true);
  }
});
document.addEventListener("fullscreenchange", () => {
  const label = document.fullscreenElement ? "Sair da tela cheia" : "Tela cheia";
  $("fullscreen").setAttribute("aria-label", label);
  $("fullscreen").title = label;
});
motion.addEventListener("change", () => {
  for (const animation of svg.getAnimations({ subtree: true })) animation.cancel();
  if (motion.matches) {
    cancelAnimationFrame(cameraFrame);
    stepTo(Math.ceil(playback.position));
  }
});
restore();
new ResizeObserver(resizeGraph).observe(svg);
document.fonts.ready.then(() => centerGraph());

// Textura estática e malha animada ficam fora das coordenadas da câmera.
function sizeCanvas(canvas) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth, height = canvas.clientHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  return { context, width, height };
}

function drawHorizon() {
  const canvas = $("horizon");
  const { context } = sizeCanvas(canvas);
  const { width, height } = canvas;
  const pixels = context.createImageData(width, height);
  const { data } = pixels;
  // A densidade dos pontos decai com a distância até a borda da elipse.
  for (let y = 0; y < height * .9; y++) {
    const v = (y / height - .9) / .92;
    const edge = Math.sqrt(1 - v * v);
    const intensity = (1 - y / (height * .9)) ** 2;
    for (let x = Math.max(0, Math.floor(width * (.05 + .94 * edge - .28))); x < width; x++) {
      const u = (x / width - .05) / .94;
      if (u > edge) break;
      const depth = 1 - Math.sqrt(u * u + v * v);
      const grit = Math.random() ** 4;
      const alpha = intensity * ((.2 + 1.7 * grit) * Math.exp(-depth * 40) + .65 * Math.exp(-depth * 650));
      const offset = (y * width + x) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 255;
      data[offset + 3] = alpha * 255;
    }
  }
  context.putImageData(pixels, 0, 0);
}

let waveFrame;
function startWave() {
  cancelAnimationFrame(waveFrame);
  const { context, width, height } = sizeCanvas($("wave"));
  const rows = width < 600 ? 25 : 48;
  const columns = Math.round(width / (width < 600 ? 4 : 5));
  let last = -Infinity;
  function draw(time) {
    if (!motion.matches) waveFrame = requestAnimationFrame(draw);
    if (time - last < 40) return;
    last = time;
    const phase = time * .00018;
    const horizontal = .45 * Math.sin(phase);
    const vertical = .65 * Math.cos(phase);
    context.clearRect(0, 0, width, height);
    context.fillStyle = "white";
    for (let row = 0; row <= rows; row++) {
      const z = row / rows;
      context.globalAlpha = .2 + .46 * z * z;
      const skew = .03 * Math.sin(phase + z * 3);
      for (let i = -columns * .06; i < columns * 1.06; i++) {
        const x = i / columns + skew + .02 * z;
        const swell = Math.sin(8 * x + 3.9 * z + horizontal);
        const ripple = Math.sin(13 * x - 2 * z + vertical);
        const y = .52 + .19 * swell + .12 * ripple + (z - .5) * (.21 - .15 * Math.cos(9 * x + phase));
        context.fillRect(x * width, y * height, 1.2, 1.2);
      }
    }
  }
  draw(0);
}
new ResizeObserver(drawHorizon).observe($("horizon"));
new ResizeObserver(startWave).observe($("wave"));
motion.addEventListener("change", startWave);
