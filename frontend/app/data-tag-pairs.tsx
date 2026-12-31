import type { DataTagPair } from "./reports/reports-types";

export default function DataTagPairs({ pairs }: { pairs: DataTagPair[] }) {
  if (!pairs || pairs.length === 0) return null;
  return (
    <div className="data-pair-tags" aria-label="数据依据 tag（数据名称 + 数值）">
      {pairs.map((pair, index) => (
        <span className="data-pair-group" key={`${pair.name}-${pair.value}-${index}`} title={`${pair.name}: ${pair.value}`}>
          <span className="data-name-tag">{pair.name}</span>
          <span className="data-value-tag">{pair.value}</span>
        </span>
      ))}
    </div>
  );
}
