import QRCode from "qrcode";

export type QrMatrix = {
  size: number;
  isDark: (row: number, col: number) => boolean;
};

/** Matrice brute du QR code : permet de le dessiner en vectoriel dans un PDF (net à l'impression). */
export function createQrMatrix(text: string): QrMatrix {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  return {
    size: qr.modules.size,
    isDark: (row, col) => qr.modules.get(row, col) === 1,
  };
}

const MARINE = "#0B1F3A";

export function createQrSvg(text: string): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
    color: { dark: MARINE, light: "#FFFFFF" },
  });
}

/** PNG haute définition (impression, partage WhatsApp). */
export function createQrPng(text: string, width = 1024): Promise<Buffer> {
  return QRCode.toBuffer(text, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 2,
    width,
    color: { dark: MARINE, light: "#FFFFFF" },
  });
}
