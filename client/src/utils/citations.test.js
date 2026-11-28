import { describe, expect, it } from "vitest";
import { getCitationPages } from "./citations.js";

describe("getCitationPages", () => {
  it("prefers valid structured citation page numbers", () => {
    expect(getCitationPages("Answer [Page 90]", [25, 28, 25])).toEqual([
      25, 28,
    ]);
  });

  it("parses single-page and page-range citations when structured citations are absent", () => {
    expect(getCitationPages("First [Page 3], then [Pages 25-27].")).toEqual([
      3, 25, 26, 27,
    ]);
    expect(getCitationPages("See [Page 11].", [])).toEqual([11]);
  });

  it("ignores malformed and unreasonably large citation ranges", () => {
    expect(
      getCitationPages("Bad [Page 0], [Pages 2-9000], and [Page x]."),
    ).toEqual([]);
  });
});
