import { describe, expect, it } from "vitest";
import {
  ELLIPSIS,
  getPageItems,
  parsePageParam,
  parsePageSizeParam,
  withPage,
  withSize,
} from "./pagination";

describe("getPageItems", () => {
  it("shows a single page", () => {
    expect(getPageItems(1, 1)).toEqual([1]);
  });

  it("shows all 5 pages without dots", () => {
    expect(getPageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPageItems(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPageItems(5, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("shows all 7 pages without dots", () => {
    expect(getPageItems(1, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(getPageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(getPageItems(7, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("collapses 22 pages from the first page", () => {
    expect(getPageItems(1, 22)).toEqual([1, 2, ELLIPSIS, 22]);
  });

  it("collapses 22 pages from a middle page", () => {
    expect(getPageItems(11, 22)).toEqual([1, ELLIPSIS, 10, 11, 12, ELLIPSIS, 22]);
  });

  it("collapses 22 pages from the last page", () => {
    expect(getPageItems(22, 22)).toEqual([1, ELLIPSIS, 21, 22]);
  });

  it("shows the page number instead of dots when the gap is exactly one page", () => {
    // Gap between 1 and 3 is just page 2.
    expect(getPageItems(4, 22)).toEqual([1, 2, 3, 4, 5, ELLIPSIS, 22]);
    // Gap between 20 and 22 is just page 21.
    expect(getPageItems(19, 22)).toEqual([1, ELLIPSIS, 18, 19, 20, 21, 22]);
  });

  it("uses dots once there are 8 pages", () => {
    expect(getPageItems(1, 8)).toEqual([1, 2, ELLIPSIS, 8]);
  });

  it("clamps an out-of-range current page", () => {
    expect(getPageItems(99, 22)).toEqual([1, ELLIPSIS, 21, 22]);
    expect(getPageItems(0, 22)).toEqual([1, 2, ELLIPSIS, 22]);
  });

  it("returns nothing when there are no pages", () => {
    expect(getPageItems(1, 0)).toEqual([]);
  });
});

describe("parsePageParam", () => {
  it("parses whole numbers >= 1", () => {
    expect(parsePageParam("1")).toBe(1);
    expect(parsePageParam("3")).toBe(3);
  });

  it("falls back to page 1 for missing or invalid values", () => {
    expect(parsePageParam(null)).toBe(1);
    expect(parsePageParam("")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-2")).toBe(1);
    expect(parsePageParam("2.5")).toBe(1);
    expect(parsePageParam("99999999999999999999")).toBe(1);
  });

  it("rejects non-plain-digit forms that Number() would read as a page", () => {
    // Number() turns each of these into a valid page (3, 3, 10, 16),
    // so only the digits-only check stops them.
    for (const raw of ["3.0", " 3", "1e1", "0x10"]) {
      expect(parsePageParam(raw)).toBe(1);
    }
  });
});

describe("parsePageSizeParam", () => {
  it("defaults to 12 when missing", () => {
    expect(parsePageSizeParam(null)).toBe(12);
  });

  it("accepts every offered option", () => {
    for (const size of [12, 25, 50, 100, 200]) {
      expect(parsePageSizeParam(String(size))).toBe(size);
    }
  });

  it("falls back to 12 for invalid or unsupported values", () => {
    for (const raw of ["", "abc", "37", "1000", "-12", "50.5", "0"]) {
      expect(parsePageSizeParam(raw)).toBe(12);
    }
  });

  it("rejects non-plain-digit forms that Number() would read as an option", () => {
    // Number() turns each of these into an offered size (50, 50, 100, 25),
    // so only the digits-only check stops them.
    for (const raw of ["50.0", " 50", "1e2", "0x19"]) {
      expect(parsePageSizeParam(raw)).toBe(12);
    }
  });
});

describe("withPage", () => {
  it("sets page and keeps the other params", () => {
    const next = withPage(new URLSearchParams("q=lviv&size=50"), 3);
    expect(next.toString()).toBe("q=lviv&size=50&page=3");
  });

  it("leaves page 1 out of the URL", () => {
    const next = withPage(new URLSearchParams("q=lviv&page=4"), 1);
    expect(next.toString()).toBe("q=lviv");
  });
});

describe("withSize", () => {
  it("sets size, keeps the search and resets to page 1", () => {
    const next = withSize(new URLSearchParams("q=lviv&page=3"), 50);
    expect(next.toString()).toBe("q=lviv&size=50");
  });

  it("leaves the default size out of the URL", () => {
    const next = withSize(new URLSearchParams("size=50&page=2"), 12);
    expect(next.toString()).toBe("");
  });
});
