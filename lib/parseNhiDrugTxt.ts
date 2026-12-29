export interface NhiDrugPriceChange {
  drug_code: string;
  drug_name: string;
  new_price: number;
  effective_date: string;
  expiry_date: string;
}

function parseRocDate(value: string): string {
  if (!/^\d{7}$/.test(value)) {
    throw new Error(`無效的民國日期：${value}`);
  }

  const year = Number(value.slice(0, 3)) + 1911;
  const month = value.slice(3, 5);
  const day = value.slice(5, 7);

  const iso = `${year}-${month}-${day}`;
  const date = new Date(`${iso}T00:00:00Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== iso
  ) {
    throw new Error(`無效的日期：${value}`);
  }

  return iso;
}

export async function parseNhiDrugTxt(
  file: File
): Promise<NhiDrugPriceChange[]> {
  const buffer = await file.arrayBuffer();

  let text: string;

  try {
    text = new TextDecoder("utf-8", {
      fatal: true,
    }).decode(buffer);
  } catch {
    text = new TextDecoder("big5", {
      fatal: true,
    }).decode(buffer);
  }

  const lines = text.split(/\r?\n/);

  const changes: NhiDrugPriceChange[] = [];

  const pattern =
    /^.{17}([A-Z0-9]{10})\s+(\d+(?:\.\d+)?)\s+(\d{7})\s+(\d{7})\s+(.{120})/;

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) continue;
    if (trimmed.includes("藥品代碼")) continue;
    if (trimmed.startsWith("--")) continue;

    const match = line.match(pattern);

    if (!match) {
      throw new Error(
        `無法解析健保署資料：${trimmed.slice(0, 60)}`
      );
    }

    const [
      ,
      drugCode,
      price,
      startDate,
      endDate,
      drugName,
    ] = match;

    changes.push({
      drug_code: drugCode,
      drug_name: drugName.trim(),
      new_price: Number(price),
      effective_date: parseRocDate(startDate),
      expiry_date: parseRocDate(endDate),
    });
  }

  if (changes.length === 0) {
    throw new Error("找不到健保署藥價異動資料。");
  }

  return changes;
}