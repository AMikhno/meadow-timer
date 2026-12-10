/**
 * Build a coin ledger for the current week from Monday-first counts.
 * @param {number[]} counts
 */
export function coinsThisWeek(counts) {
  const now = new Date();
  const monday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - ((now.getDay() + 6) % 7),
  );
  /** @type {Record<string, number>} */
  const ledger = {};
  counts.forEach((count, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (count > 0 && d <= now) ledger[key] = count;
  });
  return ledger;
}
