export function numberIn(v: unknown, min: number, max: number) {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min || v > max)
    throw Error("Invalid input");
  return v;
}
export function link(v: unknown) {
  if (typeof v !== "string" || v.length > 800 || !/^https:\/\//.test(v))
    throw Error("Use an HTTPS link");
  if (!URL.canParse(v)) throw Error("Use an HTTPS link");
  const url = new URL(v);
  if (url.username || url.password) throw Error("Use a public link");
  return v;
}
export function batch(b: Record<string, unknown>) {
  const count = numberIn(b.units, 1, 8),
    cents = numberIn(b.cents, 1, 10000);
  const tier = numberIn(b.tier, 0, 1),
    ttl = numberIn(b.ttl, 60, 604800);
  return [count, cents * 100000, ttl, tier] as const;
}
