import type { Trip } from "../lib/travel";

const W = 1080, H = 1350, VIEW = 930;
async function picture(svg: SVGSVGElement, width: number, height: number): Promise<HTMLImageElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll("text").forEach(item => item.remove());
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg"); copy.setAttribute("width", String(width)); copy.setAttribute("height", String(height));
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  return image;
}
function wrap(pen: CanvasRenderingContext2D, text: string, width: number, limit: number): string[] {
  const rows: string[] = []; let row = "";
  for (const word of text.split(/\s+/)) { const next = row ? `${row} ${word}` : word; if (row && pen.measureText(next).width > width) { rows.push(row); row = word; } else row = next; }
  if (row) rows.push(row);
  return rows.length > limit ? [...rows.slice(0, limit - 1), `${rows[limit - 1]}…`] : rows;
}
/** One portrait picture of the trip: the view, the stone, and the line worth keeping. No money, no codes. */
export async function drawKeepsake({ trip, dates, memory, scene, stone }: { trip: Trip; dates: string; memory: string; scene: SVGSVGElement; stone: SVGSVGElement }): Promise<Blob> {
  await Promise.all(["800 40px Overpass", "900 40px Overpass", "700 40px Overpass", "500 40px Overpass"].map(font => document.fonts.load(font, "Đà Lạt ngày")).concat(document.fonts.load("400 60px 'Patrick Hand'", "Nhớ nhất ừ ạ")));
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const pen = canvas.getContext("2d"); if (!pen) throw new Error("Trình duyệt này chưa vẽ được ảnh.");
  pen.fillStyle = "#f7f6ef"; pen.fillRect(0, 0, W, H);
  pen.drawImage(await picture(scene, W, VIEW), 0, 0, W, VIEW);
  const wide = 400, scale = wide / 216, left = 70, top = VIEW - 268 * scale + 46;
  pen.drawImage(await picture(stone, wide, 268 * scale), left, top, wide, 268 * scale);
  pen.textAlign = "center";
  stone.querySelectorAll("text").forEach(item => {
    pen.fillStyle = item.getAttribute("fill") || "#1b1e20";
    pen.font = `${item.getAttribute("font-weight") || 700} ${Number(item.getAttribute("font-size")) * scale}px Overpass`;
    pen.fillText(item.textContent || "", left + Number(item.getAttribute("x")) * scale, top + Number(item.getAttribute("y")) * scale);
  });
  pen.textAlign = "left"; pen.fillStyle = "#1e2326";
  pen.font = "800 58px Overpass"; const title = wrap(pen, trip.title, W - 140, 2);
  title.forEach((row, index) => pen.fillText(row, 70, VIEW + 116 + index * 66));
  let y = VIEW + 116 + (title.length - 1) * 66 + 54;
  const seen = trip.activities.filter(item => item.status === "done").length;
  pen.font = "500 32px Overpass"; pen.fillStyle = "#4b5358"; pen.fillText(`${dates}${seen ? `, ghé ${seen} chỗ` : ""}`, 70, y);
  if (memory) { pen.font = "400 54px 'Patrick Hand'"; pen.fillStyle = "#0d56a6"; y += 74; wrap(pen, memory, W - 140, title.length > 1 ? 2 : 3).forEach((row, index) => pen.fillText(row, 70, y + index * 58)); }
  return new Promise((done, fail) => canvas.toBlob(blob => blob ? done(blob) : fail(new Error("Chưa tạo được ảnh.")), "image/png"));
}
