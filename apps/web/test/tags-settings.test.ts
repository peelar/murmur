import { describe, expect, it } from "@effect/vitest";
import { VaultUnavailable, WorkspaceIdSchema } from "@murmur/core";
import { Forbidden } from "@murmur/core/contracts";
import { Effect, Schema } from "effect";
import * as Arbitrary from "effect/Arbitrary";
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import { AppNoDeps } from "../src/app/app.js";
import { AppRoute } from "../src/app/routes.js";
import {
  RetryTaxonomy,
  TagsSettingsNoDeps,
} from "../src/app/settings/tags-settings.js";
import { MAX_TAGS } from "../src/app/tags/draft.js";
import type { TaxonomyEntry } from "../src/client/api.js";
import { SetTaxonomy } from "../src/client/murmur-admin/commands/set-taxonomy.js";

const family: TaxonomyEntry = {
  description: "Parents",
  name: "Family",
  tag: "family",
  tone: "1",
};

const walks: TaxonomyEntry = {
  description: "Time outside",
  name: "Walks",
  tag: "walks",
  tone: "2",
};

const home: TaxonomyEntry = {
  description: "The house",
  name: "Home",
  tag: "home",
  tone: "3",
};

const saved: readonly TaxonomyEntry[] = [family, walks, home];

const save = HtmlLocator.role("button", { name: "Save" });

const discard = HtmlLocator.role("button", { name: "Discard" });

const addTag = HtmlLocator.role("button", { name: "Add tag" });

const status = Locator.className("tags-status");

const fixedNames = Locator.className("tags-fixed");

const descriptionOf = (name: string) =>
  HtmlLocator.role("textbox", { name: `What belongs in ${name}` });

const button = (name: string) => HtmlLocator.role("button", { name });

const open = (tags: readonly TaxonomyEntry[]) =>
  Effect.gen(function* openPage() {
    const s = yield* HtmlScene.make(TagsSettingsNoDeps, {});

    return s.loaded("taxonomy", { tags });
  });

