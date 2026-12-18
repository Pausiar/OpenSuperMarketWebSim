import { describe, expect, it } from "vitest";
import { categoryIndex, sceneBounds } from "./art";
import { project, shade, unproject } from "./gfx";
import { facingOf, tintFor } from "./scene";

describe("iso", () => {
  it("unproject inverts project on tile corners", () => {
    for (const [x, y] of [[0, 0], [3, 5], [11, 2]]) {
      const p = project(x, y);
      const q = unproject(p.x, p.y);
      expect(q.x).toBeCloseTo(x, 5);
      expect(q.y).toBeCloseTo(y, 5);
    }
  });

  it("scene bounds contain the whole room", () => {
    const b = sceneBounds(12, 9);
    const far = project(12, 9);
    expect(b.maxX).toBeGreaterThan(project(12, 0).x);
    expect(b.minX).toBeLessThan(project(0, 9).x);
    expect(b.maxY).toBeGreaterThan(far.y);
    expect(b.minY).toBeLessThan(project(1, 1).y);
  });

  it("categoryIndex is stable and covers all 8 categories", () => {
    expect(categoryIndex("eq_7")).toBe(categoryIndex("eq_7"));
    const seen = new Set(Array.from({ length: 400 }, (_, i) => categoryIndex(`eq_${i}`)));
    expect(seen.size).toBe(8);
  });

  it("facing mirrors opposite tile directions", () => {
    expect(facingOf("down").facing).toBe("front");
    expect(facingOf("right")).toEqual({ facing: "front", mirror: true });
    expect(facingOf("left").facing).toBe("back");
  });

  it("shade clamps and tint is null at noon", () => {
    expect(shade("#ffffff", 2)).toBe("#ffffff");
    expect(tintFor(12)).toBeNull();
  });
});
