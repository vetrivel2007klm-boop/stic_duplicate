import {
  PDFDocument, rgb, StandardFonts,
  PDFPage,
  PDFFont
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { Student } from "./types";
import { OfferLetterContent } from "@/lib/types";
import { formatDotDate, formatOrdinalDate } from "@/lib/dateFormat";
import { calculateInternshipDays, formatDepartmentShort, toRomanYear } from "@/lib/studentDisplay";



export const defaultOfferLetterContent: OfferLetterContent = {
  subject: "{days} Days Internship Offer Letter - Reg",
  bodyParagraph:
    "<p>We are pleased to offer you the position of Intern at Sri Sairam Techno Incubator Foundation. We appreciate your interest in our organization and we are excited about the opportunity to work with you. As an Intern, you will be working with our team in the R&D Department to gain real-time experience in {domain}.</p><p>Your internship will begin on <strong>{startDate}</strong> and end on <strong>{endDate}</strong>. We will provide you with details about your role, responsibilities, and incubation policies. To accept this offer, please sign and date this letter in the space provided below and return it to us via email or hardcopy. We are looking forward to having you on board!</p>",
  inchargeName: "",
  coordinatorName: "",
  cooName: "",
  year: "III Year",
  regNo: "",
  domain: "",
  days: "15",
};

interface TextRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
}

interface ParagraphBlock {
  runs: TextRun[];
  bullet?: string;
}

const parseHtmlToBlocks = (html: string): ParagraphBlock[] => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks: ParagraphBlock[] = [];

  type Style = Pick<TextRun, "bold" | "italic" | "underline" | "strike">;

  const walkInline = (node: Node, style: Style, runs: TextRun[]) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent || "";
        if (text) runs.push({ text, ...style });
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;

      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === "br") {
        runs.push({ text: "\n", ...style });
        return;
      }
      const nextStyle: Style = {
        bold: style.bold || tag === "strong" || tag === "b",
        italic: style.italic || tag === "em" || tag === "i",
        underline: style.underline || tag === "u",
        strike: style.strike || tag === "s" || tag === "strike" || tag === "del",
      };
      walkInline(el, nextStyle, runs);
    });
  };

  Array.from(doc.body.children).forEach((el) => {
    const tag = el.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol") {
      Array.from(el.children).forEach((li, index) => {
        const runs: TextRun[] = [];
        walkInline(li, { bold: false, italic: false, underline: false, strike: false }, runs);
        if (runs.length) blocks.push({ runs, bullet: tag === "ol" ? `${index + 1}.` : "-" });
      });
      return;
    }
    const runs: TextRun[] = [];
    const isHeading = /^h[1-6]$/.test(tag);
    walkInline(el, { bold: isHeading, italic: false, underline: false, strike: false }, runs);
    if (runs.length) blocks.push({ runs });
  });

  return blocks;
};


