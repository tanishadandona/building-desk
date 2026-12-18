import os

from redis import Redis, RedisError

url = os.getenv("REDIS_URL")
client = Redis.from_url(url, socket_timeout=1, socket_connect_timeout=1) if url else None


def key(owner_id):
    return f"buildingdesk:v1:open:{owner_id}"


def open_count(owner_id, query):
    if client is None:
        return query()
    try:
        cached = client.get(key(owner_id))
        if cached is not None:
            return int(cached)
    except (RedisError, ValueError):
        return query()
    count = query()
    try:
        client.set(key(owner_id), count, ex=60)
    except RedisError:
        pass
    return count


def invalidate(owner_id):
    if client is not None:
        try:
            client.delete(key(owner_id))
        except RedisError:
            pass  # A stale count expires within a minute.
