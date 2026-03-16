export declare class TTLCache<K, V> {
    private cache;
    private readonly ttlMs;
    private readonly maxSize;
    constructor(options?: {
        ttlMs?: number;
        maxSize?: number;
    });
    get(key: K): V | undefined;
    set(key: K, value: V): void;
    clear(): void;
    get size(): number;
}