export const generateOfferLetterFromTemplate = async (
  student: Student,
  content: OfferLetterContent,
  options: { open?: boolean } = {}
) => {

  const templateBytes = await fetch("/templates/Internship format-.pdf").then((res) =>
    res.arrayBuffer()
  );
  const formattedDate = formatDotDate(new Date());
  const formatDate = (date: string | null | undefined) => {
    if (!date) return "TBD";
    return formatOrdinalDate(date) || String(date);
  };
  const downloadPdf = (pdfBytes: Uint8Array, filename: string) => {
    const blob = new Blob([pdfBytes as unknown as BlobPart], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();

    URL.revokeObjectURL(url);
  };

  const pdfDoc = await PDFDocument.load(templateBytes);
  const pages = pdfDoc.getPages();
  const page = pages[0];

  // Remove extra pages from template — keep only page 1
  for (let i = pages.length - 1; i > 0; i--) {
    pdfDoc.removePage(i);
  }

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  pdfDoc.registerFontkit(fontkit);
  const fontBytes = await fetch("/fonts/calibri.ttf").then(res => res.arrayBuffer());
  //const calibriBoldBytes = await fetch("/fonts/calibrib.ttf")
  // .then(res => res.arrayBuffer());
  const arialBytes = await fetch("/fonts/arial.ttf").then(res => res.arrayBuffer());
  const arialBoldBytes = await fetch("/fonts/arialbd.ttf").then(res => res.arrayBuffer());
  const arialItalicBytes = await fetch("/fonts/ariali.ttf").then(res => res.arrayBuffer());
  const arialBoldItalicBytes = await fetch("/fonts/arialbi.ttf").then(res => res.arrayBuffer());
  const calibri = await pdfDoc.embedFont(fontBytes, {
    subset: false,
  });
  const arial = await pdfDoc.embedFont(arialBytes);
  const arialBold = await pdfDoc.embedFont(arialBoldBytes);
  const arialItalic = await pdfDoc.embedFont(arialItalicBytes);
  const arialBoldItalic = await pdfDoc.embedFont(arialBoldItalicBytes);
  const bodyFonts = {
    regular: arial,
    bold: arialBold,
    italic: arialItalic,
    boldItalic: arialBoldItalic,
  };
  const selectFont = (bold: boolean, italic: boolean): PDFFont => {
    if (bold && italic) return bodyFonts.boldItalic;
    if (bold) return bodyFonts.bold;
    if (italic) return bodyFonts.italic;
    return bodyFonts.regular;
  };

  //console.log(calibri.name);
  //const calibriBold = await pdfDoc.embedFont(calibriBoldBytes);
  const POSITIONS = {
    name: { x: 180, y: 615 },
    year: { x: 180, y: 590 },
    regno: { x: 180, y: 565 },
    department: { x: 180, y: 540 },
    college: { x: 180, y: 515 },
    city: { x: 180, y: 490 },
    startDate: { x: 180, y: 465 },
    endDate: { x: 180, y: 440 },
  };
  const START_X = 72;
  const START_Y = 658;
  const yearMap: Record<number, string> = {
    3: "I",
    2: "II",
    1: "III",
    0: "IV",
  };



  const engineeringYear = toRomanYear(
    (content.year && content.year.trim()) || (student.year && student.year.trim()) || "III Year"
  );
  const deptShort = formatDepartmentShort(student.department) || student.department || "";
  const regNoToDisplay =
    (content.regNo && content.regNo.trim()) ||
    student.universityRollNo ||
    student.regno ||
    student.enrollmentId ||
    "";
  const domainToDisplay =
    (content.domain && content.domain.trim()) ||
    (student.domain && student.domain.trim()) ||
    "Incubation Process";
  const parsedDays = content.days && /^\d+$/.test(content.days.trim()) ? Number(content.days.trim()) : null;
  const daysCount = calculateInternshipDays(student.startDate, student.endDate, parsedDays ?? student.durationDays);
  const bodyBlocks = parseHtmlToBlocks(content.bodyParagraph).map((block) => ({
    ...block,
    runs: block.runs.map((run) => ({
      ...run,
      text: run.text
        .replaceAll("{startDate}", formatDate(student.startDate))
        .replaceAll("{endDate}", formatDate(student.endDate))
        .replaceAll("{domain}", domainToDisplay)
        .replaceAll("{days}", String(daysCount)),
    })),
  }));

  page.drawText(formattedDate, {
    x: START_X + 375,
    y: START_Y + 47,
    size: 12,
    font: bodyFonts.regular,
  });
  //console.log("DRAWING REGNO HERE");
  page.drawText("U73100TN2020NPL137903", {
    x: START_X + 367,
    y: START_Y + 20,
    size: 12,
  });

  page.drawText(student.fullName, {
    x: START_X,
    y: START_Y - 23,
    size: 12,
    font: arialBold,
  });
  const studentLine = `${engineeringYear ? `${engineeringYear} - ` : ""}${deptShort}${regNoToDisplay ? ` (${regNoToDisplay})` : ""}`;

  page.drawText(studentLine, {
    x: START_X,
    y: START_Y - 36.5,
    size: 12,
  });

  page.drawText((student.college ?? "") + ",", {
    x: START_X,
    y: START_Y - 52,
    size: 12
  });

  page.drawText("Chennai - 600044", {
    x: START_X,
    y: START_Y - 68,
    size: 12
  });

  const rawSubject = content.subject && content.subject.trim()
    ? content.subject.trim()
    : `${daysCount} Days Internship Offer Letter - Reg`;
  const subjectText = rawSubject.replaceAll("{days}", String(daysCount));
  page.drawText(subjectText, {
    x: START_X + 193,
    y: START_Y - 105,
    size: 11,
    font: arialBold,
  });


  const drawStyledBlock = (
    page: PDFPage,
    runs: TextRun[],
    x: number,
    y: number,
    maxWidth: number,
    size: number,
    lineHeight: number,
    bulletPrefix?: string
  ) => {
    type WordToken = { kind: "break" } | ({ kind: "word" } & TextRun);
    const words: WordToken[] = [];
    if (bulletPrefix) {
      words.push({ kind: "word", text: bulletPrefix, bold: false, italic: false, underline: false, strike: false });
    }
    runs.forEach((run) => {
      const segments = run.text.split(/\n/);
      segments.forEach((segment, segIndex) => {
        segment
          .split(/\s+/)
          .filter(Boolean)
          .forEach((word) =>
            words.push({ kind: "word", text: word, bold: run.bold, italic: run.italic, underline: run.underline, strike: run.strike })
          );
        if (segIndex < segments.length - 1) {
          words.push({ kind: "break" });
        }
      });
    });

    const spaceWidth = bodyFonts.regular.widthOfTextAtSize(" ", size);
    let currentY = y;
    let line: ({ kind: "word" } & TextRun)[] = [];
    let lineWidth = 0;

    const flushLine = () => {
      if (!line.length) {
        currentY -= lineHeight;
        return;
      }
      let cx = x;
      line.forEach((w, i) => {
        const font = selectFont(w.bold, w.italic);
        page.drawText(w.text, { x: cx, y: currentY, size, font });
        const wWidth = font.widthOfTextAtSize(w.text, size);
        if (w.underline) {
          page.drawLine({ start: { x: cx, y: currentY - 1.5 }, end: { x: cx + wWidth, y: currentY - 1.5 }, thickness: 0.7 });
        }
        if (w.strike) {
          page.drawLine({ start: { x: cx, y: currentY + size * 0.32 }, end: { x: cx + wWidth, y: currentY + size * 0.32 }, thickness: 0.7 });
        }
        cx += wWidth;
        if (i < line.length - 1) cx += spaceWidth;
      });
      currentY -= lineHeight;
    };

    words.forEach((w) => {
      if (w.kind === "break") {
        flushLine();
        line = [];
        lineWidth = 0;
        return;
      }
      const font = selectFont(w.bold, w.italic);
      const wWidth = font.widthOfTextAtSize(w.text, size);
      const extra = line.length ? spaceWidth + wWidth : wWidth;
      if (lineWidth + extra > maxWidth && line.length) {
        flushLine();
        line = [w];
        lineWidth = wWidth;
      } else {
        line.push(w);
        lineWidth += extra;
      }
    });
    flushLine();

    return currentY;
  };

  let currentY = 509;
  bodyBlocks.forEach((block, index) => {
    if (index > 0) currentY -= 28;
    currentY = drawStyledBlock(
      page,
      block.runs,
      START_X,
      currentY,
      478,
      12,
      18,
      block.bullet ? `${block.bullet} ` : undefined
    );
  });

  let yPosition = currentY - 40;

  page.drawText(
    "I accept the terms of this Internship Offer Letter.",
    { x: 70, y: yPosition, size: 11, font: arial }
  );

  yPosition -= 35;

  page.drawText("Signature:", {
    x: 70,
    y: yPosition,
    size: 11,
    font: arial,
  });

  page.drawLine({
    start: { x: 130, y: yPosition },
    end: { x: 300, y: yPosition },
    thickness: 1,
  });

  yPosition -= 30;

  page.drawText("Date:", {
    x: 70,
    y: yPosition,
    size: 11,
    font: arial,
  });

  page.drawLine({
    start: { x: 110, y: yPosition - 2 },
    end: { x: 260, y: yPosition - 2 },
    thickness: 1,
  });

  yPosition -= 50;

  page.drawText("Thanking You,", {
    x: 70,
    y: yPosition,
    size: 11,
    font: arial,
  });

  page.drawText("With Best Regards", {
    x: page.getWidth() - 149,
    y: yPosition - 18,
    size: 11,
    font: arial,
  });
  // Left — Incharge
  const inchargeText = content.inchargeName || "—";
  page.drawText(inchargeText, {
    x: 72,
    y: 120,
    size: 11,
    font: arialBold,
  });
  const inchargeNameWidth = arialBold.widthOfTextAtSize(inchargeText, 11);
  const inchargeRoleLabel = "(Incharge)";
  const inchargeRoleWidth = arial.widthOfTextAtSize(inchargeRoleLabel, 10);
  page.drawText(inchargeRoleLabel, {
    x: 72 + (inchargeNameWidth - inchargeRoleWidth) / 2,
    y: 106,
    size: 10,
    font: arial,
  });

  // Center — Coordinator (optional)
  if (content.coordinatorName && content.coordinatorName.trim()) {
    const coordWidth = arialBold.widthOfTextAtSize(content.coordinatorName, 11);
    const pageWidth = page.getWidth();
    const coordX = (pageWidth - coordWidth) / 2;
    page.drawText(content.coordinatorName, {
      x: coordX,
      y: 120,
      size: 11,
      font: arialBold,
    });
    const coordRoleLabel = "(Coordinator)";
    const coordRoleWidth = arial.widthOfTextAtSize(coordRoleLabel, 10);
    page.drawText(coordRoleLabel, {
      x: (pageWidth - coordRoleWidth) / 2,
      y: 106,
      size: 10,
      font: arial,
    });
  }

  // Right — COO
  const cooText = content.cooName || "—";
  const cooWidth = arialBold.widthOfTextAtSize(cooText, 11);
  const cooX = page.getWidth() - 72 - cooWidth;
  page.drawText(cooText, {
    x: cooX,
    y: 120,
    size: 11,
    font: arialBold,
  });
  const cooRoleLabel = "(COO)";
  const cooRoleWidth = arial.widthOfTextAtSize(cooRoleLabel, 10);
  page.drawText(cooRoleLabel, {
    x: cooX + (cooWidth - cooRoleWidth) / 2,
    y: 106,
    size: 10,
    font: arial,
  });




  const pdfBytes = await pdfDoc.save();

  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: "application/pdf" });
  if (options.open !== false) {
    const url = URL.createObjectURL(blob);

    window.open(url, "_blank");
  }

  return URL.createObjectURL(blob);

}
