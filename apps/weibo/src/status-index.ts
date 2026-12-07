import { createLru } from "@previewer/core/infra/lru";
import { interceptNetwork } from "@previewer/core/infra/network-interceptor";

import type { WeiboStatusRecord } from "#media";
import { collectStatuses } from "#media";

export interface StatusIndexOptions {
  capacity?: number;
  requestDetail?: (id: string, signal?: AbortSignal) => Promise<unknown>;
}

interface AlbumEntry {
  mid: string;
  pid?: string;
}

interface AlbumState {
  pages: Map<string, AlbumEntry[]>;
  entries: AlbumEntry[];
  byPid: Map<string, string>;
}

async function requestWeiboStatus(id: string, signal?: AbortSignal) {
  const page = typeof unsafeWindow === "undefined" ? window : unsafeWindow;
  const request = page.fetch.bind(page);
  const response = await request(
    `${page.location.origin}/ajax/statuses/show?id=${encodeURIComponent(id)}&locale=zh-CN&isGetLongText=true`,
    {
      credentials: "same-origin",
      signal,
      headers: {
        Accept: "application/json, text/plain, */*",
        "X-Requested-With": "XMLHttpRequest",
      },
    }
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function createStatusIndex(options: StatusIndexOptions = {}) {
  const capacity = Math.max(1, Math.floor(options.capacity ?? 500));
  const records = createLru<WeiboStatusRecord>(capacity);
  const aliases = new Map<string, string>();
  const pictures = new Map<string, string>();
  const inflight = new Map<string, Promise<WeiboStatusRecord | undefined>>();
  const listeners = new Set<(record: WeiboStatusRecord) => void>();
  const aliasLimit = Math.max(1_000, capacity * 8);
  const requestDetail = options.requestDetail ?? requestWeiboStatus;
  const albums = createLru<AlbumState>(16);
  let activeAlbumUid: string | undefined;

  function addAlbumPage(url: string, payload: unknown) {
    const params = new URL(url).searchParams;
    const uid = params.get("uid") ?? "";
    const since =
      params.get("sinceid") ??
      params.get("since_id") ??
      (params.has("has_album") ? "0" : "");
    if (!since) return;
    const album = albums.get(uid) ?? {
      pages: new Map(),
      entries: [],
      byPid: new Map(),
    };
    const entries = readAlbumEntries(payload);
    if (since === "0" && !album.pages.has("0")) {
      album.pages = new Map([["0", entries], ...album.pages]);
    } else {
      album.pages.set(since, entries);
    }
    album.entries = Array.from(album.pages.values()).flat();
    album.byPid = new Map();
    for (const entry of album.entries) {
      if (entry.pid) album.byPid.set(entry.pid, entry.mid);
    }
    albums.set(uid, album);
    if (since === "0" || activeAlbumUid === undefined) {
      activeAlbumUid = uid;
    }
  }

  function remember(map: Map<string, string>, key: string, value: string) {
    map.delete(key);
    map.set(key, value);
    while (map.size > aliasLimit) {
      const oldest = map.keys().next();
      if (oldest.done) break;
      map.delete(oldest.value);
    }
  }

  function store(record: WeiboStatusRecord) {
    const { aliases: recordAliases, ...rest } = record;
    const existing = records.get(rest.id);
    const picturesFromRecord =
      rest.complete || !existing?.pictures.length
        ? rest.pictures
        : existing.pictures;
    const merged: WeiboStatusRecord = {
      ...existing,
      ...rest,
      mid: rest.mid ?? existing?.mid,
      mblogid: rest.mblogid ?? existing?.mblogid,
      uid: rest.uid ?? existing?.uid,
      link: rest.link ?? existing?.link,
      liked: rest.liked === undefined ? existing?.liked : rest.liked,
      likeCount: rest.likeCount ?? existing?.likeCount,
      pictures: picturesFromRecord,
      complete: Boolean(rest.complete || existing?.complete),
      video: rest.complete ? rest.video : (rest.video ?? existing?.video),
    };
    records.set(merged.id, merged);
    for (const alias of [
      merged.id,
      merged.mid,
      merged.mblogid,
      ...(recordAliases ?? []),
    ]) {
      if (alias) remember(aliases, alias, merged.id);
    }
    for (const picture of merged.pictures) {
      remember(pictures, picture.id, merged.id);
    }
    for (const listener of listeners) {
      try {
        listener(merged);
      } catch {
        // A preview update must not interrupt the page response.
      }
    }
  }

  function get(id: string | undefined) {
    if (!id) return;
    const key = aliases.get(id) ?? id;
    return records.get(key);
  }

  function byPicture(id: string | undefined) {
    if (!id) return;
    const key = pictures.get(id);
    return key ? records.get(key) : undefined;
  }

  function add(payload: unknown, url?: string) {
    if (url && isImageWall(url)) addAlbumPage(url, payload);
    for (const record of collectStatuses(payload)) store(record);
  }

  function albumStatusAt(position: number, uid?: string, picture?: string) {
    const targetUid = uid ?? activeAlbumUid;
    const album = targetUid !== undefined ? albums.get(targetUid) : undefined;
    const entry = album?.entries[position];
    if (entry && picture && entry.pid && entry.pid !== picture) {
      return undefined;
    }
    return entry?.mid;
  }

  function albumStatusByPicture(picture: string | undefined, uid?: string) {
    if (!picture) return undefined;
    const targetUid = uid ?? activeAlbumUid;
    const album = targetUid !== undefined ? albums.get(targetUid) : undefined;
    return album?.byPid.get(picture);
  }

  function setLike(id: string, liked: boolean, likeCount: number) {
    const key = aliases.get(id) ?? id;
    const existing = records.get(key);
    const updated: WeiboStatusRecord = existing
      ? { ...existing, liked, likeCount }
      : {
          id: key,
          ...(/^\d+$/.test(key) ? { mid: key } : {}),
          liked,
          likeCount,
          pictures: [],
        };
    records.set(updated.id, updated);
    for (const alias of [updated.id, updated.mid, updated.mblogid]) {
      if (alias) remember(aliases, alias, updated.id);
    }
    for (const listener of listeners) {
      try {
        listener(updated);
      } catch {
        // A preview update must not interrupt the page response.
      }
    }
    return updated;
  }

  function subscribe(listener: (record: WeiboStatusRecord) => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function load(id: string, signal?: AbortSignal) {
    const pending = inflight.get(id);
    if (pending) return pending;
    const request = requestDetail(id, signal)
      .then((payload) => {
        add(payload);
        return get(id);
      })
      .finally(() => inflight.delete(id));
    inflight.set(id, request);
    return request;
  }

  async function resolve(
    id: string,
    signal?: AbortSignal,
    force = false
  ): Promise<WeiboStatusRecord | undefined> {
    const existing = get(id);
    if (!force && existing?.complete) return existing;
    try {
      return (await load(id, signal)) ?? existing;
    } catch {
      return existing;
    }
  }

  return {
    add,
    get,
    byPicture,
    albumStatusAt,
    albumStatusByPicture,
    setLike,
    subscribe,
    resolve,
  };
}

export type StatusIndex = ReturnType<typeof createStatusIndex>;

export function isWeiboAjax(url: string) {
  try {
    const parsed = new URL(url);
    return (
      /(?:^|\.)weibo\.com$/i.test(parsed.hostname) &&
      parsed.pathname.includes("/ajax/") &&
      !/\/ajax\/statuses\/(?:setLike|cancelLike)(?:\/|$)/i.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

function isImageWall(url: string) {
  try {
    return new URL(url).pathname.includes("/ajax/profile/getImageWall");
  } catch {
    return false;
  }
}

function readAlbumEntries(payload: unknown): AlbumEntry[] {
  if (typeof payload !== "object" || payload === null) return [];
  const data = (payload as Record<string, unknown>).data;
  if (typeof data !== "object" || data === null) return [];
  const list = (data as Record<string, unknown>).list;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const record = item as Record<string, unknown>;
    const mid = record.mid;
    if (typeof mid !== "string") return [];
    const pid =
      typeof record.pid === "string"
        ? record.pid
        : typeof record.pic_id === "string"
          ? record.pic_id
          : undefined;
    return [pid ? { mid, pid } : { mid }];
  });
}

export function captureStatuses(
  page: Parameters<typeof interceptNetwork>[0],
  capacity?: number
) {
  const index = createStatusIndex({ capacity });
  interceptNetwork(page, isWeiboAjax, (payload, url) =>
    index.add(payload, url)
  );
  return index;
}
