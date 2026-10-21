import { useState } from "react";
import type { PointerEvent } from "react";

export interface Brush {
  readonly from: number;
  readonly to: number;
}

const MIN_DRAG_PX = 6;

export const useBrush = (
  width: number,
  domain: Brush,
  onSelect: (range: Brush | null) => void,
  onTap: () => void
) => {
  const [drag, setDrag] = useState<{
    readonly a: number;
    readonly b: number;
  } | null>(null);

  const local = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();

    return Math.max(0, Math.min(width, event.clientX - box.left));
  };

  const timeAt = (x: number) =>
    domain.from + (x / Math.max(1, width)) * (domain.to - domain.from);

  return {
    handlers: {
      onPointerCancel: () => {
        setDrag(null);
      },
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0) {
          return;
        }

        event.currentTarget.setPointerCapture(event.pointerId);
        const x = local(event);
        setDrag({ a: x, b: x });
      },
      onPointerMove: (event: PointerEvent) => {
        if (drag !== null) {
          const x = local(event);
          setDrag({ a: drag.a, b: x });
        }
      },
      onPointerUp: (event: PointerEvent) => {
        if (drag === null) {
          return;
        }

        const b = local(event);
        setDrag(null);

        if (Math.abs(b - drag.a) < MIN_DRAG_PX) {
          onTap();

          return;
        }

        const left = Math.min(drag.a, b);
        const right = Math.max(drag.a, b);
        onSelect({
          from: Math.floor(timeAt(left)),
          to: Math.ceil(timeAt(right)),
        });
      },
    },
    selection:
      drag === null || Math.abs(drag.b - drag.a) < MIN_DRAG_PX
        ? null
        : { left: Math.min(drag.a, drag.b), right: Math.max(drag.a, drag.b) },
  };
};
