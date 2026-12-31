import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import {
  Fragment,
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { flushSync } from "react-dom";
import { useLocation } from "react-router-dom";
import type { Patient } from "./api";
import { PatientRow, PatientTable } from "./PatientRows";

function Spacer({ size }: { size: number }) {
  return size > 0 ? (
    <tr className="virtual-spacer" aria-hidden="true">
      <td colSpan={6} style={{ height: size }} />
    </tr>
  ) : null;
}

export function VirtualPatientList({ rows }: { rows: Patient[] }) {
  const location = useLocation();
  const viewport = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const getItemKey = useCallback((index: number) => rows[index].id, [rows]);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => viewport.current,
    estimateSize: () => 78,
    getItemKey,
    overscan: 5,
    // Retain the focused row while the viewport moves so focus survives scrolling.
    rangeExtractor: (range) => {
      const visible = defaultRangeExtractor(range);
      if (focused === null || visible.includes(focused)) return visible;
      return [...visible, focused].sort((a, b) => a - b);
    },
  });
  const items = virtualizer.getVirtualItems();

  function chartLink(index: number) {
    return viewport.current?.querySelector<HTMLAnchorElement>(
      `[data-index="${index}"] a`,
    );
  }

  function continueTab(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const index = (event.target as HTMLElement)
      .closest("[data-index]")
      ?.getAttribute("data-index");
    if (index == null) return;
    const next = Number(index) + (event.shiftKey ? -1 : 1);
    if (next < 0 || next >= rows.length) return;
    event.preventDefault();
    if (!chartLink(next)) {
      // Mount the adjacent row before moving focus across the virtual window.
      flushSync(() => setFocused(next));
    }
    chartLink(next)?.focus();
  }

  return (
    <div
      className="virtual-patients"
      ref={viewport}
      tabIndex={0}
      role="region"
      aria-label="Scrollable patient results"
      onKeyDown={continueTab}
      onFocus={(event) => {
        const index = (event.target as HTMLElement)
          .closest("[data-index]")
          ?.getAttribute("data-index");
        if (index != null) setFocused(Number(index));
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(null);
      }}
    >
      <PatientTable count={rows.length}>
        {items.map((item, index) => (
          <Fragment key={item.key}>
            <Spacer size={item.start - (items[index - 1]?.end ?? 0)} />
            <PatientRow
              patient={rows[item.index]}
              from={location.pathname + location.search}
              index={item.index}
              measure={virtualizer.measureElement}
            />
          </Fragment>
        ))}
        <Spacer size={virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0)} />
      </PatientTable>
    </div>
  );
}
