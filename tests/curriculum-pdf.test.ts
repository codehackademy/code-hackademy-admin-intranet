import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildCurriculumPdf } from "../lib/curriculum-pdf";

const projects = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Project ${i + 1}`, summary: i % 2 ? "A short summary." : "" }));

describe("curriculum PDF", () => {
  it("produces a valid A4 PDF with brand metadata", async () => {
    const bytes = await buildCurriculumPdf([{ name: "Backend Engineering", projects: projects(3) }], "24 November 2026");
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getTitle()).toBe("Code Hackademy Curriculum");
    expect(doc.getAuthor()).toBe("Code Hackademy");
    const { width, height } = doc.getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);
  });

  it("paginates long curricula and starts each course on its own page", async () => {
    const one = await PDFDocument.load(await buildCurriculumPdf([{ name: "A", projects: projects(40) }], "today"));
    expect(one.getPageCount()).toBeGreaterThan(2);
    // two short courses: one page each (the closing brand block fits after the last course)
    const two = await PDFDocument.load(await buildCurriculumPdf([{ name: "A", projects: projects(2) }, { name: "B", projects: projects(2) }], "today"));
    expect(two.getPageCount()).toBe(2);
    const three = await PDFDocument.load(await buildCurriculumPdf([{ name: "A", projects: projects(1) }, { name: "B", projects: projects(1) }, { name: "C", projects: projects(1) }], "today"));
    expect(three.getPageCount()).toBe(3);
  });

  it("survives empty courses, very long titles and characters the fonts lack", async () => {
    const bytes = await buildCurriculumPdf([
      { name: "Empty course", projects: [] },
      { name: "X".repeat(300), projects: [{ title: "Ünïcödé — 🚀 日本語 " + "word ".repeat(80), summary: "ok" }, { title: "Z".repeat(200), summary: "" }] },
    ], "today");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(2);
  });
});
