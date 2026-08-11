import { expect, test } from "bun:test";
import { consume } from "./lib";

test("consume", () => {
  expect(consume("hello world", "hello")).toBe(" world");
});
