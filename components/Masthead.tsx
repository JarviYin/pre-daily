import Link from "next/link";
import { formatCnDate } from "@/lib/date";
import { FreshnessBadge } from "./FreshnessBadge";
import { SubscribeButton } from "./SubscribeCTA";
import { SiteNav } from "./SiteNav";

export function Masthead({
  date,
  generatedAt,
  editionNumber,
}: {
  date: string;
  generatedAt: string;
  editionNumber?: number;
}) {
  return (
    <header className="pt-10 sm:pt-14">
      <div className="flex flex-col items-center text-center">
        <Link href="/" className="group inline-block">
          <h1 className="font-mono text-[22px] font-semibold tracking-[0.22em] text-fg sm:text-[28px]">
            PREDICTION<span className="text-bull"> · </span>DAILY
          </h1>
        </Link>
        <p className="mt-2.5 text-[13px] tracking-wide text-muted">
          预测市场中文早报 · 每天 08:00，用 3 分钟读懂全球真金白银在重新定价什么
        </p>
        <SubscribeButton />
      </div>

      <SiteNav active="signal" date={date} />

      <div className="mt-3 flex flex-col items-center justify-between gap-1.5 text-[12px] text-faint sm:flex-row">
        <span className="tnum text-muted">
          {formatCnDate(date)}
          {editionNumber ? ` · 第 ${editionNumber} 刊` : ""}
        </span>
        <FreshnessBadge generatedAt={generatedAt} />
        <span>
          数据源{" "}
          <a
            href="https://polymarket.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted underline-offset-4 hover:text-fg hover:underline"
          >
            Polymarket
          </a>
          {" / "}
          <span>Kalshi 对照</span>
        </span>
      </div>
    </header>
  );
}
