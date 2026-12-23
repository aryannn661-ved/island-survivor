// Per-client rate limiter to prevent packet flooding, spam, and speed/action exploits

export class RateLimiter {
  constructor() {
    this.buckets = new Map();
  }

  /**
   * Checks a sliding window limit for a given client + action key.
   * Returns true if allowed, false if rate limited.
   */
  allow(clientId, key, maxEvents, windowMs) {
    const composite = `${clientId}:${key}`;
    const now = Date.now();
    let list = this.buckets.get(composite);
    if (!list) {
      list = [];
      this.buckets.set(composite, list);
    }
    const cutoff = now - windowMs;
    while (list.length > 0 && list[0] < cutoff) {
      list.shift();
    }
    if (list.length >= maxEvents) {
      return false;
    }
    list.push(now);
    return true;
  }

  clearClient(clientId) {
    const prefix = `${clientId}:`;
    for (const key of this.buckets.keys()) {
      if (key.startsWith(prefix)) {
        this.buckets.delete(key);
      }
    }
  }
}
