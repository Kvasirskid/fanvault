/** Breadth-first route over the configured festival pathways (undirected, weighted by distance). */
export function buildRoute(paths, fromId, toId) {
  if (!fromId || !toId) return null;
  if (fromId === toId) return { steps: [], distance: 0, edgeKeys: new Set() };

  const adjacency = new Map();
  for (const path of paths) {
    const a = path.start_location_id;
    const b = path.end_location_id;
    const weight = path.distance ?? 1;
    if (!adjacency.has(a)) adjacency.set(a, []);
    if (!adjacency.has(b)) adjacency.set(b, []);
    adjacency.get(a).push({ to: b, weight, key: `${a}|${b}` });
    adjacency.get(b).push({ to: a, weight, key: `${b}|${a}` });
  }

  const distances = new Map([[fromId, 0]]);
  const previous = new Map();
  const queue = [fromId];

  while (queue.length > 0) {
    queue.sort((a, b) => distances.get(a) - distances.get(b));
    const current = queue.shift();
    if (current === toId) break;
    for (const edge of adjacency.get(current) ?? []) {
      const next = distances.get(current) + edge.weight;
      if (!distances.has(edge.to) || next < distances.get(edge.to)) {
        distances.set(edge.to, next);
        previous.set(edge.to, { from: current, key: edge.key });
        queue.push(edge.to);
      }
    }
  }

  if (!distances.has(toId)) return null;

  const steps = [];
  const edgeKeys = new Set();
  let cursor = toId;
  while (cursor !== fromId) {
    const step = previous.get(cursor);
    if (!step) return null;
    steps.unshift(cursor);
    edgeKeys.add(step.key);
    edgeKeys.add(step.key.split("|").reverse().join("|"));
    cursor = step.from;
  }
  steps.unshift(fromId);

  return { steps, distance: distances.get(toId), edgeKeys };
}