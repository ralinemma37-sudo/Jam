import type { ProfileCardKey } from "@/src/components/profile/profileCardsPrefs";
import type { ProfileWidgetSize } from "@/src/components/profile/ProfileCard";

export type WidgetLayoutSpec = {
  key: ProfileCardKey;
  title: string;
  widgetSize: ProfileWidgetSize;
  height: number;
  rightLabel?: string;
};

export function chunk<T>(arr: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * Chaque carte `small` occupe une ligne pleine largeur (jamais deux colonnes = pas de bande « verticale »).
 * Les `medium` / `large` restent une carte par ligne.
 */
export function buildWidgetRows(items: WidgetLayoutSpec[]): WidgetLayoutSpec[][] {
  const smalls: WidgetLayoutSpec[] = [];
  const others: WidgetLayoutSpec[] = [];

  for (const w of items) {
    if (w.widgetSize === "small") {
      smalls.push(w);
    } else {
      others.push(w);
    }
  }

  return [...chunk(smalls, 1), ...others.map((w) => [w])];
}

export function cellWidthFor(row: WidgetLayoutSpec[], gridContentW: number, colW: number): number {
  if (
    row.length === 2 &&
    row[0].widgetSize === "small" &&
    row[1].widgetSize === "small"
  ) {
    return colW;
  }
  return gridContentW;
}

export function flatKeysFromRows(rows: WidgetLayoutSpec[][]): ProfileCardKey[] {
  return rows.flatMap((r) => r.map((w) => w.key));
}

export function slotMetrics(
  rows: WidgetLayoutSpec[][],
  gridGap: number
): { key: ProfileCardKey; y0: number; y1: number }[] {
  let y = 0;
  const out: { key: ProfileCardKey; y0: number; y1: number }[] = [];
  for (const row of rows) {
    const h = Math.max(...row.map((w) => w.height));
    for (const w of row) {
      out.push({ key: w.key, y0: y, y1: y + h });
    }
    y += h + gridGap;
  }
  return out;
}

export function reorderFlat(
  flat: ProfileCardKey[],
  key: ProfileCardKey,
  toIndex: number
): ProfileCardKey[] {
  const from = flat.indexOf(key);
  if (from === -1) return flat;
  const next = [...flat];
  next.splice(from, 1);
  const t = Math.max(0, Math.min(toIndex, next.length));
  next.splice(t, 0, key);
  return next;
}
