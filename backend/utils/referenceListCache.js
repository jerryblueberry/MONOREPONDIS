const TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 40;

const entries = new Map();
let generation = 0;

const keyFrom = (parts) => JSON.stringify(parts);

const get = (key) => {
  const hit = entries.get(key);
  if (!hit) return null;
  if (hit.expires <= Date.now()) {
    entries.delete(key);
    return null;
  }
  return hit.body;
};

const set = (key, body, stamp) => {
  if (stamp !== generation) return;
  if (entries.size >= MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    entries.delete(oldest);
  }
  entries.set(key, { body, expires: Date.now() + TTL_MS });
};

const clear = () => {
  generation += 1;
  entries.clear();
};

module.exports = {
  keyFrom,
  get,
  set,
  clear,
  generation: () => generation
};
