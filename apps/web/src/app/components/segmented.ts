import type { Html } from "effect/ui/html";
import { RadioGroup } from "effect/ui/kit";

import { icon } from "./icon.js";
import type { IconName } from "./icon.js";

export interface Segment<V extends string> {
  readonly disabled?: boolean;
  readonly icon?: IconName;
  readonly label: string;
  readonly short?: string;
  readonly value: V;
}

export const segmented = <M, V extends string>(
  h: Html.H<M>,
  options: {
    readonly className?: string;
    readonly disabled?: boolean;
    readonly key: string;
    readonly label: string;
    readonly onPick: (value: V) => M;
    readonly segments: readonly Segment<V>[];
    readonly value: V;
  }
) =>
  RadioGroup(h, {
    key: options.key,
    onEmit: {
      Picked: ({ value }) => {
        const segment = options.segments.find(
          (candidate) => candidate.value === value
        );

        return segment === undefined
          ? undefined
          : options.onPick(segment.value);
      },
    },
    props: {
      disabled: options.disabled === true,
      items: options.segments.map((segment) => ({
        disabled: segment.disabled === true,
        label: segment.label,
        value: segment.value,
      })),
      name: options.key,
      value: options.value,
    },
    view: (group) =>
      group
        .root(
          h.div
            .class(`segmented ${options.className ?? ""}`)
            .attr("aria-label", options.label)
        )
        .children(
          options.segments.map((segment) =>
            group
              .radio({
                element: h.button.class("segment"),
                value: segment.value,
              })
              .children(
                segment.icon === undefined ? null : icon(h, segment.icon, 18),
                h.span
                  .class("segment-label")
                  .attr("data-label", segment.label)
                  .children(segment.label),
                segment.short === undefined
                  ? null
                  : h.span
                      .class("segment-short")
                      .attr("aria-hidden", "true")
                      .children(segment.short)
              )
          )
        ),
  });
