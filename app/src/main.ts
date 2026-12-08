import { Printer } from "@thermoprint/core";
import { WebBluetoothTransport } from "../../vendor/thermoprint/packages/web/src/transport/web-bluetooth.ts";
import { PRESETS, parseLabels } from "./labels.ts";
import { renderLabel, previewLabel, toPrintImage, type Style } from "./render.ts";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const ui = {
  status: $<HTMLSpanElement>("status"),
  connect: $<HTMLButtonElement>("connect"),
  preset: $<HTMLSelectElement>("preset"),
  same: $("same"), sameWrap: $<HTMLLabelElement>("sameWrap"),
  text: $<HTMLTextAreaElement>("text"), textHint: $<HTMLDivElement>("textHint"),
  font: $("font"), size: $("size"), bold: $("bold"),
  rotateB: $("rotateB"), rotateWrap: $<HTMLLabelElement>("rotateWrap"),
  density: $<HTMLSelectElement>("density"),
  offX: $("offX"), offY: $("offY"), flip: $("flip"),
  print: $<HTMLButtonElement>("print"), stop: $<HTMLButtonElement>("stop"), resume: $<HTMLButtonElement>("resume"),
  summary: $<HTMLParagraphElement>("summary"), previews: $<HTMLDivElement>("previews"),
};

// ---------- 설정 저장 (브라우저 localStorage, 실패해도 동작) ----------
const KEY = "label-printer:v1";
const fields = ["preset", "same", "text", "font", "size", "bold", "rotateB", "density", "offX", "offY", "flip"] as const;
const defaults: Record<string, string | boolean> = {
  preset: PRESETS[0].id, same: true, text: "", font: "'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",
  size: "8", bold: true, rotateB: false, density: "2", offX: "0", offY: "0", flip: false,
};
ui.preset.innerHTML = PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
let saved: Record<string, string | boolean> = {};
try { saved = JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch {}
for (const f of fields) {
  const el = ui[f] as HTMLInputElement;
  const v = saved[f] ?? defaults[f];
  if (el.type === "checkbox") el.checked = v as boolean; else el.value = v as string;
}
function save() {
  const o: Record<string, string | boolean> = {};
  for (const f of fields) { const el = ui[f] as HTMLInputElement; o[f] = el.type === "checkbox" ? el.checked : el.value; }
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {}
}

// ---------- 라벨 목록 & 미리보기 ----------
let labels: { canvas: HTMLCanvasElement; copies: number }[] = [];
const totalSheets = () => labels.reduce((n, l) => n + l.copies, 0);
const preset = () => PRESETS.find((p) => p.id === ui.preset.value) ?? PRESETS[0];
const style = (): Style => ({
  font: ui.font.value || defaults.font as string,
  bold: ui.bold.checked,
  maxSizeMm: Number(ui.size.value) || 8,
  rotateB: ui.rotateB.checked,
  offsetXMm: Number(ui.offX.value) || 0,
  offsetYMm: Number(ui.offY.value) || 0,
});

function refresh() {
  if (printing) return; // 인쇄 중에는 목록을 바꾸지 않는다
  const p = preset();
  const multi = p.faces.length > 1;
  ui.sameWrap.hidden = ui.rotateWrap.hidden = !multi;
  const same = !multi || ui.same.checked;
  ui.textHint.innerHTML = !multi ? `
    <pre>현관 열쇠\n창고 *3\n공구함 *2</pre>
    <ul><li>한 줄에 라벨 1종 — 위 예시는 3종 6장</li><li>줄 끝 <b>*숫자</b> = 그만큼 인쇄</li><li>긴 글자는 칸에 맞게 자동 축소</li></ul>`
    : same ? `
    <pre>HDMI-TV\n랜선 공유기 *2\n전원 셋톱박스</pre>
    <ul><li>한 줄에 케이블 1개 — 같은 내용이 A·B 면에 찍힘</li><li>줄 끝 <b>*숫자</b> = 그만큼 인쇄</li><li>면별로 다르게 넣으려면 'A/B 동일 출력'을 끄세요</li></ul>`
    : `
    <pre>TV | 셋톱박스\n공유기 | 거실 *2\n랜선</pre>
    <ul><li><b>A 내용 | B 내용</b> — | 로 면을 나눔</li><li>| 가 없으면 A 면에만 찍힘 (예: 랜선)</li><li>줄 끝 <b>*숫자</b> = 그만큼 인쇄</li></ul>`;
  const s = style();
  const rows = parseLabels(ui.text.value, p.faces.length, same);
  labels = rows.map((r) => ({ canvas: renderLabel(p, r.texts, s), copies: r.copies }));
  ui.previews.replaceChildren(...labels.map(({ canvas: c, copies }, i) => {
    const card = document.createElement("div");
    card.className = "card";
    if (p.lengthMm > 60) card.style.gridColumn = "1 / -1"; // 긴 라벨은 한 줄 전체
    card.innerHTML = `<div class="meta"><span>#${i + 1}${copies > 1 ? ` · ${copies}장` : ""}</span><span></span></div>`;
    card.prepend(previewLabel(c, p));
    return card;
  }));
  ui.summary.textContent = labels.length
    ? `${labels.length}종 ${totalSheets()}장 · ${p.lengthMm}x${p.heightMm}mm · 빨간 선 = 라벨 외곽, 파란 점선 = 안전 영역 (인쇄되지 않음)`
    : "왼쪽에 라벨 내용을 입력하면 여기에 미리보기가 나옵니다.";
  updateButtons();
  save();
}

// ---------- 프린터 ----------
const transport = new WebBluetoothTransport();
let printer: Printer | null = null;
let printing = false;
let stopRequested = false;
let failedAt = -1;

function setStatus(text: string, cls = "") {
  ui.status.textContent = text;
  ui.status.className = cls;
}
const STATUS_KO: Record<string, string> = {
  out_of_paper: "용지 없음", cover_open: "덮개 열림", overheating: "과열", low_battery: "배터리 부족", cover_closed: "덮개 닫힘",
};

function updateButtons() {
  ui.connect.textContent = printer ? "연결 끊기" : "프린터 연결";
  ui.print.disabled = !printer || printing || labels.length === 0;
  ui.print.textContent = labels.length ? `전체 인쇄 (${totalSheets()}장)` : "전체 인쇄";
  ui.stop.hidden = !printing;
  ui.resume.hidden = printing || failedAt < 0 || !printer;
  ui.resume.textContent = `#${failedAt + 1}부터 다시 인쇄`;
}

ui.connect.onclick = async () => {
  if (printer) { await printer.disconnect(); return; }
  if (!navigator.bluetooth) { setStatus("이 브라우저는 Web Bluetooth를 지원하지 않습니다 (Chrome/Edge 사용)", "err"); return; }
  try {
    setStatus("검색 중…");
    let found: Parameters<typeof Printer.connect>[1] | undefined;
    await transport.scan((p) => (found = p));
    if (!found) throw new Error("기기를 선택하지 않았습니다");
    setStatus("연결 중…");
    printer = await Printer.connect(transport, found);
    const name = found.name;
    printer.on("disconnected", () => { printer = null; setStatus("연결 끊김"); updateButtons(); });
    printer.on("status", (s) => setStatus(`${name} · ${STATUS_KO[s.status] ?? s.status}`, s.status === "cover_closed" ? "ok" : "err"));
    setStatus(`${name} 연결됨`, "ok");
    printer.getBattery().then((b) => printer && setStatus(`${name} 연결됨 · 배터리 ${b}%`, "ok")).catch(() => {});
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), "err");
  }
  updateButtons();
};

