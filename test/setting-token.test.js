import { test } from "node:test";
import assert from "node:assert/strict";
import { maskSecret, tokenFromInput } from "../setting/logic.js";

test("maskSecret shows only the last 4 characters of a long token", () => {
  assert.equal(maskSecret("eyJabc123456abcd"), "••••••••abcd");
  assert.equal(maskSecret(""), "");
  assert.equal(maskSecret(undefined), "");
});

test("maskSecret never reveals a token of 4 characters or fewer", () => {
  for (const t of ["a", "abcd"]) assert.equal(maskSecret(t), "••••••••");
  assert.equal(maskSecret("abcde"), "••••••••bcde");
});

test("tokenFromInput accepts a new token and strips spaces and line breaks", () => {
  assert.equal(tokenFromInput(" eyJ.abc \n def\t", "old"), "eyJ.abcdef");
});

test("tokenFromInput ignores empty input and the unchanged mask", () => {
  assert.equal(tokenFromInput("", "secrettoken1234"), null);
  assert.equal(tokenFromInput("   ", "secrettoken1234"), null);
  assert.equal(tokenFromInput(maskSecret("secrettoken1234"), "secrettoken1234"), null);
  assert.equal(tokenFromInput(undefined, "x"), null);
});

test("tokenFromInput never stores the mask pasted in front of a new token", () => {
  assert.equal(tokenFromInput("••••••••1234eyJnew.token", "secrettoken1234"), null);
  assert.equal(tokenFromInput("•", ""), null);
});
