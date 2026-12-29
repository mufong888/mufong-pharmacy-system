import { supabase } from "./supabase";
import type { NhiDrugPriceChange } from "./parseNhiDrugTxt";

export async function importNhiPriceChanges(
  changes: NhiDrugPriceChange[],
  announcementNo: string,
  sourceFile: string,
  announcementDate: string | null = null,
  sourceUrl: string | null = null
): Promise<number> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("請先登入管理系統。");
  }

  if (changes.length === 0) {
    throw new Error("沒有可儲存的藥價異動資料。");
  }

  if (!announcementNo.trim()) {
    throw new Error("請輸入公告文號。");
  }

  const rows = changes.map((change) => ({
    user_id: user.id,
    drug_code: change.drug_code,
    drug_name: change.drug_name,
    new_price: change.new_price,
    effective_date: change.effective_date,
    expiry_date: change.expiry_date || null,
    announcement_no: announcementNo.trim(),
    announcement_date: announcementDate,
    source_file: sourceFile,
    source_url: sourceUrl,
  }));

  const batchSize = 200;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);

    const { error } = await supabase
      .from("nhi_price_changes")
      .upsert(batch, {
        onConflict:
          "user_id,drug_code,effective_date,announcement_no",
      });

    if (error) {
      throw new Error(
        `公告儲存失敗：${error.message}。部分資料可能已儲存，可重新匯入。`
      );
    }
  }

  return rows.length;
}

export async function loadNhiPriceChanges():
  Promise<NhiDrugPriceChange[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("請先登入管理系統。");
  }

  const allChanges: NhiDrugPriceChange[] = [];
  const pageSize = 500;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("nhi_price_changes")
      .select(
        "drug_code,drug_name,new_price,effective_date,expiry_date"
      )
      .eq("user_id", user.id)
      .order("effective_date", { ascending: true })
      .order("drug_code", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(
        `讀取藥價異動失敗：${error.message}`
      );
    }

    if (!data || data.length === 0) break;

    allChanges.push(
      ...data.map((change) => ({
        drug_code: change.drug_code,
        drug_name: change.drug_name,
        new_price: Number(change.new_price),
        effective_date: change.effective_date,
        expiry_date: change.expiry_date ?? "",
      }))
    );

    from += data.length;
  }

  return allChanges;
}