describe("the tags settings", () => {
  it.effect("names the page and says what tags are for", () =>
    Effect.gen(function* heading() {
      const s = yield* open(saved);

      s.expect(HtmlLocator.role("heading", { name: "Tags" }))
        .toExist()
        .expect(Locator.text("Notes are filed under these tags"))
        .toExist();
    })
  );

  it.effect("says it is loading until the tags arrive", () =>
    Effect.gen(function* loading() {
      const s = yield* HtmlScene.make(TagsSettingsNoDeps, {});

      s.expect(Locator.text("Loading tags…"))
        .toExist()
        .loaded("taxonomy", { tags: saved })
        .expect(Locator.text("Loading tags…"))
        .toBeAbsent();
    })
  );

  it.effect("says why the tags didn't load and tries again", () =>
    Effect.gen(function* loadFailed() {
      const s = yield* HtmlScene.make(TagsSettingsNoDeps, {});

      s.loadFailed(
        "taxonomy",
        new VaultUnavailable({
          operation: "list tags",
          reason: "disk",
          workspace: WorkspaceIdSchema.make("home"),
        })
      )
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/aren.t answering/u)
        .click(button("Try again"))
        .expectExact(RetryTaxonomy)
        // oxlint-disable-next-line unicorn/no-useless-undefined -- RetryTaxonomy succeeds with void, and resolve takes that result explicitly
        .resolve(RetryTaxonomy, undefined)
        .loaded("taxonomy", { tags: saved })
        .expect(fixedNames)
        .toHaveCount(3);
    })
  );

  it.effect("says when there are no tags yet", () =>
    Effect.gen(function* empty() {
      const s = yield* open([]);

      s.expect(Locator.text("No tags yet."))
        .toExist()
        .expect(HtmlLocator.role("listitem"))
        .toHaveCount(0);
    })
  );

  it.effect(
    "shows each saved tag with its tone and a fixed name, and a new tag with an editable one",
    () =>
      Effect.gen(function* rows() {
        const s = yield* open(saved);

        s.expect(Locator.className("tags-dot"))
          .toHaveCount(3)
          .expect(fixedNames.pipe(Locator.and(Locator.text("Walks"))))
          .toHaveAttribute(
            "title",
            "A tag's name can't change. Remove it and add a new one."
          )
          .expect(HtmlLocator.role("textbox", { name: /^Name of tag/u }))
          .toHaveCount(0)
          .expect(descriptionOf("Walks"))
          .toHaveValue("Time outside")
          .click(addTag)
          .expect(HtmlLocator.role("textbox", { name: "Name of tag 4" }))
          .toHaveValue("");

        const tones = s
          .all(Locator.className("tags-dot"))
          .map((node) => node.attrs?.["data-tone"]);

        expect(tones).toEqual(["1", "2", "3", "none"]);
      })
  );

  it.effect(
    "ignores a blank new tag and marks the fields a tag still needs",
    () =>
      Effect.gen(function* problems() {
        const s = yield* open(saved);
        const name = HtmlLocator.role("textbox", { name: "Name of tag 4" });

        s.click(addTag)
          .expect(save)
          .toBeDisabled()
          .expect(status)
          .toHaveText("")
          .type(name, "walks")
          .expect(Locator.text("Another tag already has this name."))
          .toExist()
          .expect(name)
          .toHaveAttribute("aria-invalid", "true")
          .expect(descriptionOf("walks"))
          .toHaveAttribute("aria-invalid", "true")
          .expect(Locator.text("Say what belongs in this tag."))
          .toExist()
          .expect(status)
          .toHaveText("Unsaved changes")
          .expect(save)
          .toBeDisabled()
          .type(name, "Work")
          .type(descriptionOf("Work"), "The office")
          .expect(name)
          .toHaveAttribute("aria-invalid", false)
          .expect(Locator.className("tags-problem"))
          .toHaveCount(0)
          .expect(save)
          .toBeDisabled(false);
      })
  );

  it.effect("moves tags up and down, but not past either end", () =>
    Effect.gen(function* moves() {
      const s = yield* open(saved);

      s.expect(button("Move Family up"))
        .toBeDisabled()
        .expect(button("Move Home down"))
        .toBeDisabled()
        .expect(button("Move Walks up"))
        .toBeDisabled(false)
        .click(button("Move Home up"));

      expect(s.all(fixedNames).map(Locator.textOf)).toEqual([
        "Family",
        "Home",
        "Walks",
      ]);

      s.click(button("Move Family down"))
        .expect(button("Move Walks down"))
        .toBeDisabled()
        .expect(button("Move Home up"))
        .toBeDisabled();

      expect(s.all(fixedNames).map(Locator.textOf)).toEqual([
        "Home",
        "Family",
        "Walks",
      ]);
    })
  );

  it.effect("removes a tag", () =>
    Effect.gen(function* removes() {
      const s = yield* open(saved);

      s.click(button("Remove Walks"))
        .expect(status)
        .toHaveText("Unsaved changes");

      expect(s.all(fixedNames).map(Locator.textOf)).toEqual(["Family", "Home"]);
    })
  );

  it.effect("stops adding tags at the limit", () =>
    Effect.gen(function* limit() {
      const many = Array.from({ length: MAX_TAGS - 1 }, (_, index) => ({
        description: `About ${index}`,
        name: `Tag ${index}`,
        tag: `tag-${index}`,
        tone: "1" as const,
      }));

      const s = yield* open(many);

      s.expect(addTag)
        .toBeDisabled(false)
        .click(addTag)
        .expect(addTag)
        .toBeDisabled();
    })
  );

  it.effect(
    "saves the edited list, locks the page while saving, and confirms",
    () =>
      Effect.gen(function* saves() {
        const s = yield* open(saved);

        s.expect(save)
          .toBeDisabled()
          .expect(discard)
          .toBeDisabled()
          .type(descriptionOf("Walks"), "  Walks and hikes ")
          .click(addTag)
          .type(
            HtmlLocator.role("textbox", { name: "Name of tag 4" }),
            " Work "
          )
          .type(descriptionOf("Work"), "The office")
          .click(save)
          .expectExact(SetTaxonomy);

        expect(s.pending[0]?.command.args).toEqual({
          payload: {
            tags: [
              { description: "Parents", name: "Family" },
              { description: "Walks and hikes", name: "Walks" },
              { description: "The house", name: "Home" },
              { description: "The office", name: "Work" },
            ],
          },
        });

        s.expect(button("Saving"))
          .toBeDisabled()
          .expect(discard)
          .toBeDisabled()
          .expect(addTag)
          .toBeDisabled()
          .expect(button("Remove Family"))
          .toBeDisabled()
          .expect(descriptionOf("Family"))
          .toBeDisabled()
          .expect(HtmlLocator.role("textbox", { name: "Name of tag 4" }))
          .toBeDisabled();

        const next: readonly TaxonomyEntry[] = [
          family,
          { ...walks, description: "Walks and hikes" },
          home,
          { description: "The office", name: "Work", tag: "work", tone: "4" },
        ];

        s.resolve(SetTaxonomy, { tags: next })
          .loaded("taxonomy", { tags: next })
          .expect(status)
          .toHaveText("Tags saved")
          .expect(save)
          .toBeDisabled()
          .expect(discard)
          .toBeDisabled()
          .expect(HtmlLocator.role("textbox", { name: /^Name of tag/u }))
          .toHaveCount(0);

        expect(s.all(fixedNames).map(Locator.textOf)).toEqual([
          "Family",
          "Walks",
          "Home",
          "Work",
        ]);
      })
  );

  it.effect("says why a save failed and keeps the edits", () =>
    Effect.gen(function* failed() {
      const s = yield* open(saved);

      s.click(button("Remove Home"))
        .click(save)
        .fail(
          SetTaxonomy,
          new Forbidden({ reason: "Only admins can do that." })
        )
        .expect(HtmlLocator.role("alert"))
        .toHaveText("The tags weren't saved: Only an admin can do that.")
        .expect(status)
        .toHaveText("Unsaved changes")
        .expect(save)
        .toBeDisabled(false)
        .click(discard)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("");
    })
  );
});

