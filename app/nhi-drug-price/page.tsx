"use client";

import { useState, useEffect } from "react";

import {
  importPharmacyDrugs,
  loadPharmacyDrugs,
} from "../../lib/importPharmacyDrugs";

import {
  importNhiPriceChanges,
  loadNhiPriceChanges,
} from "../../lib/importNhiPriceChanges";

import {
  parsePharmacyDrugCsv,
  type PharmacyDrug,
} from "../../lib/parsePharmacyDrugCsv";

import {
  parseNhiDrugTxt,
  type NhiDrugPriceChange,
} from "../../lib/parseNhiDrugTxt";

import {
  matchNhiDrugPrice,
} from "../../lib/matchNhiDrugPrice";

const colors = {
  primary: "#84A59D",
  up: "#DC2626",
  down: "#16A34A",
  warning: "#EA580C",
  text: "#2f3e3e",
};

function formatPrice(value: number | null) {
  if (value === null) return "—";

  return value.toLocaleString("zh-TW", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

export default function NhiDrugPricePage() {
  const [drugs, setDrugs] = useState<PharmacyDrug[]>([]);
  const [changes, setChanges] = useState<NhiDrugPriceChange[]>([]);

  const [drugFile, setDrugFile] = useState("");
  const [nhiFile, setNhiFile] = useState("");

  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [announcementNo, setAnnouncementNo] = useState("");
  useEffect(() => {
  let cancelled = false;

  async function loadSavedData() {
    try {
      const [savedDrugs, savedChanges] =
        await Promise.all([
          loadPharmacyDrugs(),
          loadNhiPriceChanges(),
        ]);

      if (cancelled) return;

      setDrugs(savedDrugs);
      setChanges(savedChanges);

      if (savedDrugs.length > 0) {
        setDrugFile("資料庫已儲存");
      }

      if (savedChanges.length > 0) {
        setNhiFile("資料庫已儲存");
      }
    } catch (err) {
      if (!cancelled) {
        setError(
          err instanceof Error ? err.message : String(err)
        );
      }
    } finally {
      if (!cancelled) setLoading(false);
    }
  }

  loadSavedData();

  return () => {
    cancelled = true;
  };
}, []);

  const matched = matchNhiDrugPrice(drugs, changes);

  const upCount = matched.filter(
    (d) => d.change_type === "up"
  ).length;

  const downCount = matched.filter(
    (d) =>
      d.change_type === "down" ||
      d.change_type === "zero"
  ).length;

  const zeroCount = matched.filter(
    (d) => d.new_price === 0
  ).length;

  const belowCostCount = matched.filter(
    (d) => d.below_cost
  ).length;

  const filtered = matched.filter((drug) => {
    const keyword = search.trim().toLowerCase();

    const matchesSearch =
      drug.drug_code.toLowerCase().includes(keyword) ||
      drug.pharmacy_name.toLowerCase().includes(keyword) ||
      drug.drug_name.toLowerCase().includes(keyword);

    const matchesFilter =
      filter === "all" ||
      (filter === "up" && drug.change_type === "up") ||
      (filter === "down" &&
        ["down", "zero"].includes(drug.change_type)) ||
      (filter === "zero" && drug.new_price === 0) ||
      (filter === "loss" && drug.below_cost);

    return matchesSearch && matchesFilter;
  });

  async function handleDrugFile(file?: File) {
    if (!file) return;

    setError("");
    setDrugs([]);
    setDrugFile("");

    try {
      const data = await parsePharmacyDrugCsv(file);

      setDrugs(data);
      setDrugFile(file.name);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  async function handleNhiFile(file?: File) {
    if (!file) return;

    setError("");
    setChanges([]);
    setNhiFile("");

    try {
      const data = await parseNhiDrugTxt(file);

      setChanges(data);
      setNhiFile(file.name);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : String(err)
      );
    }
  }
async function saveAllData() {
  if (loading || saving) return;

  setError("");
  setMessage("");

  if (drugs.length === 0 || changes.length === 0) {
    setError("請先匯入兩份檔案。");
    return;
  }

  if (!announcementNo.trim()) {
    setError("請輸入健保署公告文號。");
    return;
  }

  if (
    drugFile === "資料庫已儲存" ||
    nhiFile === "資料庫已儲存"
  ) {
    setError("本次測試請重新選擇兩份原始檔案。");
    return;
  }

  setSaving(true);

  try {
    const drugCount = await importPharmacyDrugs(drugs);

    const changeCount = await importNhiPriceChanges(
      changes,
      announcementNo,
      nhiFile
    );

    setMessage(
      `儲存成功！藥局用藥 ${drugCount} 筆，健保公告 ${changeCount} 筆。`
    );
  } catch (err) {
    setError(
      err instanceof Error ? err.message : String(err)
    );
  } finally {
    setSaving(false);
  }
}

  const stats = [
    {
      title: "店內用藥品項",
      value: drugs.length,
      color: colors.text,
    },
    {
      title: "官方公告筆數",
      value: changes.length,
      color: colors.text,
    },
    {
      title: "符合異動品項",
      value: matched.length,
      color: colors.primary,
    },
    {
      title: "藥價調漲",
      value: upCount,
      color: colors.up,
    },
    {
      title: "藥價調降（含歸零）",
      value: downCount,
      color: colors.down,
    },
    {
      title: "健保價歸零",
      value: zeroCount,
      color: colors.down,
    },
    {
      title: "低於成本警示",
      value: belowCostCount,
      color: colors.warning,
    },
  ];

  return (
    <div style={{ color: colors.text }}>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>
        健保藥價管理
      </h1>

      <p style={{ color: "#64748B", marginBottom: 24 }}>
        牧風藥局｜健保藥價異動與成本分析
      </p>

      {/* 統計卡片 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit, minmax(155px, 1fr))",
          gap: 16,
          marginBottom: 24,
        }}
      >
        {stats.map((item) => (
          <div
            key={item.title}
            style={{
              background: "#FFFFFF",
              border: "1px solid #DCE8E5",
              borderRadius: 14,
              padding: 20,
            }}
          >
            <div style={{ fontSize: 14 }}>
              {item.title}
            </div>

            <div
              style={{
                fontSize: 30,
                fontWeight: 700,
                color: item.color,
                marginTop: 10,
              }}
            >
              {item.value.toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      {/* 檔案匯入 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit, minmax(250px, 1fr))",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #DCE8E5",
            borderRadius: 14,
            padding: 24,
          }}
        >
          <h3>藥局用藥清單</h3>

          <p style={{ color: "#64748B", fontSize: 14 }}>
            上傳申報系統匯出的 CSV 檔案
          </p>

          <input
            type="file"
            accept=".csv"
            onChange={(e) =>
              handleDrugFile(e.target.files?.[0])
            }
          />

          {drugFile && (
            <p style={{ color: colors.primary }}>
              ✓ {drugFile}｜{drugs.length} 筆
            </p>
          )}
        </div>

        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #DCE8E5",
            borderRadius: 14,
            padding: 24,
          }}
        >
          <h3>健保署藥價異動公告</h3>

          <p style={{ color: "#64748B", fontSize: 14 }}>
            上傳健保署官方 TXT 檔案
          </p>

          <input
            type="file"
            accept=".txt"
            onChange={(e) =>
              handleNhiFile(e.target.files?.[0])
            }
          />

          {nhiFile && (
            <p style={{ color: colors.primary }}>
              ✓ {nhiFile}｜{changes.length} 筆
            </p>
          )}
        </div>
      </div>

<div
  style={{
    background: "#FFFFFF",
    border: "1px solid #DCE8E5",
    borderRadius: 14,
    padding: 24,
    marginBottom: 24,
  }}
>
  <h3 style={{ marginTop: 0 }}>
    資料庫永久儲存
  </h3>

  <p style={{ color: "#64748B", fontSize: 14 }}>
    確認比對結果正確後，將資料儲存至系統。
  </p>

  <div
    style={{
      display: "flex",
      gap: 12,
      flexWrap: "wrap",
    }}
  >
    <input
      placeholder="請輸入健保署公告文號"
      value={announcementNo}
      disabled={saving || loading}
      onChange={(e) =>
        setAnnouncementNo(e.target.value)
      }
      style={{
        padding: "12px 14px",
        border: "1px solid #CBD5E1",
        borderRadius: 8,
        minWidth: 280,
      }}
    />

    <button
      onClick={saveAllData}
      disabled={
        saving ||
        loading ||
        !drugs.length ||
        !changes.length
      }
      style={{
        background: "#84A59D",
        color: "#FFFFFF",
        border: "none",
        borderRadius: 8,
        padding: "12px 24px",
        fontSize: 15,
        fontWeight: 600,
        cursor: saving || loading
          ? "not-allowed"
          : "pointer",
      }}
    >
      {loading
        ? "讀取資料中..."
        : saving
        ? "儲存中..."
        : "儲存至資料庫"}
    </button>
  </div>

  {message && (
    <p style={{ color: "#16A34A", fontWeight: 600 }}>
      {message}
    </p>
  )}
</div>

      {error && (
        <div
          style={{
            background: "#FEF2F2",
            color: "#DC2626",
            padding: 16,
            borderRadius: 10,
            marginBottom: 20,
          }}
        >
          {error}
        </div>
      )}

      {/* 比對結果 */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #DCE8E5",
          borderRadius: 14,
          padding: 24,
        }}
      >
        <h2 style={{ marginTop: 0 }}>
          藥價異動清單
        </h2>

        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 20,
          }}
        >
          <input
            placeholder="搜尋藥品名稱或健保代碼"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              padding: "10px 14px",
              border: "1px solid #CBD5E1",
              borderRadius: 8,
              minWidth: 240,
            }}
          />

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            style={{
              padding: "10px 14px",
              border: "1px solid #CBD5E1",
              borderRadius: 8,
            }}
          >
            <option value="all">全部異動</option>
            <option value="up">藥價調漲</option>
            <option value="down">藥價調降</option>
            <option value="zero">健保價歸零</option>
            <option value="loss">低於成本</option>
          </select>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 14,
              whiteSpace: "nowrap",
            }}
          >
            <thead>
              <tr style={{ background: "#BEE9E8" }}>
                {[
                  "健保代碼",
                  "藥品名稱",
                  "原健保價",
                  "新健保價",
                  "漲跌金額",
                  "漲跌幅",
                  "進貨成本",
                  "新單位價差",
                  "生效日期",
                  "狀態",
                ].map((title) => (
                  <th
                    key={title}
                    style={{
                      padding: 14,
                      textAlign: "left",
                    }}
                  >
                    {title}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filtered.map((drug, index) => {
                const color =
                  drug.change_type === "up"
                    ? colors.up
                    : ["down", "zero"].includes(
                        drug.change_type
                      )
                    ? colors.down
                    : colors.text;

                return (
                  <tr
                    key={`${drug.drug_code}-${drug.effective_date}-${index}`}
                    style={{
                      borderBottom: "1px solid #E2E8F0",
                      background:
                        index % 2 === 0
                          ? "#FFFFFF"
                          : "#F8FAFC",
                    }}
                  >
                    <td style={{ padding: 14 }}>
                      {drug.drug_code}
                    </td>

                    <td style={{ padding: 14 }}>
                      {drug.pharmacy_name}
                    </td>

                    <td style={{ padding: 14 }}>
                      {formatPrice(drug.old_price)}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color,
                        fontWeight: 700,
                      }}
                    >
                      {formatPrice(drug.new_price)}
                    </td>

                    <td style={{ padding: 14, color }}>
                      {drug.price_difference !== null &&
                      drug.price_difference > 0
                        ? "+"
                        : ""}
                      {formatPrice(drug.price_difference)}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color,
                        fontWeight: 700,
                      }}
                    >
                      {drug.change_percent === null
                        ? "—"
                        : `${drug.change_percent > 0 ? "▲" : "▼"} ${Math.abs(drug.change_percent).toFixed(2)}%`}
                    </td>

                    <td style={{ padding: 14 }}>
                      {formatPrice(drug.cost_price)}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color: drug.below_cost
                          ? colors.warning
                          : colors.text,
                      }}
                    >
                      {formatPrice(drug.new_profit)}
                    </td>

                    <td style={{ padding: 14 }}>
                      {drug.effective_date}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color: drug.below_cost
                          ? colors.warning
                          : color,
                      }}
                    >
                      {drug.new_price === 0
                        ? "健保價歸零"
                        : drug.below_cost
                        ? "⚠ 低於成本"
                        : drug.change_type === "up"
                        ? "調漲"
                        : drug.change_type === "down"
                        ? "調降"
                        : "原價待確認"}
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={10}
                    style={{
                      padding: 40,
                      textAlign: "center",
                      color: "#94A3B8",
                    }}
                  >
                    {!drugs.length || !changes.length
                      ? "請先匯入藥局 CSV 與健保署 TXT 檔案"
                      : "沒有符合條件的藥價異動"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p style={{ color: "#64748B", fontSize: 13 }}>
          共顯示 {filtered.length} 筆異動資料。
          原健保價以藥局匯出資料為準；
          成本價差須確認計價單位一致。
        </p>
      </div>
    </div>
  );
}