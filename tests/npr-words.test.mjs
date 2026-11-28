import assert from "node:assert/strict";
import { test } from "node:test";
import { nprInWords } from "../src/lib/formatting/nepal.ts";

test("NPR amounts use Nepalese rupees and lakh grouping", () => {
  assert.equal(nprInWords("101000"), "One Lakh One Thousand Rupees");
  assert.equal(nprInWords("1"), "One Rupee");
  assert.equal(nprInWords("0"), "Zero Rupees");
  assert.match(nprInWords("9223372036854775807"), /Rupees$/);
});

test("blank and unfinished amount inputs have no words", () => {
  assert.equal(nprInWords(""), "");
  assert.equal(nprInWords(null), "");
  assert.equal(nprInWords("100.5"), "");
  assert.equal(nprInWords("-1"), "");
});
