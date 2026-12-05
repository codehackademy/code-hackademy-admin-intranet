import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { BRAND } from "@/shared/src/constants.ts";

export type CurriculumCourse = { name: string; projects: { title: string; summary: string }[] };

// Brand colours (same tokens as the apps)
const ORANGE = rgb(0.992, 0.314, 0);
const INK = rgb(0.039, 0.067, 0.078);
const STEEL = rgb(0.337, 0.384, 0.412);
const LINE = rgb(0.85, 0.84, 0.81);
const WHITE = rgb(1, 1, 1);

const W = 595.28;
const H = 841.89;
const M = 48;
const FOOTER_TOP = 62;
const CONTENT_W = W - M * 2;

const asset = (rel: string) => readFile(path.join(process.cwd(), "assets", rel));

/** Keep text within what the embedded fonts can draw; anything else becomes "?" instead of breaking the export. */
const clean = (s: string) => s.replace(/\s+/g, " ").trim().replace(/[^\u0020-\u007E\u00A0-\u00FF\u2010-\u2015\u2018-\u201F\u2022\u2026]/g, "?");

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of clean(text).split(" ").filter(Boolean)) {
    // break words that are wider than the whole line
    let w = word;
    while (font.widthOfTextAtSize(w, size) > maxWidth) {
      let cut = w.length - 1;
      while (cut > 1 && font.widthOfTextAtSize(w.slice(0, cut), size) > maxWidth) cut--;
      if (line) { lines.push(line); line = ""; }
      lines.push(w.slice(0, cut));
      w = w.slice(cut);
    }
    const test = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) <= maxWidth) line = test;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Renders the curriculum of one or more courses as a branded A4 PDF: brand name and logo, the course name,
 * then the projects numbered in exactly the order they appear in the curriculum. Weights are not included.
 */
