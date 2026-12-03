import { describe, expect, it } from "vitest";
import { TITLE_ERROR, validateTaskInput } from "@/lib/tasks/validation";

const invalid = { title: TITLE_ERROR };

describe("validateTaskInput", () => {
  it("rejects an empty title", () => {
    expect(validateTaskInput({ title: "" })).toEqual(invalid);
  });
  it("rejects a whitespace-only title", () => {
    expect(validateTaskInput({ title: "   " })).toEqual(invalid);
  });
  it("accepts 1 character", () => {
    expect(validateTaskInput({ title: "a" })).toEqual({});
  });
  it("accepts 200 characters", () => {
    expect(validateTaskInput({ title: "a".repeat(200) })).toEqual({});
  });
  it("rejects 201 characters", () => {
    expect(validateTaskInput({ title: "a".repeat(201) })).toEqual(invalid);
  });
  it("trims before counting", () => {
    expect(validateTaskInput({ title: ` ${"a".repeat(200)} ` })).toEqual({});
  });
  it("counts code points", () => {
    expect(validateTaskInput({ title: "😀".repeat(200) })).toEqual({});
  });
  it("rejects a missing or non-string title", () => {
    expect(validateTaskInput({})).toEqual(invalid);
    expect(validateTaskInput({ title: 5 })).toEqual(invalid);
  });
  it("does not check due_date", () => {
    expect(validateTaskInput({ title: "a", due_date: "nonsense" })).toEqual({});
  });
});
