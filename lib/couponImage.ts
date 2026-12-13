/**
 * The downloadable coupon: a high-resolution PNG drawn on a canvas in the same
 * dark, foil-edged look as the public coupon page, in the shop's theme colour.
 * Uses the page's own fonts (Playfair Display + Poppins), so the saved image
 * matches what the customer sees on screen.
 */
import { normalizeHex, shadeHex, DEFAULT_CARD_COLOR } from "./shopTheme";

export type CouponImageShop = { name: string; phone: string; address: string; instagram: string };
export type CouponImageData = { code: string; percentage: number; minOrder: number; expiry: string | null; personal: boolean };

const W = 2000;
const H = 1000;

const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" });
const rm = (n: number) => n.toLocaleString("en-MY", { maximumFractionDigits: 0 });

function cssFont(varName: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return v ? `${v}, ${fallback}` : fallback;
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the coupon and returns the canvas (2000 × 1000 px). */
export async function drawCouponCanvas(
  shop: CouponImageShop,
  c: CouponImageData,
  customerName: string,
  themeColor?: string,
): Promise<HTMLCanvasElement> {
  const brand = normalizeHex(themeColor || "") || DEFAULT_CARD_COLOR;
  const hi = shadeHex(brand, 0.84);
  const mid = shadeHex(brand, 0.45);
  const deep = shadeHex(brand, -0.45);
  const glow = shadeHex(brand, -0.7);
  const ink = shadeHex(brand, -0.86);

  const SERIF = cssFont("--font-display", "Georgia, 'Times New Roman', serif");
  const SANS = cssFont("--font-poppins", "Arial, Helvetica, sans-serif");
  const MONO = "'Courier New', Courier, monospace";

  if (typeof document !== "undefined" && document.fonts) {
    await Promise.all(
      [`700 60px ${SERIF}`, `italic 400 40px ${SERIF}`, `600 30px ${SERIF}`, `600 24px ${SANS}`, `500 24px ${SANS}`].map((f) =>
        document.fonts.load(f).catch(() => null),
      ),
    );
  }
  const logo = await loadImage("/icon.png");

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textBaseline = "alphabetic";

  // Text helpers
  const spacedWidth = (t: string, sp: number) => ctx.measureText(t).width + sp * (t.length - 1);
  const spaced = (t: string, x: number, y: number, sp: number, align: "left" | "center" | "right" = "left") => {
    const w = spacedWidth(t, sp);
    let cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    ctx.textAlign = "left";
    for (const ch of t) {
      ctx.fillText(ch, cx, y);
      cx += ctx.measureText(ch).width + sp;
    }
  };
  const foil = (top: number, bottom: number) => {
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, hi);
    g.addColorStop(0.5, mid);
    g.addColorStop(1, brand);
    return g;
  };
  const fit = (t: string, maxW: number) => {
    if (ctx.measureText(t).width <= maxW) return t;
    let s = t;
    while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
    return `${s.trimEnd()}…`;
  };

  // Page: dark with a soft glow of the theme colour
  const bg = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, W * 0.75);
  bg.addColorStop(0, glow);
  bg.addColorStop(0.45, "#0B0809");
  bg.addColorStop(1, "#050505");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const halo = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 700);
  halo.addColorStop(0, `${brand}22`);
  halo.addColorStop(1, `${brand}00`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // Card with foil edge
  const X = 40, Y = 40, CW = W - 80, CH = H - 80, R = 48;
  ctx.save();
  ctx.shadowColor = `${brand}66`;
  ctx.shadowBlur = 80;
  ctx.shadowOffsetY = 30;
  roundRect(ctx, X, Y, CW, CH, R);
  ctx.fillStyle = "#0B0B0B";
  ctx.fill();
  ctx.restore();

  // Fine diagonal sheen, clipped to the card
  ctx.save();
  roundRect(ctx, X, Y, CW, CH, R);
  ctx.clip();
  ctx.strokeStyle = `${mid}0D`;
  ctx.lineWidth = 2;
  for (let i = -H; i < W; i += 26) {
    ctx.beginPath();
    ctx.moveTo(i, Y);
    ctx.lineTo(i + H, Y + H);
    ctx.stroke();
  }
  ctx.restore();

  const edge = ctx.createLinearGradient(X, Y, X + CW, Y + CH);
  edge.addColorStop(0, hi);
  edge.addColorStop(0.5, brand);
  edge.addColorStop(1, deep);
  roundRect(ctx, X, Y, CW, CH, R);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 5;
  ctx.stroke();
  roundRect(ctx, X + 16, Y + 16, CW - 32, CH - 32, R - 14);
  ctx.strokeStyle = `${mid}55`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Corner flourishes
  ctx.strokeStyle = mid;
  ctx.lineWidth = 2.5;
  const k = 46, o = 34;
  for (const [cx, cy, dx, dy] of [
    [X + o, Y + o, 1, 1],
    [X + CW - o, Y + o, -1, 1],
    [X + o, Y + CH - o, 1, -1],
    [X + CW - o, Y + CH - o, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * k);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * k, cy);
    ctx.stroke();
  }

  // ── Stub ──
  const stubW = 680;
  const sx = X + stubW / 2;
  ctx.fillStyle = mid;
  ctx.font = `600 22px ${SANS}`;
  spaced("PRIVILEGE CARD", sx, 150, 11, "center");

  const lr = 118, ly = 320;
  ctx.beginPath();
  ctx.arc(sx, ly, lr + 18, 0, Math.PI * 2);
  ctx.strokeStyle = `${mid}66`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, ly, lr, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.strokeStyle = mid;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (logo) {
    const s = lr * 2 - 26;
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, ly, lr - 6, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, sx - s / 2, ly - s / 2, s, s);
    ctx.restore();
  }

  // Shop name in foil (wraps to two lines if long)
  ctx.font = `700 60px ${SERIF}`;
  const words = shop.name.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > stubW - 120 && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  const nameLines = lines.slice(0, 2);
  const nameSize = nameLines.length > 1 ? 50 : 60;
  ctx.font = `700 ${nameSize}px ${SERIF}`;
  ctx.textAlign = "center";
  let ny = 545;
  for (const l of nameLines) {
    ctx.fillStyle = foil(ny - nameSize, ny + 8);
    ctx.fillText(fit(l, stubW - 100), sx, ny);
    ny += nameSize + 8;
  }

  // Ornament
  const oy = ny + 20;
  const lineGrad = (x1: number, x2: number) => {
    const g = ctx.createLinearGradient(x1, 0, x2, 0);
    g.addColorStop(0, `${brand}00`);
    g.addColorStop(1, `${brand}B3`);
    return g;
  };
  ctx.lineWidth = 2;
  ctx.strokeStyle = lineGrad(sx - 150, sx - 16);
  ctx.beginPath();
  ctx.moveTo(sx - 150, oy);
  ctx.lineTo(sx - 16, oy);
  ctx.stroke();
  ctx.strokeStyle = lineGrad(sx + 150, sx + 16);
  ctx.beginPath();
  ctx.moveTo(sx + 16, oy);
  ctx.lineTo(sx + 150, oy);
  ctx.stroke();
  ctx.fillStyle = brand;
  ctx.beginPath();
  ctx.moveTo(sx, oy - 8);
  ctx.lineTo(sx + 8, oy);
  ctx.lineTo(sx, oy + 8);
  ctx.lineTo(sx - 8, oy);
  ctx.closePath();
  ctx.fill();

  // Reserved for …
  ctx.textAlign = "center";
  if (customerName) {
    ctx.font = `italic 400 34px ${SERIF}`;
    const lead = "Reserved for ";
    ctx.font = `600 36px ${SERIF}`;
    const nameW = ctx.measureText(customerName).width;
    ctx.font = `italic 400 34px ${SERIF}`;
    const leadW = ctx.measureText(lead).width;
    const total = Math.min(leadW + nameW, stubW - 100);
    let rx = sx - total / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = "#EFE1E6";
    ctx.fillText(lead, rx, oy + 70);
    rx += leadW;
    ctx.font = `600 36px ${SERIF}`;
    ctx.fillStyle = hi;
    ctx.fillText(fit(customerName, stubW - 100 - leadW), rx, oy + 70);
  } else {
    ctx.font = `italic 400 34px ${SERIF}`;
    ctx.fillStyle = "#EFE1E6";
    ctx.fillText("With our compliments", sx, oy + 70);
  }

  // Perforation with notches
  const cut = X + stubW;
  ctx.setLineDash([12, 12]);
  ctx.strokeStyle = `${mid}80`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cut, Y + 60);
  ctx.lineTo(cut, Y + CH - 60);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const ny2 of [Y, Y + CH]) {
    ctx.beginPath();
    ctx.arc(cut, ny2, 34, 0, Math.PI * 2);
    ctx.fillStyle = "#0A0708";
    ctx.fill();
    ctx.strokeStyle = `${mid}99`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // ── Offer ──
  const x0 = cut + 90;
  const xr = X + CW - 90;
  const cw = xr - x0;
  ctx.textAlign = "left";
  ctx.fillStyle = mid;
  ctx.font = `600 22px ${SANS}`;
  spaced(c.personal ? "A PERSONAL PRIVILEGE" : "AN EXCLUSIVE PRIVILEGE", x0, 150, 11);

  const pct = `${c.percentage}%`;
  ctx.font = `700 230px ${SERIF}`;
  ctx.fillStyle = foil(180, 380);
  ctx.fillText(pct, x0 - 6, 372);
  const pw = ctx.measureText(pct).width;
  ctx.font = `600 66px ${SERIF}`;
  ctx.fillStyle = "#F5ECEF";
  spaced("OFF", x0 + pw + 22, 360, 22);

  ctx.font = `italic 400 38px ${SERIF}`;
  ctx.fillStyle = "#B8ABB0";
  ctx.fillText(c.minOrder > 0 ? `on your purchase of RM ${rm(c.minOrder)} and above` : "on your next purchase with us", x0, 440);

  // Code box
  const by = 488, bh = 150;
  const boxBg = ctx.createLinearGradient(x0, 0, xr, 0);
  boxBg.addColorStop(0, ink);
  boxBg.addColorStop(0.5, "#0D0A0B");
  boxBg.addColorStop(1, ink);
  roundRect(ctx, x0, by, cw, bh, 26);
  ctx.fillStyle = boxBg;
  ctx.fill();
  ctx.strokeStyle = `${mid}8C`;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = mid;
  ctx.font = `600 20px ${SANS}`;
  spaced("PRIVILEGE CODE", x0 + 40, by + 50, 8);
  ctx.font = `700 70px ${MONO}`;
  ctx.fillStyle = hi;
  spaced(c.code, x0 + 40, by + 120, 14);

  // Details row
  const dy = 672, dh = 116;
  roundRect(ctx, x0, dy, cw, dh, 22);
  ctx.strokeStyle = `${mid}33`;
  ctx.lineWidth = 2;
  ctx.stroke();
  const details = [
    ["VALID TILL", c.expiry ? fmtDate(c.expiry) : "No expiry"],
    ["MINIMUM BILL", c.minOrder > 0 ? `RM ${rm(c.minOrder)}` : "None"],
    ["REDEEM AT", "Billing counter"],
  ];
  const colW = cw / 3;
  details.forEach(([k2, v], i) => {
    const cx = x0 + colW * i + colW / 2;
    if (i > 0) {
      ctx.strokeStyle = `${mid}33`;
      ctx.beginPath();
      ctx.moveTo(x0 + colW * i, dy + 20);
      ctx.lineTo(x0 + colW * i, dy + dh - 20);
      ctx.stroke();
    }
    ctx.fillStyle = mid;
    ctx.font = `600 18px ${SANS}`;
    spaced(k2, cx, dy + 46, 7, "center");
    ctx.fillStyle = "#F5ECEF";
    ctx.font = `600 30px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText(fit(v, colW - 30), cx, dy + 90);
    ctx.textAlign = "left";
  });

  // Terms
  ctx.font = `400 24px ${SANS}`;
  ctx.fillStyle = "#908289";
  ctx.fillText(
    fit(`Present this code at the billing counter. ${c.personal ? "Valid only for the mobile number it was sent to." : "Cannot be combined with other offers."}`, cw),
    x0,
    832,
  );

  // Contact
  ctx.strokeStyle = `${mid}26`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x0, 856);
  ctx.lineTo(xr, 856);
  ctx.stroke();
  ctx.font = `400 22px ${SANS}`;
  ctx.fillStyle = "#A99BA2";
  const contact = [shop.phone && `Ph ${shop.phone}`, shop.instagram && `@${shop.instagram}`, shop.address].filter(Boolean).join("   ·   ");
  ctx.fillText(fit(contact, cw), x0, 898);

  return canvas;
}

export const couponImageFileName = (shop: CouponImageShop, c: CouponImageData) =>
  `${shop.name.replace(/[^A-Za-z0-9]+/g, "-")}-${c.code}.png`;

/** Saves the coupon as a PNG. On phones that can share files, offers the share sheet (save to Photos / WhatsApp). */
export async function downloadCouponImage(shop: CouponImageShop, c: CouponImageData, customerName: string, themeColor?: string) {
  const canvas = await drawCouponCanvas(shop, c, customerName, themeColor);
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("Could not create the image");
  const name = couponImageFileName(shop, c);
  const file = new File([blob], name, { type: "image/png" });
  const isTouch = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${shop.name} privilege` });
      return;
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
