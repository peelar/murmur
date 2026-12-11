import type { Config } from "stylelint";

const TOKENS = "apps/web/src/features/design/tokens.css";

const RAW_COLOR_FUNCTIONS = [
  "color",
  "hsl",
  "hsla",
  "hwb",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "rgb",
  "rgba",
];

const RADIUS = /^(?:(?:var\(--radius-[a-z]+\)|0|50%)(?:\s+|$))+$/u;

const tokenMessage = (what: string, tokens: string) =>
  `${what} must use a ${tokens} token from ${TOKENS}. Use an existing token, or add one there.`;

export default {
  ignoreFiles: [
    "**/dist/**",
    "**/node_modules/**",
    ".agent_sources/**",
    "vendor/**",
  ],
  overrides: [
    {
      files: [TOKENS],
      rules: {
        "color-named": null,
        "color-no-hex": null,
        "function-disallowed-list": null,
      },
    },
  ],
  reportDescriptionlessDisables: true,
  reportInvalidScopeDisables: true,
  reportNeedlessDisables: true,
  rules: {
    "annotation-no-unknown": true,
    "at-rule-no-unknown": true,
    "block-no-empty": true,
    "color-named": ["never", { message: tokenMessage("A colour", "colour") }],
    "color-no-hex": [true, { message: tokenMessage("A colour", "colour") }],
    "color-no-invalid-hex": true,
    "comment-no-empty": true,
    "comment-word-disallowed-list": [
      [/^(?!stylelint-)/u],
      {
        message:
          "No comments in code (AGENTS.md). Only `stylelint-disable` directives with a `-- reason` are allowed.",
      },
    ],
    "custom-property-no-missing-var-function": true,
    "declaration-block-no-duplicate-custom-properties": true,
    "declaration-block-no-duplicate-properties": [
      true,
      { ignore: ["consecutive-duplicates-with-different-syntaxes"] },
    ],
    "declaration-block-no-shorthand-property-overrides": true,
    "declaration-property-value-allowed-list": [
      {
        "/^border(?:-[a-z]+)*-radius$/": [RADIUS],
        font: [/(?:^|\s)var\(--font-[a-z]+\)$/u, "inherit"],
        "font-family": [/^var\(--font-[a-z]+\)$/u, "inherit"],
      },
      {
        message: (property: string) =>
          property.startsWith("font")
            ? tokenMessage("A font family", "`--font-*`")
            : `${tokenMessage("A radius", "`--radius-*`")} Boxes that hold content use \`--radius-surface\`; controls use \`--radius-pill\`. \`0\` and \`50%\` are allowed.`,
      },
    ],
    "declaration-property-value-disallowed-list": [
      { border: ["none"], outline: ["none"] },
      {
        message: (property: string) =>
          `Write \`${property}: 0\`, not \`none\`.`,
      },
    ],
    "font-family-no-duplicate-names": true,
    "function-calc-no-unspaced-operator": true,
    "function-disallowed-list": [
      RAW_COLOR_FUNCTIONS,
      {
        message: (name: string) =>
          `Raw \`${name}()\` colours belong only in ${TOKENS}. Use a colour token, or \`color-mix()\` over tokens.`,
      },
    ],
    "keyframe-block-no-duplicate-selectors": true,
    "keyframe-declaration-no-important": true,
    "media-feature-name-no-unknown": true,
    "named-grid-areas-no-invalid": true,
    "no-duplicate-at-import-rules": true,
    "no-empty-source": true,
    "no-invalid-double-slash-comments": true,
    "no-invalid-position-at-import-rule": true,
    "property-no-unknown": [true, { ignoreProperties: ["composes"] }],
    "selector-pseudo-class-no-unknown": [
      true,
      { ignorePseudoClasses: ["global", "local"] },
    ],
    "selector-pseudo-element-no-unknown": true,
    "selector-type-no-unknown": true,
    "string-no-newline": true,
    "unit-no-unknown": true,
  },
} satisfies Config;
