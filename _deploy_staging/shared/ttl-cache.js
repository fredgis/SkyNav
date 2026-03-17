"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TTLCache = void 0;
class TTLCache {
    cache = new Map();
    ttlMs;
    maxSize;
    constructor(options = {}) {
        this.ttlMs = options.ttlMs ?? 5 * 60 * 1000;
        this.maxSize = options.maxSize ?? 200;
    }
    get(key) {
        const entry = this.cache.get(key);
        if (!entry)
            return undefined;
        if (entry.expiresAt < Date.now()) {
            this.cache.delete(key);
            return undefined;
        }
        return entry.data;
    }
    set(key, value) {
        if (this.cache.size >= this.maxSize) {
            // Evict oldest half (Map iterates in insertion order)
            const toDelete = Math.floor(this.maxSize / 2);
            const iter = this.cache.keys();
            for (let i = 0; i < toDelete; i++) {
                const k = iter.next().value;
                if (k !== undefined)
                    this.cache.delete(k);
            }
        }
        this.cache.set(key, { data: value, expiresAt: Date.now() + this.ttlMs });
    }
    clear() {
        this.cache.clear();
    }
    get size() {
        return this.cache.size;
    }
}
exports.TTLCache = TTLCache;
//# sourceMappingURL=ttl-cache.js.map