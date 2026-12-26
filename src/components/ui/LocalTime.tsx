import { formatWhen } from "@/lib/format";

/** Locale/timezone differ between server and browser, so tell React not to complain. */
export function LocalTime({ value }: { value: Date | string }) {
  return (
    <time dateTime={new Date(value).toISOString()} suppressHydrationWarning>
      {formatWhen(value)}
    </time>
  );
}
