import { supabase } from "./supabase";
import type { PharmacyDrug } from "./parsePharmacyDrugCsv";

export async function importPharmacyDrugs(
  drugs: PharmacyDrug[]
): Promise<number> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("請先登入管理系統。");
  }

  if (drugs.length === 0) {
    throw new Error("沒有可儲存的藥品資料。");
  }

  const rows = drugs.map((drug) => ({
    user_id: user.id,
    drug_code: drug.drug_code,
    drug_name: drug.drug_name,
    nhi_price: drug.nhi_price,
    cost_price: drug.cost_price,
    unit: drug.unit,
    manufacturer: drug.manufacturer,
    is_active: true,
  }));

  const batchSize = 200;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);

    const { error } = await supabase
      .from("pharmacy_drugs")
      .upsert(batch, {
        onConflict: "user_id,drug_code",
      });

    if (error) {
      throw new Error(
        `儲存第 ${i + 1} 筆起的資料失敗：${error.message}。前面批次可能已儲存，可重新匯入。`
      );
    }
  }

  return rows.length;
}

export async function loadPharmacyDrugs():
  Promise<PharmacyDrug[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("請先登入管理系統。");
  }

  const allDrugs: PharmacyDrug[] = [];
  const pageSize = 500;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("pharmacy_drugs")
      .select(
        "drug_code,drug_name,nhi_price,cost_price,unit,manufacturer"
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("drug_code")
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(
        `讀取藥品清單失敗：${error.message}`
      );
    }

    if (!data || data.length === 0) break;

    allDrugs.push(
      ...data.map((drug) => ({
        drug_code: drug.drug_code,
        drug_name: drug.drug_name,
        nhi_price:
          drug.nhi_price === null
            ? null
            : Number(drug.nhi_price),
        cost_price:
          drug.cost_price === null
            ? null
            : Number(drug.cost_price),
        unit: drug.unit ?? "",
        manufacturer: drug.manufacturer ?? "",
      }))
    );

    from += data.length;
  }

  return allDrugs;
}