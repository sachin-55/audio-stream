import { redisClient } from '@/database/redis.js';

export const redisHelpers = {
  // ==========================================
  // 1. JSON CACHING (API responses, audio metadata, playlists)
  // ==========================================

  /** Store any JSON-serializable object with an optional TTL (in seconds) */
  async setRedisJson<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const serialized = JSON.stringify(value);
    if (ttlSeconds) {
      await redisClient.set(key, serialized, 'EX', ttlSeconds);
    } else {
      await redisClient.set(key, serialized);
    }
  },

  /** Retrieve and parse a typed JSON object */
  async getRedisJson<T>(key: string): Promise<T | null> {
    const data = await redisClient.get(key);
    if (!data) return null;
    try {
      return JSON.parse(data) as T;
    } catch {
      return null;
    }
  },

  /** Cache-aside pattern: returns cached data or runs fetcher and caches result */
  async getOrSetRedisJson<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlSeconds = 3600,
  ): Promise<T> {
    const cached = await this.getRedisJson<T>(key);
    if (cached !== null) return cached;

    const fresh = await fetcher();
    await this.setRedisJson(key, fresh, ttlSeconds);
    return fresh;
  },

  // ==========================================
  // 2. KEY MANAGEMENT & INVALIDATION
  // ==========================================

  /** Delete one or more exact keys */
  async delRedisKeys(...keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;
    return redisClient.del(...keys);
  },

  /** Safely delete keys by pattern (e.g., "music:123:*") without blocking Redis */
  async delByPatternRedis(pattern: string): Promise<number> {
    let cursor = '0';
    let deletedCount = 0;

    do {
      const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        deletedCount += await redisClient.del(...keys);
      }
    } while (cursor !== '0');

    return deletedCount;
  },

  /** Check if a key exists */
  async existsRedis(key: string): Promise<boolean> {
    return (await redisClient.exists(key)) === 1;
  },

  /** Update expiration on an existing key */
  async expireRedis(key: string, ttlSeconds: number): Promise<boolean> {
    return (await redisClient.expire(key, ttlSeconds)) === 1;
  },

  // ==========================================
  // 3. HASHES (Job progress, user sessions, play counters)
  // ==========================================

  /** Set multiple fields on a hash (great for tracking FFmpeg job progress) */
  async setHashRedis(
    key: string,
    data: Record<string, string | number>,
    ttlSeconds?: number,
  ): Promise<void> {
    await redisClient.hset(key, data);
    if (ttlSeconds) {
      await redisClient.expire(key, ttlSeconds);
    }
  },

  /** Get all fields of a hash */
  async getHashRedis<T extends Record<string, string>>(key: string): Promise<T | null> {
    const data = await redisClient.hgetall(key);
    return Object.keys(data).length > 0 ? (data as T) : null;
  },

  /** Atomically increment a specific numeric field in a hash (e.g., track stream count) */
  async incrHashFieldRedis(key: string, field: string, amount = 1): Promise<number> {
    return redisClient.hincrby(key, field, amount);
  },
  async getHashFieldRedis(key: string, field: string): Promise<string | null> {
    return redisClient.hget(key, field);
  },

  async delHashFieldRedis(key: string, field: string): Promise<number> {
    return redisClient.hdel(key, field);
  },

  // ==========================================
  // 4. DISTRIBUTED LOCKS (Prevent duplicate FFmpeg jobs)
  // ==========================================

  /** Acquire a lock; returns true if acquired, false if already locked */
  async acquireLockRedis(lockKey: string, ttlSeconds = 30): Promise<boolean> {
    const result = await redisClient.set(lockKey, '1', 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  },

  /** Release a lock */
  async releaseLockRedis(lockKey: string): Promise<void> {
    await redisClient.del(lockKey);
  },

  // ==========================================
  // 5. RATE LIMITING & COUNTERS
  // ==========================================

  /** Fixed-window rate limiter: returns whether request is allowed & remaining quota */
  async checkRateLimitRedis(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<{ allowed: boolean; remaining: number; resetIn: number }> {
    const current = await redisClient.incr(key);
    if (current === 1) {
      await redisClient.expire(key, windowSeconds);
    }
    const ttl = await redisClient.ttl(key);
    return {
      allowed: current <= limit,
      remaining: Math.max(0, limit - current),
      resetIn: ttl > 0 ? ttl : windowSeconds,
    };
  },

  // ==========================================
  // 6. SETS (Unique listeners, active tags, online users)
  // ==========================================

  /** Add unique item(s) to a set */
  async addToSetRedis(key: string, ...members: string[]): Promise<number> {
    return redisClient.sadd(key, ...members);
  },

  /** Check if an item exists in a set */
  async isInSetRedis(key: string, member: string): Promise<boolean> {
    return (await redisClient.sismember(key, member)) === 1;
  },

  /** Get total unique count in a set */
  async getSetCountRedis(key: string): Promise<number> {
    return redisClient.scard(key);
  },

  // ==========================================
  // 7. SORTED SETS (Trending tracks, top charts)
  // ==========================================

  /** Increment score for a leaderboard/trending item */
  async incrScoreRedis(key: string, member: string, score = 1): Promise<string> {
    return redisClient.zincrby(key, score, member);
  },

  /** Get top N items ranked highest to lowest */
  async getTopRankedRedis(
    key: string,
    count = 10,
  ): Promise<Array<{ member: string; score: number }>> {
    const raw = await redisClient.zrevrange(key, 0, count - 1, 'WITHSCORES');
    const results: Array<{ member: string; score: number }> = [];
    for (let i = 0; i < raw.length; i += 2) {
      results.push({ member: raw[i] as string, score: Number(raw[i + 1]) });
    }
    return results;
  },

  // ==========================================
  // 8. PUB/SUB (Real-time transcoding status updates)
  // ==========================================

  /** Publish an event payload to a channel */
  async publishRedis<T>(channel: string, payload: T): Promise<number> {
    return redisClient.publish(channel, JSON.stringify(payload));
  },
};
