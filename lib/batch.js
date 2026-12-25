/** Runs fn over items with at most `limit` in flight. */
export async function mapLimit(items, limit, fn) {
  const list = [...items];
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const item = list[next++];
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
}

export const chunk = (items, size) => {
  const list = [...items];
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
};
