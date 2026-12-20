import { describe, expect, it } from "vitest";
import { applyVote, formatCount, toggleVote } from "@/lib/reactions";

describe("episode reactions", () => {
  it("adds a like to the real total", () => {
    expect(applyVote({ likes: 4, dislikes: 1, mine: null }, "like")).toEqual({ likes: 5, dislikes: 1, mine: "like" });
  });
  it("moves the vote when switching from like to dislike", () => {
    expect(applyVote({ likes: 5, dislikes: 1, mine: "like" }, "dislike")).toEqual({ likes: 4, dislikes: 2, mine: "dislike" });
  });
  it("removes the vote when the same button is tapped again", () => {
    expect(toggleVote("like", "like")).toBeNull();
    expect(applyVote({ likes: 5, dislikes: 1, mine: "like" }, null)).toEqual({ likes: 4, dislikes: 1, mine: null });
  });
  it("shortens large totals", () => {
    expect(formatCount(130)).toBe("130");
    expect(formatCount(12_740)).toBe("12.7K");
    expect(formatCount(2_000_000)).toBe("2M");
  });
});
