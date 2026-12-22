// Tipp: welches Teil das Spiel zeigt (spiel.md, 6.5a). Reine Funktion ohne DOM.

/**
 * @param table Table
 * @param net Kantennetz
 * @param o { filter: 'alle'|'rand'|'innen', focus: zuletzt angefasstes Teil oder -1, center: [x, y] Mitte der Ansicht (Tisch),
 *            region: Uint8Array der Teile im gewählten Bereich oder null }
 * @returns Index des Teils oder -1, wenn kein loses Teil mehr da ist
 */
export function hint(table, net, { filter = 'alle', focus = -1, center = null, region = null } = {}) {
  const T = table, n = T.n;
  const loose = (p) => !T.locked[T.group[p]];
  if (focus >= 0 && focus < n && loose(focus) && (!region || region[focus])) return focus;

  // region: Uint8Array der Teile im gewählten Bereich (6.5b) oder null
  const match = (p) => (!region || region[p]) && (filter === 'alle' || net.pieces[p].border === (filter === 'rand'));
  let cand = [];
  for (let p = 0; p < n; p++) if (loose(p) && match(p)) cand.push(p);
  if (!cand.length && region) for (let p = 0; p < n; p++) if (loose(p) && region[p]) cand.push(p);
  if (!cand.length) for (let p = 0; p < n; p++) if (loose(p)) cand.push(p);
  if (!cand.length) return -1;

  let anyLocked = false;
  for (let p = 0; p < n && !anyLocked; p++) if (T.locked[T.group[p]]) anyLocked = true;

  const touches = (p) => T.nb[p].some((q) => T.locked[T.group[q]]);
  const borderEdges = (p) => net.pieces[p].edges.reduce((k, s) => k + (net.edges[Math.abs(s) - 1].border ? 1 : 0), 0);
  let best = anyLocked ? cand.filter(touches) : [];
  if (!best.length && !anyLocked) {
    best = cand.filter((p) => borderEdges(p) >= 2); // Ecken
    if (!best.length) best = cand.filter((p) => net.pieces[p].border);
  }
  if (!best.length) best = cand;

  // Teile auf dem Tisch vor Teilen in der Ablage, dann nah an der Mitte der Ansicht
  const score = (p) => {
    if (T.inTray[p]) return 1e15 + p;
    if (!center) return p;
    const [x, y] = T.toTable(T.group[p], T.cx[p], T.cy[p]);
    return (x - center[0]) ** 2 + (y - center[1]) ** 2;
  };
  let pick = best[0], s0 = score(pick);
  for (const p of best) { const s = score(p); if (s < s0) { s0 = s; pick = p; } }
  return pick;
}

/** Reihe und Spalte (ab 1) des Platzes von Teil p im Rahmen. */
export function placeOf(net, p) {
  const F = net.frame, P = net.pieces[p];
  return {
    r: Math.min(net.r, Math.max(1, Math.floor(((P.cy - F.y) / F.h) * net.r) + 1)),
    c: Math.min(net.c, Math.max(1, Math.floor(((P.cx - F.x) / F.w) * net.c) + 1)),
  };
}
