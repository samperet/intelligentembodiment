const KEY = "ie_browser";

/**
 * A random name this browser gives itself. When someone comes back from the
 * payment page, the time and the coupon being held for them are still theirs.
 */
export function browserId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return ""; // storage unavailable: a hold lapses by itself after half an hour
  }
}
