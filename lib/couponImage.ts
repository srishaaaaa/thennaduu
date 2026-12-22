/**
 * The downloadable coupon: a high-resolution PNG drawn on a canvas in the same
 * boutique look as the public coupon page — a velvet stub in the shop's theme
 * colour, ivory paper, antique-gold foil, sewing stitches, scissors and a tailor's
 * measuring tape. Uses the page's own fonts (Playfair Display, Great Vibes, Poppins).
 */
import { normalizeHex, shadeHex, DEFAULT_CARD_COLOR } from "./shopTheme";

export type CouponImageShop = { name: string; phone: string; address: string; instagram: string; tagline?: string };
export type CouponImageData = { code: string; percentage: number; minOrder: number; expiry: string | null; personal: boolean };

const W = 2000;
const H = 1000;

const GOLD = "#C9A063";
const GOLD_HI = "#F1DFAE";
const GOLD_LO = "#8C6A2F";
const IVORY = "#FBF6EC";
const INK = "#2A1F1A";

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
  const velvet = shadeHex(brand, -0.35);
  const velvetDeep = shadeHex(brand, -0.62);
  const night = shadeHex(brand, -0.86);

  const SERIF = cssFont("--font-display", "Georgia, 'Times New Roman', serif");
  const SCRIPT = cssFont("--font-script-face", "'Great Vibes', 'Brush Script MT', cursive");
  const SANS = cssFont("--font-poppins", "Arial, Helvetica, sans-serif");
  const MONO = "'Courier New', Courier, monospace";

  if (typeof document !== "undefined" && document.fonts) {
    await Promise.all(
      [`700 60px ${SERIF}`, `italic 400 40px ${SERIF}`, `600 30px ${SERIF}`, `400 80px ${SCRIPT}`, `600 24px ${SANS}`, `500 24px ${SANS}`].map((f) =>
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

  // ── helpers ──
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
  const vgrad = (top: number, bottom: number, stops: string[]) => {
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  };
  const goldText = (top: number, bottom: number) => vgrad(top, bottom, [GOLD_HI, GOLD, GOLD_LO]);
  const fit = (t: string, maxW: number) => {
    if (ctx.measureText(t).width <= maxW) return t;
    let s = t;
    while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
    return `${s.trimEnd()}…`;
  };
  const diamond = (x: number, y: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
  };
  const ornament = (cx: number, y: number, half: number) => {
    const left = ctx.createLinearGradient(cx - half, 0, cx - 22, 0);
    left.addColorStop(0, `${GOLD}00`);
    left.addColorStop(1, GOLD);
    const right = ctx.createLinearGradient(cx + half, 0, cx + 22, 0);
    right.addColorStop(0, `${GOLD}00`);
    right.addColorStop(1, GOLD);
    ctx.lineWidth = 2;
    ctx.strokeStyle = left;
    ctx.beginPath();
    ctx.moveTo(cx - half, y);
    ctx.lineTo(cx - 22, y);
    ctx.stroke();
    ctx.strokeStyle = right;
    ctx.beginPath();
    ctx.moveTo(cx + 22, y);
    ctx.lineTo(cx + half, y);
    ctx.stroke();
    diamond(cx - 13, y, 6, GOLD);
    diamond(cx, y, 4, `${GOLD}AA`);
    diamond(cx + 13, y, 6, GOLD);
  };

  // ── Page: deep velvet with a gold-dot damask and a soft glow ──
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, W * 0.7);
  glow.addColorStop(0, `${brand}66`);
  glow.addColorStop(1, `${brand}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = `${GOLD}24`;
  for (let y = 11; y < H; y += 22) for (let x = 11; x < W; x += 22) ctx.fillRect(x, y, 2, 2);

  // ── Card with gold foil edge ──
  const X = 50, Y = 50, CW = W - 100, CH = H - 100, R = 56;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 90;
  ctx.shadowOffsetY = 40;
  roundRect(ctx, X, Y, CW, CH, R);
  ctx.fillStyle = IVORY;
  ctx.fill();
  ctx.restore();

  const stubW = 680;
  const cut = X + stubW;

  ctx.save();
  roundRect(ctx, X, Y, CW, CH, R);
  ctx.clip();

  // Velvet stub
  const vel = ctx.createRadialGradient(X + stubW * 0.3, Y + CH * 0.2, 0, X + stubW * 0.3, Y + CH * 0.2, CH * 1.05);
  vel.addColorStop(0, brand);
  vel.addColorStop(0.55, velvet);
  vel.addColorStop(1, velvetDeep);
  ctx.fillStyle = vel;
  ctx.fillRect(X, Y, stubW, CH);
  ctx.strokeStyle = "rgba(255,255,255,0.045)";
  ctx.lineWidth = 2;
  for (let i = -CH; i < stubW + CH; i += 16) {
    ctx.beginPath();
    ctx.moveTo(X + i, Y + CH);
    ctx.lineTo(X + i + CH, Y);
    ctx.stroke();
  }

  // Ivory paper with a linen weave
  ctx.fillStyle = IVORY;
  ctx.fillRect(cut, Y, CW - stubW, CH);
  ctx.fillStyle = "rgba(120,90,50,0.035)";
  for (let y = Y; y < Y + CH; y += 8) ctx.fillRect(cut, y, CW - stubW, 2);
  ctx.fillStyle = "rgba(120,90,50,0.03)";
  for (let x = cut; x < X + CW; x += 8) ctx.fillRect(x, Y, 2, CH);
  ctx.restore();

  // Foil edge
  const edge = ctx.createLinearGradient(X, Y, X + CW, Y + CH);
  edge.addColorStop(0, GOLD_HI);
  edge.addColorStop(0.35, GOLD);
  edge.addColorStop(0.7, GOLD_LO);
  edge.addColorStop(1, GOLD_HI);
  roundRect(ctx, X, Y, CW, CH, R);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Stub frames: gold line + stitched line
  roundRect(ctx, X + 26, Y + 26, stubW - 52, CH - 52, 38);
  ctx.strokeStyle = `${GOLD}73`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([10, 8]);
  roundRect(ctx, X + 40, Y + 40, stubW - 80, CH - 80, 30);
  ctx.strokeStyle = `${GOLD}4D`;
  ctx.stroke();
  ctx.setLineDash([]);

  // Paper corners
  ctx.strokeStyle = `${GOLD}CC`;
  ctx.lineWidth = 2.5;
  const k = 46, o = 30;
  for (const [cx, cy, dx, dy] of [
    [cut + o, Y + o, 1, 1],
    [X + CW - o, Y + o, -1, 1],
    [cut + o, Y + CH - o, 1, -1],
    [X + CW - o, Y + CH - o, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * k);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * k, cy);
    ctx.stroke();
  }

  // ── Stub content ──
  const sx = X + stubW / 2;
  ctx.font = `600 22px ${SANS}`;
  ctx.fillStyle = goldText(130, 152);
  spaced("PRIVILEGE CARD", sx, 150, 12, "center");

  const ly = 315, lr = 116;
  const ring = ctx.createLinearGradient(sx - lr, ly - lr, sx + lr, ly + lr);
  ring.addColorStop(0, GOLD_HI);
  ring.addColorStop(0.5, GOLD_LO);
  ring.addColorStop(1, GOLD_HI);
  ctx.beginPath();
  ctx.arc(sx, ly, lr + 16, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx, ly, lr + 7, 0, Math.PI * 2);
  ctx.fillStyle = velvetDeep;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx, ly, lr, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  if (logo) {
    const s = lr * 2 - 24;
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, ly, lr - 4, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, sx - s / 2, ly - s / 2, s, s);
    ctx.restore();
  }

  // Shop name in script
  let nameSize = 104;
  ctx.font = `400 ${nameSize}px ${SCRIPT}`;
  while (ctx.measureText(shop.name).width > stubW - 110 && nameSize > 60) {
    nameSize -= 4;
    ctx.font = `400 ${nameSize}px ${SCRIPT}`;
  }
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = IVORY;
  ctx.textAlign = "center";
  ctx.fillText(fit(shop.name, stubW - 100), sx, 560);
  ctx.restore();

  let ty = 560;
  if (shop.tagline) {
    ctx.font = `600 18px ${SANS}`;
    ctx.fillStyle = goldText(595, 615);
    const tag = shop.tagline.toUpperCase();
    let sp = 7;
    while (spacedWidth(tag, sp) > stubW - 130 && sp > 1) sp -= 1;
    spaced(fit(tag, stubW - 130), sx, 612, sp, "center");
    ty = 612;
  }
  ornament(sx, ty + 44, 150);

  // Measuring tape
  const tw = 500, th = 46, tx = sx - tw / 2, tyy = ty + 100;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, tx, tyy, tw, th, 4);
  ctx.fillStyle = vgrad(tyy, tyy + th, ["#F3E2B3", "#D2B074"]);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#5B4321";
  ctx.fillStyle = "#5B4321";
  ctx.font = `400 14px Georgia, serif`;
  ctx.textAlign = "center";
  for (let i = 0; i <= 40; i++) {
    const x = tx + (tw / 40) * i;
    ctx.lineWidth = i % 5 === 0 ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, tyy);
    ctx.lineTo(x, tyy + (i % 5 === 0 ? 22 : 11));
    ctx.stroke();
    if (i % 5 === 0 && i > 0 && i < 40) ctx.fillText(String(i / 5), x, tyy + 40);
  }

  // ── Stitch line with scissors ──
  ctx.setLineDash([14, 10]);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cut, Y + 130);
  ctx.lineTo(cut, Y + CH - 30);
  ctx.stroke();
  ctx.setLineDash([]);
  const scy = Y + 80;
  ctx.beginPath();
  ctx.arc(cut, scy, 30, 0, Math.PI * 2);
  ctx.fillStyle = IVORY;
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  // scissors, blades pointing down the stitch line
  ctx.strokeStyle = GOLD_LO;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cut - 9, scy - 6);
  ctx.lineTo(cut + 7, scy + 18);
  ctx.moveTo(cut + 9, scy - 6);
  ctx.lineTo(cut - 7, scy + 18);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cut - 11, scy - 12, 6.5, 0, Math.PI * 2);
  ctx.moveTo(cut + 17.5, scy - 12);
  ctx.arc(cut + 11, scy - 12, 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineCap = "butt";

  // ── Offer on ivory ──
  const x0 = cut + 90;
  const xr = X + CW - 90;
  const cw = xr - x0;

  ctx.font = `700 22px ${SANS}`;
  ctx.fillStyle = brand;
  spaced(c.personal ? "A PERSONAL PRIVILEGE" : "AN EXCLUSIVE PRIVILEGE", x0, 150, 11);
  if (customerName) {
    ctx.font = `400 58px ${SCRIPT}`;
    ctx.fillStyle = velvet;
    ctx.textAlign = "right";
    ctx.fillText(fit(`Tailored for ${customerName}`, cw * 0.55), xr, 158);
    ctx.textAlign = "left";
  }

  const pct = `${c.percentage}%`;
  ctx.font = `700 240px ${SERIF}`;
  ctx.fillStyle = vgrad(190, 385, [brand, velvet, velvetDeep]);
  ctx.textAlign = "left";
  ctx.fillText(pct, x0 - 6, 380);
  const pw = ctx.measureText(pct).width;
  ctx.font = `600 66px ${SERIF}`;
  ctx.fillStyle = INK;
  spaced("OFF", x0 + pw + 24, 366, 20);

  ctx.font = `italic 400 38px ${SERIF}`;
  ctx.fillStyle = "rgba(42,31,26,0.72)";
  ctx.fillText(c.minOrder > 0 ? `on your purchase of RM ${rm(c.minOrder)} and above` : "on your next outfit with us", x0, 446);

  // Code: a stitched label
  const by = 492, bh = 150;
  roundRect(ctx, x0, by, cw, bh, 24);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fill();
  ctx.strokeStyle = `${GOLD}B3`;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.setLineDash([10, 8]);
  roundRect(ctx, x0 + 11, by + 11, cw - 22, bh - 22, 16);
  ctx.strokeStyle = `${brand}73`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `700 20px ${SANS}`;
  ctx.fillStyle = GOLD_LO;
  spaced("PRIVILEGE CODE", x0 + 44, by + 54, 8);
  ctx.font = `700 70px ${MONO}`;
  ctx.fillStyle = velvetDeep;
  spaced(c.code, x0 + 44, by + 122, 14);

  // Details
  const dy = 678, dh = 112;
  ctx.strokeStyle = `${GOLD}66`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, dy);
  ctx.lineTo(xr, dy);
  ctx.moveTo(x0, dy + dh);
  ctx.lineTo(xr, dy + dh);
  ctx.stroke();
  const details = [
    ["VALID TILL", c.expiry ? fmtDate(c.expiry) : "No expiry"],
    ["MINIMUM BILL", c.minOrder > 0 ? `RM ${rm(c.minOrder)}` : "None"],
    ["REDEEM AT", "Our boutique"],
  ];
  const colW = cw / 3;
  details.forEach(([k2, v], i) => {
    const cx = x0 + colW * i + colW / 2;
    if (i > 0) {
      ctx.strokeStyle = `${GOLD}66`;
      ctx.beginPath();
      ctx.moveTo(x0 + colW * i, dy + 22);
      ctx.lineTo(x0 + colW * i, dy + dh - 22);
      ctx.stroke();
    }
    ctx.fillStyle = GOLD_LO;
    ctx.font = `700 18px ${SANS}`;
    spaced(k2, cx, dy + 44, 7, "center");
    ctx.fillStyle = INK;
    ctx.font = `600 32px ${SERIF}`;
    ctx.textAlign = "center";
    ctx.fillText(fit(v, colW - 30), cx, dy + 88);
    ctx.textAlign = "left";
  });

  // Terms + contact
  ctx.font = `400 24px ${SANS}`;
  ctx.fillStyle = "rgba(42,31,26,0.6)";
  ctx.fillText(
    fit(`Present this code at our billing counter. ${c.personal ? "Valid only for the mobile number it was sent to." : "Cannot be combined with other offers."}`, cw),
    x0,
    842,
  );
  ornament(x0 + cw / 2, 868, cw / 2 - 20);
  ctx.font = `400 22px ${SANS}`;
  ctx.fillStyle = "rgba(42,31,26,0.66)";
  const contact = [shop.phone && `Ph ${shop.phone}`, shop.instagram && `@${shop.instagram}`, shop.address].filter(Boolean).join("   ·   ");
  ctx.textAlign = "center";
  ctx.fillText(fit(contact, cw), x0 + cw / 2, 908);
  ctx.textAlign = "left";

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
