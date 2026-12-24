import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../core/api";
import { SyncLoop, backoffMs } from "../core/sync";
import type { SyncResponse } from "../core/types";

const response = (inGroup: boolean): SyncResponse => ({
  room: {
    inGroup,
    groupId: "g",
    groupName: "",
    sessionId: "",
    people: [],
    passwordProtected: false,
    authorized: true,
    isOwner: false,
  },
  events: [],
  roomVersion: "v",
});

describe("backoffMs", () => {
  it("waits longer for auth errors and grows for other failures", () => {
    expect(backoffMs(new ApiError(401, ""), 1)).toBe(15000);
    expect(backoffMs(new ApiError(409, ""), 1)).toBe(5000);
    expect(backoffMs(new Error("x"), 1)).toBe(1000);
    expect(backoffMs(new Error("x"), 3)).toBe(4000);
    expect(backoffMs(new Error("x"), 20)).toBe(10000);
  });
});

describe("SyncLoop", () => {
  it("asks without waiting first, then holds the request", async () => {
    const queries: Array<number | undefined> = [];
    let loop: SyncLoop;
    loop = new SyncLoop({
      signedIn: () => true,
      isHidden: () => false,
      cursor: () => ({ afterSequence: 0, roomVersion: "" }),
      fetchSync: async (query) => {
        queries.push(query.waitSeconds);
        if (queries.length === 3) loop.stop();
        return response(true);
      },
      onResponse: () => undefined,
      sleep: async () => undefined,
    });
    loop.start();
    await vi.waitFor(() => expect(queries).toHaveLength(3));
    expect(queries).toEqual([0, 25, 25]);
  });

  it("does not call the server while signed out or hidden", async () => {
    const fetchSync = vi.fn();
    let ticks = 0;
    let loop: SyncLoop;
    loop = new SyncLoop({
      signedIn: () => false,
      isHidden: () => true,
      cursor: () => ({ afterSequence: 0, roomVersion: "" }),
      fetchSync,
      onResponse: () => undefined,
      sleep: async () => {
        if (++ticks > 3) loop.stop();
      },
    });
    loop.start();
    await vi.waitFor(() => expect(ticks).toBeGreaterThan(3));
    expect(fetchSync).not.toHaveBeenCalled();
  });

  it("backs off after an error and recovers", async () => {
    const waits: number[] = [];
    const offline: boolean[] = [];
    const order: string[] = [];
    const holds: Array<number | undefined> = [];
    let calls = 0;
    let loop: SyncLoop;
    loop = new SyncLoop({
      signedIn: () => true,
      isHidden: () => false,
      cursor: () => ({ afterSequence: 0, roomVersion: "" }),
      fetchSync: async (query) => {
        holds.push(query.waitSeconds);
        calls++;
        if (calls === 2 || calls === 3) throw new Error("down");
        if (calls === 4) loop.stop();
        return response(true);
      },
      onResponse: () => order.push("room"),
      onOffline: (value) => {
        offline.push(value);
        order.push(value ? "lost" : "back");
      },
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    loop.start();
    await vi.waitFor(() => expect(calls).toBe(4));
    expect(waits).toEqual([1000, 2000]);
    expect(offline).toEqual([false, true, false]);
    expect(order).toEqual(["room", "back", "lost", "room", "back"]);
    expect(holds).toEqual([0, 25, 0, 0]);
  });

  it("gives up on a stalled request and backs off", async () => {
    vi.useFakeTimers();
    const waits: number[] = [];
    let calls = 0;
    let loop: SyncLoop;
    loop = new SyncLoop({
      signedIn: () => true,
      isHidden: () => false,
      cursor: () => ({ afterSequence: 0, roomVersion: "" }),
      fetchSync: (_query, signal) => {
        calls++;
        if (calls > 1) loop.stop();
        return new Promise((_resolve, reject) =>
          signal.addEventListener("abort", () => reject(new Error("aborted"))),
        );
      },
      onResponse: () => undefined,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    loop.start();
    await vi.advanceTimersByTimeAsync(11000);
    expect(waits).toEqual([1000]);
    vi.useRealTimers();
  });
});