async function printFrom(start: number) {
  if (!printer) return;
  printing = true; stopRequested = false; failedAt = -1;
  updateButtons();
  const cards = [...ui.previews.children] as HTMLElement[];
  cards.forEach((c, i) => { if (i >= start) c.className = "card"; });
  const flip = ui.flip.checked;
  const density = Number(ui.density.value);
  for (let i = start; i < labels.length; i++) {
    if (stopRequested) { failedAt = i; break; }
    const meta = cards[i].querySelector(".meta span:last-child")!;
    cards[i].className = "card now";
    meta.textContent = "인쇄 중…";
    cards[i].scrollIntoView({ block: "nearest" });
    try {
      const { canvas, copies } = labels[i];
      // ponytail: 매수 중간에 실패하면 그 라벨은 처음부터 다시 찍는다. 장 단위 재개가 필요하면 copies 루프를 여기로 옮긴다
      await printer.print(toPrintImage(canvas, flip), { density, dither: "threshold", paperType: "gap", copies });
      cards[i].className = "card done";
      meta.textContent = "완료";
    } catch (e) {
      cards[i].className = "card fail";
      meta.textContent = "실패";
      setStatus(`#${i + 1} 실패: ${e instanceof Error ? e.message : e}`, "err");
      failedAt = i;
      break;
    }
  }
  printing = false;
  updateButtons();
}

ui.print.onclick = () => printFrom(0);
ui.resume.onclick = () => printFrom(failedAt);
ui.stop.onclick = () => { stopRequested = true; ui.stop.disabled = true; setTimeout(() => (ui.stop.disabled = false), 500); };

for (const f of fields) (ui[f] as HTMLElement).addEventListener("input", refresh);
document.fonts?.ready.then(refresh);
refresh();
