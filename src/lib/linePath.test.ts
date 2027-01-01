import { expect, test } from "vitest";
import { linePath } from "./linePath";

test("nothing before the first word", () => {
  expect(linePath(40, 8, 4, 0)).toBe("inset(100%)");
});

test("bends up the left corner, then runs along the bottom edge", () => {
  expect(linePath(40, 8, 4, 100)).toBe('path("M0 32A8 8 0 0 0 8 40H100V36H8A8 4 0 0 1 0 32Z")');
});

test("is cut off inside the corner", () => {
  expect(linePath(40, 10, 5, 4)).toBe('path("M0 30A10 10 0 0 0 4 38H4V34H4A10 5 0 0 1 0 30Z")');
});
