import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLabels } from "./labels.ts";

const t = (texts: string[], copies = 1) => ({ texts, copies });

test("한 줄 = 라벨 1종, 빈 줄 무시", () => {
  assert.deepEqual(parseLabels("현관\n\n  창고 \n", 1, true), [t(["현관"]), t(["창고"])]);
});

test("줄 끝 *N = N장, 범위 1~99", () => {
  assert.deepEqual(parseLabels("현관 *3\n창고*0\n공구 * 500\n2*4=8", 1, true),
    [t(["현관"], 3), t(["창고"], 1), t(["공구"], 99), t(["2*4=8"])]);
});

test("케이블 A/B 동일 모드: 같은 내용을 두 면에", () => {
  assert.deepEqual(parseLabels("HDMI | 무시됨 *2", 2, true), [t(["HDMI | 무시됨", "HDMI | 무시됨"], 2)]);
});

test("케이블 A/B 개별 모드: | 로 나누고, 없으면 빈 면", () => {
  assert.deepEqual(parseLabels("TV | 셋톱\n랜선", 2, false), [t(["TV", "셋톱"]), t(["랜선", ""])]);
});
