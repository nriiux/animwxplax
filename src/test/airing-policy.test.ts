import { describe, expect, it } from "vitest";
import { episodeIdentity, nextScan, sameReleaseTitle, scanDue, zonedDay, type ScanPolicy } from "@/lib/airing-policy";

const saturday: ScanPolicy = { enabled: true, days: [6], status: "RELEASING", airingAt: "2026-10-18T03:00:00Z", lastAttempt: null };
describe("Confirmed airing synchronization", () => {
  it("uses Saturday 9 PM in Honduras for Sunday 03:00 UTC", () => { expect(zonedDay(new Date("2026-10-18T03:00:00Z"))).toEqual({ weekday: 6, date: "2026-10-17", hour: 21 }); });
  it("does not scan on other weekdays", () => { expect(scanDue(saturday, new Date("2026-10-16T15:00:00Z"))).toBe(false); });
  it("scans in the morning on the emission day", () => { expect(scanDue(saturday, new Date("2026-10-17T15:00:00Z"))).toBe(true); });
  it("checks every five hours outside the premiere hour", () => {
    const policy = { ...saturday, lastAttempt: "2026-10-17T15:00:00Z" };
    expect(scanDue(policy, new Date("2026-10-17T19:55:00Z"))).toBe(false);
    expect(scanDue(policy, new Date("2026-10-17T20:00:00Z"))).toBe(true);
  });
  it("checks every five minutes between 9 and 10 PM", () => {
    const policy = { ...saturday, lastAttempt: "2026-10-18T03:00:00Z" };
    expect(scanDue(policy, new Date("2026-10-18T03:04:00Z"))).toBe(false);
    expect(scanDue(policy, new Date("2026-10-18T03:05:00Z"))).toBe(true);
    expect(scanDue(policy, new Date("2026-10-18T04:00:00Z"))).toBe(false);
  });
  it("keeps disabled series disabled", () => { expect(nextScan({ ...saturday, enabled: false }, new Date("2026-10-17T15:00:00Z"))).toBeNull(); });
  it("retries failed scans on the same airing day", () => { expect(scanDue({ ...saturday, failures: 1, lastAttempt: "2026-10-17T15:00:00Z" }, new Date("2026-10-17T15:10:00Z"))).toBe(true); });
  it("distinguishes season 1 episode 1 from season 2 episode 1", () => { expect(episodeIdentity(1, 1)).not.toBe(episodeIdentity(2, 1)); expect(episodeIdentity(null, 1)).toBe(episodeIdentity(1, 1)); });
  it("does not confuse Black Clover with Black Clover Season 2", () => { expect(sameReleaseTitle("Black Clover", "Black Clover Season 2")).toBe(false); expect(sameReleaseTitle("Black Clover (TV)", "Black Clover")).toBe(true); });
});