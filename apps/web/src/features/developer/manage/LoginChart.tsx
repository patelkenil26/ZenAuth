"use client";

import { useState } from "react";
import type { Analytics } from "../api/manage.api";

const label = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Axis maximum: the next 1, 2 or 5 times a power of ten, and at least 4 so ticks stay whole numbers. */
const niceMax = (value: number) => {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 4)));
  return [1, 2, 4, 5, 10].map((step) => step * power).find((step) => step >= Math.max(value, 4))!;
};

/** Sign-ins per day. One series, so the panel title names it and there is no legend. */
export function LoginChart({ series }: { series: Analytics["series"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...series.map((d) => d.logins)));
  const active = hover === null ? undefined : series[hover];

  return (
    <figure>
      <div className="flex gap-2">
        <div className="flex h-48 w-8 flex-col justify-between text-right text-[0.65rem] leading-none text-muted-foreground" aria-hidden>
          <span>{max}</span>
          <span>{max / 2}</span>
          <span>0</span>
        </div>
        <div className="relative h-48 flex-1" onMouseLeave={() => setHover(null)}>
          <div className="absolute inset-x-0 top-0 border-t border-border/50" />
          <div className="absolute inset-x-0 top-1/2 border-t border-border/50" />
          <div className="absolute inset-x-0 bottom-0 border-t border-border" />
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {series.map((day, i) => (
              // The whole column is the hover / focus target, not just the bar
              <button
                key={day.date}
                type="button"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${label(day.date)}: ${day.logins} sign-ins by ${day.users} users`}
                className="flex h-full min-w-0 flex-1 items-end justify-center rounded-sm hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span
                  className="w-full max-w-6 rounded-t-[4px] bg-primary"
                  style={{ height: day.logins ? `max(3px, ${(day.logins / max) * 100}%)` : 0 }}
                />
              </button>
            ))}
          </div>
          {active && (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-lg border border-border bg-background px-3 py-2 text-xs shadow-lg"
              style={{
                left: `${((hover! + 0.5) / series.length) * 100}%`,
                translate: `${hover! < series.length / 4 ? "0" : hover! > (series.length * 3) / 4 ? "-100%" : "-50%"} -100%`,
              }}
            >
              <p className="font-semibold text-foreground">{label(active.date)}</p>
              <p className="text-muted-foreground">{active.logins} sign-ins · {active.users} users</p>
            </div>
          )}
        </div>
      </div>
      <figcaption className="ml-10 mt-2 flex justify-between text-[0.65rem] text-muted-foreground">
        <span>{label(series[0]!.date)}</span>
        <span>{label(series[series.length - 1]!.date)} (UTC)</span>
      </figcaption>

      <details className="mt-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">Show as table</summary>
        <div className="custom-scrollbar mt-2 max-h-56 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead>
              <tr><th className="py-1 font-medium">Day</th><th className="font-medium">Sign-ins</th><th className="font-medium">Users</th></tr>
            </thead>
            <tbody>
              {[...series].reverse().map((day) => (
                <tr key={day.date} className="border-t border-border/40">
                  <td className="py-1">{label(day.date)}</td><td>{day.logins}</td><td>{day.users}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
