/** 120 → "$120", 63.75 → "$63.75" */
export const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
