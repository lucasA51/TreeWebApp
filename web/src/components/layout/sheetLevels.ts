/** Collapsed to the headline figures, half open beside the map, or full screen. */
export type SheetLevel = "peek" | "half" | "full";

export const HEADER_HEIGHT = 112;
export const HALF = 0.56; // of the screen's height

/** The part of the screen that the sheet covers, as a CSS length. A full sheet leaves the map as it was at half. */
export const sheetCover = (level: SheetLevel) =>
  level === "peek" ? `calc(${HEADER_HEIGHT}px + var(--nav-height))` : `${HALF * 100}dvh`;
