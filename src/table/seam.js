// Neue Fugen nach dem Einrasten (spiel.md, 5.2). Rein, ohne DOM: läuft auf der Seite und in Node.

/** Lage aller Teile vor dem Ablegen: Mittelpunkt auf dem Tisch, Gruppe, fest oder lose. */
export function snapshot(T) {
  const n = T.n, x = new Float64Array(n), y = new Float64Array(n), group = Int32Array.from(T.group), locked = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    [x[p], y[p]] = T.toTable(T.group[p], T.cx[p], T.cy[p]);
    locked[p] = T.locked[T.group[p]];
  }
  return { x, y, group, locked };
}

/**
 * Weg jedes Teils der Gruppe g vom alten zum neuen Platz, in Puzzlekoordinaten der Gruppe.
 * @returns Map Teil → [dx, dy]; Teile, die schon richtig lagen, fehlen
 */
export function glideOf(T, g, before) {
  const out = new Map();
  for (const p of T.members.get(g)) {
    const [px, py] = T.toPuzzle(g, before.x[p], before.y[p]);
    const dx = px - T.cx[p], dy = py - T.cy[p];
    if (Math.abs(dx) + Math.abs(dy) > 1e-3) out.set(p, [dx, dy]);
  }
  return out;
}

/**
 * Kanten, an denen Gruppe g gerade zusammengewachsen ist. Neu im Rahmen feste Teile bringen ihre Randkanten mit.
 * Liegt ein Teil ganz ohne Nachbarn fest im Rahmen, ist es der ganze Umriss.
 */
export function newSeams(T, g, before) {
  const inG = (p) => p >= 0 && T.group[p] === g && !T.inTray[p];
  const fresh = (p) => inG(p) && T.locked[g] && !before.locked[p];
  const seams = T.net.edges.filter((e) => (e.l >= 0 && e.r >= 0
    ? inG(e.l) && inG(e.r) && before.group[e.l] !== before.group[e.r]
    : fresh(e.l) || fresh(e.r)));
  return seams.length ? seams : T.net.edges.filter((e) => inG(e.l) !== inG(e.r));
}

/** SVG-Pfad einer Liste von Kanten. */
export function edgesPath(edges) {
  let d = '';
  for (const { pts } of edges) {
    d += `M${pts[0]} ${pts[1]}`;
    if (pts.length === 4) d += `L${pts[2]} ${pts[3]}`;
    else for (let j = 2; j < pts.length; j += 6) d += `C${Array.from(pts.slice(j, j + 6)).join(' ')}`;
  }
  return d;
}
