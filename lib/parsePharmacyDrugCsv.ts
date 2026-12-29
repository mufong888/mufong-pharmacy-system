import Papa from "papaparse";

export interface PharmacyDrug {
  drug_code: string;
  drug_name: string;
  nhi_price: number | null;
  cost_price: number | null;
  unit: string;
  manufacturer: string;
}

function parsePrice(value: string): number | null {
  const cleaned = (value ?? "").replace(/,/g, "").trim();

  if (cleaned === "") return null;

  const number = Number(cleaned);

  return Number.isFinite(number) && number >= 0
    ? number
    : null;
}

export async function parsePharmacyDrugCsv(
  file: File
): Promise<PharmacyDrug[]> {
  const buffer = await file.arrayBuffer();

  const text = new TextDecoder("utf-8", {
    fatal: true,
  }).decode(buffer);

  const result = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: "greedy",
  });

  if (result.errors.length > 0) {
    throw new Error("CSV 格式錯誤，請確認原始匯出檔案。");
  }

  const drugs = new Map<string, PharmacyDrug>();

  for (const row of result.data) {
    if (row.length < 11) continue;

    const drugCode = (row[5] ?? "").trim().toUpperCase();
    const drugName = (row[6] ?? "").trim();

    if (!/^[A-Z0-9]{10}$/.test(drugCode)) continue;
    if (!drugName) continue;

    drugs.set(drugCode, {
      drug_code: drugCode,
      drug_name: drugName,
      nhi_price: parsePrice(row[7]),
      cost_price: parsePrice(row[8]),
      unit: (row[9] ?? "").trim(),
      manufacturer: (row[10] ?? "").trim(),
    });
  }

  if (drugs.size === 0) {
    throw new Error("找不到有效的健保藥品資料。");
  }

  return Array.from(drugs.values());
}