const Action = Schema.Literals([
  "add",
  "describe",
  "down",
  "name",
  "remove",
  "up",
]);

const rowAt = (index: number) =>
  Locator.make(`tag row ${index}`, (root) =>
    Locator.all(root, Locator.className("tags-row")).slice(index, index + 1)
  );

it.effect.prop(
  "Discard always restores the saved list, and only blank new tags survive without it",
  {
    actions: Arbitrary.schema(
      Schema.Array(
        Schema.Tuple([
          Action,
          Schema.Int.check(Schema.isBetween({ maximum: 9, minimum: 0 })),
        ])
      )
    ),
  },
  ({ actions }) =>
    Effect.gen(function* discards() {
      const s = yield* open(saved).pipe(
        Effect.map((scene) => scene.type(descriptionOf("Family"), "Edited"))
      );

      for (const [action, pick] of actions) {
        const count = s.all(Locator.className("tags-row")).length;
        const index = count === 0 ? 0 : pick % count;

        const inRow = (locator: Locator.Locator) =>
          locator.pipe(Locator.inside(rowAt(index)));

        if (action === "add") {
          s.click(addTag);
        } else if (count > 0 && action === "describe") {
          s.type(
            inRow(HtmlLocator.role("textbox", { name: /^What belongs/u })),
            `Edit ${pick}`
          );
        } else if (count > 0 && action === "name") {
          if (
            s.query(
              inRow(HtmlLocator.role("textbox", { name: /^Name of tag/u }))
            ) !== undefined
          ) {
            s.type(
              inRow(HtmlLocator.role("textbox", { name: /^Name of tag/u })),
              `New ${pick}`
            );
          }
        } else if (count > 0 && action === "remove") {
          s.click(inRow(HtmlLocator.role("button", { name: /^Remove/u })));
        } else if (count > 1 && action === "up" && index > 0) {
          s.click(inRow(HtmlLocator.role("button", { name: / up$/u })));
        } else if (count > 1 && action === "down" && index < count - 1) {
          s.click(inRow(HtmlLocator.role("button", { name: / down$/u })));
        }
      }

      const changed = s.query(Locator.text("Unsaved changes")) !== undefined;

      if (changed) {
        s.click(discard);
      }

      s.expect(save)
        .toBeDisabled()
        .expect(discard)
        .toBeDisabled()
        .expect(status)
        .toHaveText("");

      expect(s.all(fixedNames).map(Locator.textOf)).toEqual(
        saved.map((entry) => entry.name)
      );

      for (const entry of saved) {
        s.expect(descriptionOf(entry.name)).toHaveValue(entry.description);
      }

      const rows = s.all(Locator.className("tags-row")).length;

      if (changed) {
        expect(rows).toBe(saved.length);
      } else {
        s.expect(Locator.className("tags-problem")).toHaveCount(0);
        expect(rows).toBeGreaterThanOrEqual(saved.length);
      }
    })
);

describe("the app at #/tags", () => {
  it.effect(
    "shows the tags settings under the top bar instead of the old app",
    () =>
      Effect.gen(function* routes() {
        const s = yield* HtmlScene.make(AppNoDeps, { route: AppRoute.Tags() });

        s.loaded("session", {
          email: "alex@example.com",
          id: "alex",
          name: "Alex",
          role: "admin",
        })
          .expectNone()
          .expect(Locator.className("topbar"))
          .toExist()
          .expect(Locator.attr("data-menu-item", "tags"))
          .toHaveAttributes({ href: AppRoute.Tags.href(), rel: false });
      })
  );
});
