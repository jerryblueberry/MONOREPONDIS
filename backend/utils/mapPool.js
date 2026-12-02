/**
 * Run async work over items with a concurrency limit (avoid stampeding Mongo).
 */
async function mapPool(items, concurrency, mapper) {
  const list = Array.isArray(items) ? items : [];
  const limit = Math.max(1, Math.min(Number(concurrency) || 8, 32));
  const results = new Array(list.length);
  let next = 0;

  async function worker() {
    while (next < list.length) {
      const i = next;
      next += 1;
      results[i] = await mapper(list[i], i);
    }
  }

  const runners = Array.from({ length: Math.min(limit, list.length) || 1 }, () => worker());
  await Promise.all(runners);
  return results;
}

module.exports = { mapPool };
