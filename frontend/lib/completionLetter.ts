import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { Student, CompletionLetterContent } from "./types";

export const defaultCompletionLetterContent: CompletionLetterContent = {
  achievementParagraph:
    "During your internship, {studentName} have gained valuable experience and contributed significantly to the project. Your enthusiasm, hard work, and dedication were truly appreciated by everyone in the team.",
  signatoryName: "Mr. K. Naresh Raj",
  signatoryTitle: "With Best Regards",
};

export const formatToDotDate = (dateVal: string | Date | undefined | null): string => {
  if (!dateVal) return "";
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return String(dateVal);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
};

export const generateCompletionLetterBytes = async (
  student: Student,
  content: CompletionLetterContent
): Promise<Uint8Array> => {
  const templateBytes = await fetch("/templates/internship certificate format (1).pdf").then(
    (res) => res.arrayBuffer()
  );

  const arialBytes = await fetch("/fonts/arial.ttf").then((res) => res.arrayBuffer());
  const arialBoldBytes = await fetch("/fonts/arialbd.ttf").then((res) => res.arrayBuffer());

  const pdfDoc = await PDFDocument.load(templateBytes);
  pdfDoc.registerFontkit(fontkit);

  const fontRegular = await pdfDoc.embedFont(arialBytes);
  const fontBold = await pdfDoc.embedFont(arialBoldBytes);

  const page = pdfDoc.getPages()[0];
  const { width } = page.getSize();

  const startX = 72;
  const maxWidth = width - 72 - 60; // ~463.5
  const fontSize = 11;
  const lineHeight = 19;
  const paraGap = 16;

  const studentName = (content.studentName || student.fullName || "Student").trim();
  const projectName = (content.projectName || student.internship || "PCB Designing and Fabrication, Embedded Systems").trim();
  const startDate = content.startDate ? formatToDotDate(content.startDate) : (student.startDate ? formatToDotDate(student.startDate) : "07.08.2023");
  const endDate = content.endDate ? formatToDotDate(content.endDate) : (student.endDate ? formatToDotDate(student.endDate) : "27.10.2023");
  const issueDate = content.issueDate ? formatToDotDate(content.issueDate) : formatToDotDate(new Date());

  // Draw Issue Date aligned after template's "DATE -" at (409..437, y=700)
  page.drawText(issueDate, {
    x: 444,
    y: 700,
    size: 12,
    font: fontRegular,
    color: rgb(0, 0, 0),
  });

  // Draw CIN directly below DATE
  page.drawText("CIN -", {
    x: 409,
    y: 678,
    size: 11,
    font: fontRegular,
    color: rgb(0, 0, 0),
  });
  page.drawText("U73100TN2020NPL137903", {
    x: 444,
    y: 678,
    size: 11,
    font: fontRegular,
    color: rgb(0, 0, 0),
  });

  let currentY = 648;

  function drawStyledParagraph(tokens: { text: string; bold?: boolean }[]) {
    const words: { text: string; bold: boolean; isSpace: boolean }[] = [];
    for (const tok of tokens) {
      const parts = tok.text.split(/(\s+)/);
      for (const p of parts) {
        if (p.length > 0) {
          words.push({ text: p, bold: !!tok.bold, isSpace: /^\s+$/.test(p) });
        }
      }
    }

    let line: typeof words = [];
    let lineWidth = 0;

    function flushLine() {
      if (line.length === 0) return;
      let drawX = startX;
      for (const item of line) {
        const f = item.bold ? fontBold : fontRegular;
        page.drawText(item.text, {
          x: drawX,
          y: currentY,
          size: fontSize,
          font: f,
          color: rgb(0, 0, 0),
        });
        drawX += f.widthOfTextAtSize(item.text, fontSize);
      }
      currentY -= lineHeight;
      line = [];
      lineWidth = 0;
    }

    for (const w of words) {
      const f = w.bold ? fontBold : fontRegular;
      const wWidth = f.widthOfTextAtSize(w.text, fontSize);

      if (lineWidth + wWidth > maxWidth && line.length > 0 && !w.isSpace) {
        flushLine();
      }
      if (line.length === 0 && w.isSpace) {
        continue;
      }
      line.push(w);
      lineWidth += wWidth;
    }
    flushLine();
    currentY -= paraGap;
  }

  // 1. Salutation: Dear <STUDENT_NAME>
  drawStyledParagraph([
    { text: "Dear " },
    { text: studentName, bold: true },
  ]);

  // 2. Paragraph 1: Successful completion of internship
  const incubateeTitle = projectName.toLowerCase().includes("incubatee")
    ? projectName
    : `(SSTIF) Incubatee – “${projectName}”`;

  drawStyledParagraph([
    { text: "We are pleased to inform you that you have successfully completed your internship program for the “" },
    { text: incubateeTitle, bold: true },
    { text: " project at Sri Sairam Techno Incubator Foundation " },
    { text: "(SSTIF)", bold: true },
    { text: " from " },
    { text: `${startDate} to ${endDate}`, bold: true },
    { text: ". It was a pleasure to have you as a part of our team and witness your growth and development during your time here." },
  ]);

  // 3. Paragraph 2: Experience & contribution appraisal
  const rawAchievement = (content.achievementParagraph || defaultCompletionLetterContent.achievementParagraph)
    .replace(/\{studentName\}/g, studentName);

  const achieveTokens: { text: string; bold?: boolean }[] = [];
  if (rawAchievement.includes(studentName)) {
    const parts = rawAchievement.split(studentName);
    parts.forEach((p, idx) => {
      if (p) achieveTokens.push({ text: p });
      if (idx < parts.length - 1) achieveTokens.push({ text: studentName, bold: true });
    });
  } else {
    achieveTokens.push({ text: rawAchievement });
  }
  drawStyledParagraph(achieveTokens);

  // 4. Paragraph 3: Future endeavours
  drawStyledParagraph([
    {
      text: "We believe that your exposure to the latest techniques, production processes, and research activities has prepared you well for your future endeavours. We hope that the knowledge and skills you have acquired will be beneficial to you in your future academic pursuits and career.",
    },
  ]);

  // 5. Paragraph 4: Certificate Presentation
  drawStyledParagraph([
    { text: "We would like to present you with this certificate of completion, which recognizes your successful completion of the " },
    { text: `“${projectName}”`, bold: true },
    { text: " internship program. We hope that you will cherish this certificate as a testament to your hard work and dedication." },
  ]);

  // 6. Paragraph 5: Thank you
  drawStyledParagraph([{ text: "Thank You," }]);

  // Sign-off (name + title) is already pre-printed on the certificate template,
  // so we intentionally do not draw it here to avoid a duplicate signature.

  const pdfBytes = await pdfDoc.save();
  return pdfBytes;
};

export const generateCompletionLetterFromTemplate = async (
  student: Student,
  content: CompletionLetterContent,
  options: { open?: boolean } = {}
): Promise<string> => {
  const pdfBytes = await generateCompletionLetterBytes(student, content);
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: "application/pdf" });

  const url = URL.createObjectURL(blob);
  if (options.open !== false) {
    window.open(url, "_blank");
  }

  return url;
};
