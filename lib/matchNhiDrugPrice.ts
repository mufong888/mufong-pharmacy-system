import type { PharmacyDrug } from "./parsePharmacyDrugCsv";
import type { NhiDrugPriceChange } from "./parseNhiDrugTxt";

export type ChangeType =
  | "up"
  | "down"
  | "zero"
  | "unchanged"
  | "unknown";

export interface MatchedDrugPrice
  extends NhiDrugPriceChange {
  pharmacy_name: string;
  old_price: number | null;
  cost_price: number | null;
  unit: string;
  manufacturer: string;
  price_difference: number | null;
  change_percent: number | null;
  change_type: ChangeType;
  old_profit: number | null;
  new_profit: number | null;
  below_cost: boolean;
}

export function matchNhiDrugPrice(
  drugs: PharmacyDrug[],
  changes: NhiDrugPriceChange[]
): MatchedDrugPrice[] {
  const drugMap = new Map(
    drugs.map((drug) => [drug.drug_code, drug])
  );

  const matched: MatchedDrugPrice[] = [];

  for (const change of changes) {
    const drug = drugMap.get(change.drug_code);

    if (!drug) continue;

    const oldPrice = drug.nhi_price;
    const newPrice = change.new_price;

    // 成本為 0 時視為尚未確認
    const cost =
      drug.cost_price !== null && drug.cost_price > 0
        ? drug.cost_price
        : null;

    const difference =
      oldPrice === null
        ? null
        : Number((newPrice - oldPrice).toFixed(4));

    const percent =
      oldPrice !== null && oldPrice > 0
        ? Number(
            (((newPrice - oldPrice) / oldPrice) * 100)
              .toFixed(2)
          )
        : null;

    let changeType: ChangeType = "unknown";

    if (oldPrice !== null) {
      if (newPrice === oldPrice) {
        changeType = "unchanged";
      } else if (newPrice === 0) {
        changeType = "zero";
      } else if (newPrice > oldPrice) {
        changeType = "up";
      } else {
        changeType = "down";
      }
    }

    // 排除價格沒有改變的品項
    if (changeType === "unchanged") continue;

    matched.push({
      ...change,
      pharmacy_name: drug.drug_name,
      old_price: oldPrice,
      cost_price: cost,
      unit: drug.unit,
      manufacturer: drug.manufacturer,
      price_difference: difference,
      change_percent: percent,
      change_type: changeType,

      old_profit:
        cost !== null && oldPrice !== null
          ? Number((oldPrice - cost).toFixed(4))
          : null,

      new_profit:
        cost !== null
          ? Number((newPrice - cost).toFixed(4))
          : null,

      below_cost:
        cost !== null && newPrice < cost,
    });
  }

  return matched.sort(
    (a, b) =>
      a.effective_date.localeCompare(b.effective_date) ||
      a.drug_code.localeCompare(b.drug_code)
  );
}