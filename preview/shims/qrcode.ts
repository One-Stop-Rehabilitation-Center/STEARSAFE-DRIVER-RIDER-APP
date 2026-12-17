// Preview stand-in for the qrcode package: draws a sample pattern (not a scannable code).
const QRCode = {
  async toDataURL(text: string): Promise<string> {
    let h = 0;
    for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const n = 25, cell = 10;
    let rects = '';
    const finder = (x: number, y: number) => `<rect x="${x * cell}" y="${y * cell}" width="${7 * cell}" height="${7 * cell}"/><rect x="${(x + 1) * cell}" y="${(y + 1) * cell}" width="${5 * cell}" height="${5 * cell}" fill="#fff"/><rect x="${(x + 2) * cell}" y="${(y + 2) * cell}" width="${3 * cell}" height="${3 * cell}"/>`;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if ((x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)) continue;
      h = (h * 1103515245 + 12345) >>> 0;
      if (h & 0x10000) rects += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n * cell} ${n * cell}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}${rects}</g></svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  },
};
export default QRCode;
