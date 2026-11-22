import fonts from "./pdf-font-data.json" with { type: "json" };

/** @typedef {[number, number, number]} RGB */
// Geist is distributed under the SIL Open Font License; see public/fonts/geist-ofl.txt.
/** @param {import("jspdf").jsPDF} pdf */
export function applyPdfTheme(pdf) {
  for (const style of ["normal", "bold"]) {
    const file = `Geist-${style}.ttf`;
    pdf.addFileToVFS(file, style === "normal" ? fonts.regular : fonts.bold);
    pdf.addFont(file, "Geist", style);
  }
  pdf.setFont("Geist", "normal");
}

/** @type {Record<string, RGB>} */
export const PDF_COLOURS = {
  ink: [30, 30, 28], charcoal: [30, 30, 28], white: [255, 255, 255],
  sand: [216, 203, 179], sandSoft: [245, 241, 234],
  accent: [126, 86, 48], warmSoft: [248, 244, 237],
  muted: [100, 94, 83], pale: [248, 246, 242], line: [221, 214, 201],
};
