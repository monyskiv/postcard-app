import { describe, expect, it } from "vitest";
import { pageTabTitle, SITE_TAB_TITLE } from "./siteTitle";

describe("site tab titles", () => {
  it("uses the bilingual short form for list pages", () => {
    expect(SITE_TAB_TITLE).toBe("Поштівки Самбора · Sambir Postcards");
  });

  it("prefixes a page title to the English short form", () => {
    expect(pageTabTitle("Greetings from Lviv")).toBe("Greetings from Lviv · Sambir Postcards");
  });
});
