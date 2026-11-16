import test from "node:test";
import assert from "node:assert/strict";
import { checkStudyCalculations, studyArithmeticQuestion } from "../lib/study-calculation.ts";
const check = (expression: string, result: string) => checkStudyCalculations([{ expression, result, units: "hypothetical units", meaning: "Illustrative calculation" }]);
test("bounded exact arithmetic verifies decimals, fractions, precedence and negative exponents", () => {
  for (const [expression, result] of [["0.05 * 100", "5"], ["0.05 * 200", "10"], ["0.1 + 0.2", "0.3"], ["(3 + 5) / 6", "4/3"], ["-2^2", "-4"], ["2^-3", "1/8"], ["2^2^2", "16"], ["(-2)^2", "4"]]) assert.equal(check(expression, result).length, 1);
  assert.deepEqual(checkStudyCalculations([]), []);
});
test("incorrect, unsafe, unbounded and undefined calculations are rejected", () => {
  for (const [expression, result] of [["0.05*200", "5"], ["1/0", "0"], ["0^0", "1"], ["0^-1", "0"], ["Math.random()", "0"], ["process.env", "0"], ["2^999", "1"], ["2^0.5", "1"], ["1;fetch('x')", "1"], ["2**3", "8"], ["9".repeat(90), "1"], ["-".repeat(60) + "1", "1"]]) assert.throws(() => check(expression, result));
  assert.throws(() => checkStudyCalculations([{ expression: "1+1", result: "2", units: "", meaning: "", script: "x" }]));
});

test("pure arithmetic questions have an exact offline path and explanations do not", () => {
  assert.equal(studyArithmeticQuestion("Compute 0.05 * 100")?.calculation?.result,"5");
  assert.equal(studyArithmeticQuestion("What is (12 - 10) / 2?")?.calculation?.result,"1");
  assert.equal(studyArithmeticQuestion("1/0")?.calculation,undefined);
  assert.equal(studyArithmeticQuestion("Explain why Weber's law matters"),null);
  assert.equal(studyArithmeticQuestion("12345678"),null);
  assert.equal(studyArithmeticQuestion("2.5 / 0.000008")?.calculation?.result, "312500");
});
