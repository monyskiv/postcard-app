// Single source of truth for the site name. Used for the home page heading,
// every page's browser tab title, and (via a Vite plugin in vite.config.ts)
// the static <title> in index.html.
export const SITE_TITLE = {
  uk: "Колекція поштівок Самбора",
  en: "Sambir Postcard Collection",
  shortUk: "Поштівки Самбора",
  shortEn: "Sambir Postcards",
} as const;

/** Tab title for home/list pages: "Поштівки Самбора · Sambir Postcards" */
export const SITE_TAB_TITLE = `${SITE_TITLE.shortUk} · ${SITE_TITLE.shortEn}`;

/** Tab title for a specific page: "<page> · Sambir Postcards" */
export function pageTabTitle(page: string): string {
  return `${page} · ${SITE_TITLE.shortEn}`;
}
