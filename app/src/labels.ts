// 용지 프리셋과 입력 파싱. DOM 없음 → node --test로 검사한다.

export interface Face { x: number; w: number } // mm, 급지 방향(가로) 기준

export interface Preset {
  id: string;
  name: string;
  lengthMm: number; // 급지 방향 길이
  heightMm: number; // 헤드 방향 폭
  radiusMm: number; // 미리보기 외곽선용 모서리 반경
  marginMm: number; // 면 안쪽 안전 여백
  faces: Face[]; // 인쇄 가능한 면
  tailHeightMm?: number; // 마지막 면 뒤 꼬리 폭(가운데 정렬). 미리보기 외곽선용
}

// 케이블 치수는 테스트 인쇄로 검증됨(docs/SPEC.md). ponytail: 프리셋 편집 UI 없음, 새 용지는 여기에 추가.
export const PRESETS: Preset[] = [
  {
    id: "round-40x12", name: "둥근 사각형 40x12mm",
    lengthMm: 40, heightMm: 12, radiusMm: 1.5, marginMm: 1,
    faces: [{ x: 0, w: 40 }],
  },
  {
    // 1차 테스트 인쇄(IMG_1720) 실측: 라벨 길이 ≈110mm, 피치 ≈117mm.
    // 이미지가 라벨보다 길면 다음 간격까지 넘어가 빈 라벨이 하나 더 나온다 → 길이는 라벨보다 짧게.
    id: "cable", name: "케이블 12.5x109mm (A 37 | B 37.5 | 꼬리)",
    lengthMm: 109, heightMm: 12.5, radiusMm: 1, marginMm: 1,
    faces: [{ x: 0, w: 37 }, { x: 37.5, w: 37.5 }], tailHeightMm: 7,
  },
];

export interface LabelRow { texts: string[]; copies: number }

/**
 * 줄마다 라벨 1종. 줄 끝 "*N"은 N장 인쇄(예: "현관 *3").
 * 면이 여러 개면 "A | B"로 면별 내용을 나눈다. same=true면 첫 내용을 모든 면에 복사.
 */
export function parseLabels(text: string, faceCount: number, same: boolean): LabelRow[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.*?)\s*\*\s*(\d+)$/);
      const body = m ? m[1] : line;
      const copies = m ? Math.min(Math.max(Number(m[2]), 1), 99) : 1;
      const parts = faceCount > 1 && !same ? body.split("|").map((s) => s.trim()) : [body];
      return { copies, texts: Array.from({ length: faceCount }, (_, i) => (same ? parts[0] : parts[i] ?? "")) };
    })
    .filter((r) => r.texts.some(Boolean));
}
