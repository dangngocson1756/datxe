import { labels } from "@/lib/api";

const statusClass = (s: string) =>
  s === "COMPLETED" || s === "SUCCESS"
    ? "success"
    : s === "FAILED" || s === "CANCELLED"
      ? "muted"
      : "pending";
export default function Status({ value }: { value: string }) {
  return (
    <span className={"badge " + statusClass(value)}>
      <span />
      {labels[value] || value}
    </span>
  );
}
