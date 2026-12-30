import type { TagRow } from "./tagging";

function stanceClass(stance: TagRow["stance"]): string {
  if (stance === "Strong Bull") return "stance-strong-bull";
  if (stance === "Bull") return "stance-bull";
  if (stance === "Strong Bear") return "stance-strong-bear";
  if (stance === "Bear") return "stance-bear";
  return "stance-neutral";
}

export default function TagRows({ rows, dense = false }: { rows: TagRow[]; dense?: boolean }) {
  return (
    <div className={`tag-rows${dense ? " dense" : ""}`} aria-label="产品 / 观点 / 期限 标签">
      {rows.map((row, index) => (
        <div className="tag-row" key={`${row.product}-${row.stance}-${row.horizon}-${index}`}>
          <span className="tag tag-product" title={row.product}>{row.product}</span>
          <span className={`tag tag-stance ${stanceClass(row.stance)}`}>{row.stance}</span>
          <span className="tag tag-horizon">{row.horizon}</span>
        </div>
      ))}
    </div>
  );
}
