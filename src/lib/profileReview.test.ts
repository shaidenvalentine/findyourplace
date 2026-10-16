import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EditableReadback, PROFILE_REVIEW_FIELDS } from "@/components/entry/EditableReadback";
import { profileExtractionSchema } from "./profileExtractionSchema";

it("offers a correction control for every field the model can extract", () => {
  const keys = PROFILE_REVIEW_FIELDS.map(f => f.key);
  for (const key of Object.keys(profileExtractionSchema.shape)) expect(keys).toContain(key);
  expect(new Set(keys).size).toBe(keys.length);
});

it("shows previously hidden preferences before scoring", () => {
  const html = renderToStaticMarkup(createElement(EditableReadback, {
    value: { healthcarePriority: "essential", airportImportance: "low", lovedPlaces: ["New York", "Bali"], dealBreakers: ["expensive"] },
    onChange: () => {},
  }));
  for (const label of ["Healthcare", "Airport access", "Places you love", "New York, Bali", "Expensive places"]) expect(html).toContain(label);
});
