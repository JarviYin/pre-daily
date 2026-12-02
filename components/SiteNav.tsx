import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { PwaInstall } from "./PwaInstall";

export type NavKey =
  | "signal"
  | "news"
  | "for-you"
  | "markets"
  | "topic"
  | "scorecard"
  | "archive"
  | "about";

const NAV_ITEMS: { key: NavKey; label: string; href: string }[] = [
  { key: "signal", label: "信号早报", href: "/" },
  { key: "news", label: "新闻版", href: "/news" },
  { key: "for-you", label: "我的三条", href: "/for-you" },
  { key: "markets", label: "市场雷达", href: "/markets" },
  { key: "topic", label: "主题跟踪", href: "/topic" },
  { key: "scorecard", label: "复盘账本", href: "/scorecard" },
  { key: "archive", label: "归档", href: "/archive" },
];

export function SiteNav({
  active,
  date,
}: {
  active?: NavKey;
  date?: string;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-y-2 border-y border-line py-2">
      <nav
        aria-label="全站导航"
        className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] sm:gap-x-5"
      >
        {NAV_ITEMS.map((item) => {
          const href =
            item.key === "for-you" && date ? `/for-you?date=${date}` : item.href;
          const isActive = active === item.key;
          return (
            <Link
              key={item.key}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`py-1 transition-colors ${
                isActive
                  ? "border-b-[1.5px] border-fg font-medium text-fg"
                  : "text-muted hover:text-fg"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-2">
        <PwaInstall />
        <ThemeToggle />
      </div>
    </div>
  );
}
