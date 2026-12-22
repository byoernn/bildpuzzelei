// 20 feste Fälle für die Prüfsummen (spiel.md, 10). Reihenfolge und Inhalt nicht ändern.
const SIZES = [[2048, 1536], [1536, 2048], [2048, 1152], [2048, 2048], [2048, 945]];
const COUNTS = [12, 49, 100, 300, 1000];
const EXTRAS = [{}, { randVerborgen: true }, { gleichfoermig: true }, {}];

export const GOLDEN_CASES = Array.from({ length: 20 }, (_, i) => {
  const [w, h] = SIZES[i % 5];
  const n = COUNTS[(i * 3) % 5];
  const extras = EXTRAS[i % 4];
  const seed = (i * 2654435761) >>> 0;
  return { key: `klassisch gen1 ${w}x${h} n${n} s${seed} ${JSON.stringify(extras)}`, w, h, n, seed, extras };
});
