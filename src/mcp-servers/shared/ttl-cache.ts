export class TTLCache<K, V> {
  private cache = new Map<K, { data: V; expiresAt: number }>();
  private readonly ttlMs: number;
  private readonly maxSize: number;

  constructor(options: { ttlMs?: number; maxSize?: number } = {}) {
    this.ttlMs = options.ttlMs ?? 5 * 60 * 1000;
    this.maxSize = options.maxSize ?? 200;
  }

  get(key: K): V | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt < Date.now()) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.data;
  }

  set(key: K, value: V): void {
    if (this.cache.size >= this.maxSize) {
      // Evict oldest half (Map iterates in insertion order)
      const toDelete = Math.floor(this.maxSize / 2);
      const iter = this.cache.keys();
      for (let i = 0; i < toDelete; i++) {
        const k = iter.next().value;
        if (k !== undefined) this.cache.delete(k);
      }
    }
    this.cache.set(key, { data: value, expiresAt: Date.now() + this.ttlMs });
  }

  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }
}
