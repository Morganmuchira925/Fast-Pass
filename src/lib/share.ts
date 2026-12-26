const DEFAULT_CC = process.env.NEXT_PUBLIC_DEFAULT_COUNTRY_CODE ?? "254";

/** "0712 345 678" / "+254712345678" / "00254712345678" -> "254712345678" (wa.me format). */
export function toWaNumber(phone?: string | null): string | null {
  if (!phone) return null;
  let d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = DEFAULT_CC + d.slice(1);
  d = d.replace(/\D/g, "");
  return d.length >= 8 ? d : null;
}

export function whatsappUrl(phone: string | null | undefined, text: string): string {
  return `https://wa.me/${toWaNumber(phone) ?? ""}?text=${encodeURIComponent(text)}`;
}

export function buildInviteText(o: {
  visitorName: string;
  residentName: string;
  unitLabel: string;
  link: string;
  pin: string;
  expires: string;
}): string {
  return [
    `Hi ${o.visitorName}, ${o.residentName} has invited you to ${o.unitLabel}.`,
    ``,
    `Show this pass at the gate: ${o.link}`,
    `Backup PIN: ${o.pin}`,
    `Valid until ${o.expires}.`,
  ].join("\n");
}

/** Renders an <svg> element to a PNG blob (for "save QR image" and Web Share with image). */
export async function svgToPngBlob(svg: SVGSVGElement, size = 720): Promise<Blob> {
  const xml = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not render QR image"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