export async function buildCurriculumPdf(courses: CurriculumCourse[], generatedOn: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`${BRAND.name} Curriculum`);
  pdf.setAuthor(BRAND.name);
  pdf.setSubject("Course curriculum");
  pdf.setCreator(BRAND.name);
  pdf.setProducer(BRAND.name);
  pdf.setCreationDate(new Date());

  const [regularB, boldB, blackB, monoB] = await Promise.all([
    asset("fonts/archivo-latin-400-normal.woff"), asset("fonts/archivo-latin-700-normal.woff"),
    asset("fonts/archivo-latin-900-normal.woff"), asset("fonts/jetbrains-mono-latin-500-normal.woff"),
  ]);
  const [regular, bold, black, mono] = await Promise.all([pdf.embedFont(regularB, { subset: true }), pdf.embedFont(boldB, { subset: true }), pdf.embedFont(blackB, { subset: true }), pdf.embedFont(monoB, { subset: true })]);
  const logo: PDFImage = await pdf.embedPng(await asset("logo.png"));

  const pages: { page: PDFPage; course: string }[] = [];
  const newPage = (course: string) => { const page = pdf.addPage([W, H]); pages.push({ page, course }); return page; };

  const drawLogo = (page: PDFPage, x: number, yTop: number, height: number, plate: boolean) => {
    const w = (logo.width / logo.height) * height;
    if (plate) {
      page.drawRectangle({ x: x + 3, y: yTop - height - 14 - 3, width: w + 24, height: height + 16, color: ORANGE }); // hard-offset "sticker" shadow
      page.drawRectangle({ x, y: yTop - height - 14, width: w + 24, height: height + 16, color: WHITE, borderColor: INK, borderWidth: 1.2 });
      page.drawImage(logo, { x: x + 12, y: yTop - height - 6, width: w, height });
    } else {
      page.drawImage(logo, { x, y: yTop - height, width: w, height });
    }
  };

  /** First page of a course: ink band with the logo plate, orange label and the course name. Returns the y to continue from. */
  const drawCourseHeader = (page: PDFPage, courseName: string, count: number): number => {
    const nameLines = wrap(courseName, black, 28, CONTENT_W).slice(0, 3);
    const bandH = 118 + nameLines.length * 34 + 20;
    page.drawRectangle({ x: 0, y: H - bandH, width: W, height: bandH, color: INK });
    page.drawRectangle({ x: 0, y: H - bandH - 5, width: W, height: 5, color: ORANGE });
    drawLogo(page, M, H - 40, 20, true);
    page.drawText("CURRICULUM", { x: M, y: H - 98, size: 9, font: mono, color: ORANGE });
    nameLines.forEach((l, i) => page.drawText(l, { x: M, y: H - 128 - i * 34, size: 28, font: black, color: WHITE }));
    const meta = `${count} ${count === 1 ? "project" : "projects"}  ·  Generated ${clean(generatedOn)}`;
    page.drawText(meta, { x: M, y: H - bandH - 28, size: 8.5, font: mono, color: STEEL });
    return H - bandH - 52;
  };

  const drawContinuationHeader = (page: PDFPage, courseName: string) => {
    drawLogo(page, M, H - 36, 14, false);
    const label = wrap(`CURRICULUM · ${courseName}`, mono, 8, 300)[0] ?? "";
    page.drawText(label, { x: W - M - mono.widthOfTextAtSize(label, 8), y: H - 46, size: 8, font: mono, color: STEEL });
    page.drawLine({ start: { x: M, y: H - 58 }, end: { x: W - M, y: H - 58 }, thickness: 1.5, color: INK });
  };

  let endPage: PDFPage | null = null;
  let endY = 0;
  for (const course of courses) {
    let page = newPage(course.name);
    let y = drawCourseHeader(page, course.name, course.projects.length);

    if (course.projects.length === 0) {
      page.drawText("No projects have been added to this course yet.", { x: M, y: y - 14, size: 11, font: regular, color: STEEL });
      y -= 36;
    }

    course.projects.forEach((p, i) => {
      const textX = M + 42;
      const textW = CONTENT_W - 42;
      const titleLines = wrap(p.title, bold, 13, textW);
      const summaryLines = p.summary ? wrap(p.summary, regular, 9.5, textW) : [];
      const rowH = Math.max(30, titleLines.length * 16 + (summaryLines.length ? summaryLines.length * 13 + 4 : 0)) + 18;

      if (y - rowH < FOOTER_TOP) {
        page = newPage(course.name);
        drawContinuationHeader(page, course.name);
        y = H - 84;
      }
      // numbered brand tile
      page.drawRectangle({ x: M + 2, y: y - 28, width: 28, height: 28, color: INK });
      page.drawRectangle({ x: M, y: y - 26, width: 28, height: 28, color: ORANGE, borderColor: INK, borderWidth: 1.2 });
      const num = String(i + 1);
      page.drawText(num, { x: M + 14 - black.widthOfTextAtSize(num, 11) / 2, y: y - 18, size: 11, font: black, color: INK });

      let ty = y - 12;
      titleLines.forEach((l) => { page.drawText(l, { x: textX, y: ty, size: 13, font: bold, color: INK }); ty -= 16; });
      if (summaryLines.length) { ty -= 2; summaryLines.forEach((l) => { page.drawText(l, { x: textX, y: ty, size: 9.5, font: regular, color: STEEL }); ty -= 13; }); }
      page.drawLine({ start: { x: textX, y: y - rowH + 8 }, end: { x: W - M, y: y - rowH + 8 }, thickness: 0.6, color: LINE });
      y -= rowH;
    });
    endPage = page;
    endY = y;
  }

  // Closing brand block right after the content, or on a fresh page when there is no room
  const blockH = 78;
  let closing = endPage;
  let top = endY - 14;
  if (!closing || top - blockH - 8 < FOOTER_TOP) {
    closing = newPage(courses[courses.length - 1]?.name ?? "");
    drawContinuationHeader(closing, courses[courses.length - 1]?.name ?? "");
    top = H - 84;
  }
  closing.drawRectangle({ x: M + 4, y: top - blockH - 4, width: CONTENT_W, height: blockH, color: INK });
  closing.drawRectangle({ x: M, y: top - blockH, width: CONTENT_W, height: blockH, color: ORANGE, borderColor: INK, borderWidth: 1.2 });
  closing.drawText(BRAND.mantra.toUpperCase(), { x: M + 18, y: top - 34, size: 15, font: black, color: INK });
  closing.drawText(`Website: ${BRAND.website}   ·   Email: ${BRAND.email}`, { x: M + 18, y: top - 58, size: 9, font: mono, color: INK });

  // Footer on every page
  const total = pages.length;
  pages.forEach(({ page }, i) => {
    page.drawLine({ start: { x: M, y: 46 }, end: { x: W - M, y: 46 }, thickness: 0.8, color: LINE });
    page.drawText(BRAND.name, { x: M, y: 30, size: 9, font: bold, color: INK });
    const contact = `${BRAND.website}  ·  ${BRAND.email}`;
    page.drawText(contact, { x: W - M - mono.widthOfTextAtSize(contact, 8), y: 30, size: 8, font: mono, color: STEEL });
    const pn = `${i + 1} / ${total}`;
    page.drawText(pn, { x: W / 2 - mono.widthOfTextAtSize(pn, 8) / 2, y: 30, size: 8, font: mono, color: STEEL });
  });

  return pdf.save();
}
