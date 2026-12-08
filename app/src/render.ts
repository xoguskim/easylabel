import type { Preset } from "./labels.ts";

export const PX_PER_MM = 8; // 203dpi

export interface Style {
  font: string; // CSS font-family
  bold: boolean;
  maxSizeMm: number; // 글자 최대 높이. 칸을 넘으면 자동 축소
  rotateB: boolean; // 두 번째 면만 180°
  offsetXMm: number; // 위치 보정
  offsetYMm: number;
}

const px = (mm: number) => Math.round(mm * PX_PER_MM);

/** 라벨 1장을 가로 방향(급지 방향 = x)으로 그리고 흑백 1bit로 만든다. */
export function renderLabel(preset: Preset, texts: string[], s: Style): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = px(preset.lengthMm);
  c.height = px(preset.heightMm);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#000";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";

  preset.faces.forEach((f, i) => {
    const text = texts[i];
    if (!text) return;
    const w = px(f.w - preset.marginMm * 2);
    const h = px(preset.heightMm - preset.marginMm * 2);
    let size = Math.min(px(s.maxSizeMm), h);
    const setFont = () => (g.font = `${s.bold ? "bold " : ""}${size}px ${s.font}`);
    setFont();
    let m = g.measureText(text);
    // 실제 잉크 크기 기준으로 칸에 맞춘다
    while (size > 6 && (m.width > w || m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > h)) {
      size--;
      setFont();
      m = g.measureText(text);
    }
    g.save();
    g.translate(px(f.x + f.w / 2 + s.offsetXMm), c.height / 2 + px(s.offsetYMm));
    if (i === 1 && s.rotateB) g.rotate(Math.PI);
    g.fillText(text, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    g.restore();
  });

  // 인쇄 결과와 미리보기를 일치시키기 위해 여기서 이진화
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let p = 0; p < d.length; p += 4) {
    const v = d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114 < 128 ? 0 : 255;
    d[p] = d[p + 1] = d[p + 2] = v;
    d[p + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** 미리보기: 흑백 라벨 위에 외곽선과 안전 영역을 겹쳐 그린다(인쇄되지 않음). */
export function previewLabel(label: HTMLCanvasElement, preset: Preset): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = label.width;
  c.height = label.height;
  const g = c.getContext("2d")!;
  g.drawImage(label, 0, 0);
  // 라벨 모양(면 + 꼬리) 바깥은 회색으로 가린다
  const shape = new Path2D();
  const r = px(preset.radiusMm);
  for (const f of preset.faces) shape.roundRect(px(f.x) + 0.5, 0.5, px(f.w) - 1, c.height - 1, r);
  const end = preset.faces.at(-1)!;
  const tailX = px(end.x + end.w);
  if (preset.tailHeightMm) {
    const th = px(preset.tailHeightMm);
    shape.roundRect(tailX - r, (c.height - th) / 2, c.width - tailX + r - 0.5, th, r);
  }
  const mask = new Path2D();
  mask.rect(0, 0, c.width, c.height);
  mask.addPath(shape);
  g.fillStyle = "rgba(128,128,128,.6)";
  g.fill(mask, "evenodd");
  g.strokeStyle = "#e5484d";
  g.lineWidth = 1;
  g.stroke(shape);
  g.setLineDash([3, 3]);
  g.strokeStyle = "#3b82f6";
  for (const f of preset.faces) {
    const m = px(preset.marginMm);
    g.strokeRect(px(f.x) + m + 0.5, m + 0.5, px(f.w) - m * 2, c.height - m * 2);
  }
  return c;
}

/** 프린터로 보낼 RGBA: 90° 시계 방향 회전(헤드 폭 = 라벨 폭). flip이면 180° 추가. */
export function toPrintImage(label: HTMLCanvasElement, flip: boolean) {
  const c = document.createElement("canvas");
  c.width = label.height;
  c.height = label.width;
  const g = c.getContext("2d")!;
  g.translate(c.width / 2, c.height / 2);
  g.rotate(Math.PI / 2 + (flip ? Math.PI : 0));
  g.drawImage(label, -label.width / 2, -label.height / 2);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  return { data, width: c.width, height: c.height };
}
