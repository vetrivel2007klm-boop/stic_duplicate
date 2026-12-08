import "server-only";
import fs from 'fs';
import path from 'path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { formatDotDate, formatOrdinalDate } from '@/lib/dateFormat';
import { calculateInternshipDays, formatDepartmentShort, toRomanYear } from '@/lib/studentDisplay';

const publicBufferCache = new Map<string, Buffer>();

// Server-side PDF generation, used when an upload request doesn't include a
// PDF rendered in the browser. Reuses the template and fonts served from public/.
function getPublicBuffer(relativePath: string): Buffer {
  const cached = publicBufferCache.get(relativePath);
  if (cached) return cached;

  const normalized = relativePath.replace(/^[/\\]+/, '');
  const candidates = [
    path.join(process.cwd(), 'frontend', 'public', normalized),
    path.join(process.cwd(), 'public', normalized),
    path.join(__dirname, '..', '..', '..', 'public', normalized),
    path.join(__dirname, '..', '..', 'public', normalized),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      const buf = fs.readFileSync(/*turbopackIgnore: true*/ candidate);
      publicBufferCache.set(relativePath, buf);
      return buf;
    }
  }
  throw new Error(`Public asset not found: ${relativePath}. Checked: ${candidates.join('; ')}`);
}

export interface OfferLetterData {
  studentName: string;
  regNo: string;
  universityRollNo?: string;
  domain?: string;
  year?: string;
  department?: string;
  college?: string;
  projectName: string;
  startDate: string;
  endDate: string;
  durationDays?: number | null;
  stipend: boolean;
  inchargeName?: string;
  coordinatorName?: string;
  cooName?: string;
}

export async function generateOfferLetterPdf(data: OfferLetterData): Promise<Buffer> {
  const templateBytes = getPublicBuffer('templates/Internship format-.pdf');
  const arialBytes = getPublicBuffer('fonts/arial.ttf');
  const arialBoldBytes = getPublicBuffer('fonts/arialbd.ttf');

  const pdfDoc = await PDFDocument.load(templateBytes);
  pdfDoc.registerFontkit(fontkit);

  for (let i = pdfDoc.getPages().length - 1; i > 0; i--) {
    pdfDoc.removePage(i);
  }
  const page = pdfDoc.getPages()[0];

  const fontRegular = await pdfDoc.embedFont(arialBytes);
  const fontBold = await pdfDoc.embedFont(arialBoldBytes);

  const START_X = 72;
  const START_Y = 658;
  const formattedDate = formatDotDate(new Date());

  // Date top right (DD.MM.YYYY aligned after "DATE -")
  page.drawText(formattedDate, {
    x: START_X + 375,
    y: START_Y + 47,
    size: 12,
    font: fontRegular,
  });

  // CIN
  page.drawText("U73100TN2020NPL137903", {
    x: START_X + 367,
    y: START_Y + 20,
    size: 12,
    font: fontRegular,
  });

  // Student Full Name
  page.drawText(data.studentName, {
    x: START_X,
    y: START_Y - 23,
    size: 12,
    font: fontBold,
  });

  // Roman Year + Short Department + University Register Number line
  const yearText = toRomanYear(data.year || "III Year");
  const deptText = formatDepartmentShort(data.department) || "Engineering";
  const registerNoToShow = (data.universityRollNo && data.universityRollNo.trim()) || data.regNo;
  const regText = registerNoToShow ? ` (${registerNoToShow})` : "";
  page.drawText(`${yearText} - ${deptText}${regText}`, {
    x: START_X,
    y: START_Y - 36.5,
    size: 12,
    font: fontRegular,
  });

  // College line
  const clgText = (data.college || "Sri Sairam Engineering College") + ",";
  page.drawText(clgText, {
    x: START_X,
    y: START_Y - 52,
    size: 12,
    font: fontRegular,
  });

  page.drawText("Chennai - 600044", {
    x: START_X,
    y: START_Y - 68,
    size: 12,
    font: fontRegular,
  });

  // Subject (positioned cleanly right after template's "Sub :")
  const domainName = (data.domain && data.domain.trim()) || "Incubation Process";
  const daysCount = calculateInternshipDays(data.startDate, data.endDate, data.durationDays);
  const subjectText = `${daysCount} Days Internship Offer Letter - Reg`;
  page.drawText(subjectText, {
    x: START_X + 193,
    y: START_Y - 105,
    size: 11,
    font: fontBold,
  });

  // Paragraph helper supporting inline **bold** segments
  let currentY = 509;
  const maxWidth = 478;
  const lineHeight = 18;
  const fontSize = 12;

  function drawWrappedRuns(segments: { text: string; bold?: boolean }[]) {
    const tokens: { text: string; bold: boolean }[] = [];
    for (const seg of segments) {
      const isBold = Boolean(seg.bold);
      for (const word of seg.text.split(/\s+/).filter(Boolean)) {
        tokens.push({ text: word, bold: isBold });
      }
    }

    const spaceWidth = fontRegular.widthOfTextAtSize(" ", fontSize);
    let line: { text: string; bold: boolean }[] = [];
    let lineWidth = 0;

    const flush = () => {
      if (!line.length) return;
      let cx = START_X;
      for (let i = 0; i < line.length; i++) {
        const w = line[i];
        const f = w.bold ? fontBold : fontRegular;
        page.drawText(w.text, { x: cx, y: currentY, size: fontSize, font: f });
        cx += f.widthOfTextAtSize(w.text, fontSize);
        if (i < line.length - 1) cx += spaceWidth;
      }
      currentY -= lineHeight;
    };

    for (const token of tokens) {
      const f = token.bold ? fontBold : fontRegular;
      const wWidth = f.widthOfTextAtSize(token.text, fontSize);
      const extra = line.length ? spaceWidth + wWidth : wWidth;
      if (lineWidth + extra > maxWidth && line.length) {
        flush();
        line = [token];
        lineWidth = wWidth;
      } else {
        line.push(token);
        lineWidth += extra;
      }
    }
    flush();
  }

  // Official Institutional Text
  drawWrappedRuns([
    {
      text: `We are pleased to offer you the position of Intern at Sri Sairam Techno Incubator Foundation. We appreciate your interest in our organization and we are excited about the opportunity to work with you. As an Intern, you will be working with our team in the R&D Department to gain real-time experience in ${domainName}.`,
    },
  ]);

  currentY -= 14;

  const formattedStartDate = formatOrdinalDate(data.startDate) || data.startDate;
  const formattedEndDate = formatOrdinalDate(data.endDate) || data.endDate;

  drawWrappedRuns([
    { text: "Your internship will begin on " },
    { text: formattedStartDate, bold: true },
    { text: " and end on " },
    { text: formattedEndDate, bold: true },
    {
      text: ". We will provide you with details about your role, responsibilities, and incubation policies. To accept this offer, please sign and date this letter in the space provided below and return it to us via email or hardcopy. We are looking forward to having you on board!",
    },
  ]);

  currentY -= 35;
  page.drawText("I accept the terms of this Internship Offer Letter.", {
    x: 70,
    y: currentY,
    size: 11,
    font: fontRegular,
  });

  currentY -= 30;
  page.drawText("Signature:", {
    x: 70,
    y: currentY,
    size: 11,
    font: fontRegular,
  });
  page.drawLine({
    start: { x: 130, y: currentY },
    end: { x: 300, y: currentY },
    thickness: 1,
    color: rgb(0, 0, 0),
  });

  currentY -= 25;
  page.drawText("Date:", {
    x: 70,
    y: currentY,
    size: 11,
    font: fontRegular,
  });
  page.drawLine({
    start: { x: 110, y: currentY },
    end: { x: 260, y: currentY },
    thickness: 1,
    color: rgb(0, 0, 0),
  });

  currentY -= 35;
  page.drawText("Thanking You,", {
    x: 70,
    y: currentY,
    size: 11,
    font: fontRegular,
  });

  page.drawText("With Best Regards", {
    x: page.getWidth() - 149,
    y: currentY - 18,
    size: 11,
    font: fontRegular,
  });

  // Signatories at bottom
  const inchargeText = data.inchargeName || "—";
  page.drawText(inchargeText, {
    x: 72,
    y: 120,
    size: 11,
    font: fontBold,
  });
  const inchargeNameWidth = fontBold.widthOfTextAtSize(inchargeText, 11);
  const inchargeRoleLabel = "(Incharge)";
  const inchargeRoleWidth = fontRegular.widthOfTextAtSize(inchargeRoleLabel, 10);
  page.drawText(inchargeRoleLabel, {
    x: 72 + (inchargeNameWidth - inchargeRoleWidth) / 2,
    y: 106,
    size: 10,
    font: fontRegular,
  });

  if (data.coordinatorName && data.coordinatorName.trim()) {
    const coordWidth = fontBold.widthOfTextAtSize(data.coordinatorName, 11);
    const coordX = (page.getWidth() - coordWidth) / 2;
    page.drawText(data.coordinatorName, {
      x: coordX,
      y: 120,
      size: 11,
      font: fontBold,
    });
    const coordRoleLabel = "(Coordinator)";
    const coordRoleWidth = fontRegular.widthOfTextAtSize(coordRoleLabel, 10);
    page.drawText(coordRoleLabel, {
      x: (page.getWidth() - coordRoleWidth) / 2,
      y: 106,
      size: 10,
      font: fontRegular,
    });
  }

  const cooText = data.cooName || "—";
  const cooWidth = fontBold.widthOfTextAtSize(cooText, 11);
  const cooX = page.getWidth() - 72 - cooWidth;
  page.drawText(cooText, {
    x: cooX,
    y: 120,
    size: 11,
    font: fontBold,
  });
  const cooRoleLabel = "(COO)";
  const cooRoleWidth = fontRegular.widthOfTextAtSize(cooRoleLabel, 10);
  page.drawText(cooRoleLabel, {
    x: cooX + (cooWidth - cooRoleWidth) / 2,
    y: 106,
    size: 10,
    font: fontRegular,
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}


export interface CompletionCertificateData {
  studentName: string;
  studentId: string;
  department?: string;
  college?: string;
  projectName: string;
  startDate: Date | null;
  endDate: Date | null;
  issueDate?: Date | null;
  achievementParagraph?: string;
  signatoryName?: string;
  signatoryTitle?: string;
}

function formatToDotDate(value: Date | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

/** Creates a completion certificate PDF using the approved STIC letterhead artwork. */
export async function generateCompletionCertificatePdf(data: CompletionCertificateData): Promise<Buffer> {
  const templateBytes = getPublicBuffer('templates/internship certificate format (1).pdf');
  const arialBytes = getPublicBuffer('fonts/arial.ttf');
  const arialBoldBytes = getPublicBuffer('fonts/arialbd.ttf');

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

  const studentName = data.studentName.trim() || 'Student';
  const projectName = data.projectName.trim() || 'PCB Designing and Fabrication, Embedded Systems';
  const startDate = formatToDotDate(data.startDate) || '07.08.2023';
  const endDate = formatToDotDate(data.endDate) || '27.10.2023';
  const issueDate = formatToDotDate(data.issueDate || new Date());

  // Draw Issue Date aligned after template's "DATE -" at (409..437, y=700)
  page.drawText(issueDate, {
    x: 444,
    y: 700,
    size: 12,
    font: fontRegular,
    color: rgb(0, 0, 0),
  });

  // Draw CIN directly below DATE
  page.drawText('CIN -', {
    x: 409,
    y: 678,
    size: 11,
    font: fontRegular,
    color: rgb(0, 0, 0),
  });
  page.drawText('U73100TN2020NPL137903', {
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

  // 1. Salutation
  drawStyledParagraph([
    { text: 'Dear ' },
    { text: studentName, bold: true },
  ]);

  // 2. Paragraph 1
  const incubateeTitle = projectName.toLowerCase().includes('incubatee')
    ? projectName
    : `(SSTIF) Incubatee – “${projectName}”`;

  drawStyledParagraph([
    { text: 'We are pleased to inform you that you have successfully completed your internship program for the “' },
    { text: incubateeTitle, bold: true },
    { text: ' project at Sri Sairam Techno Incubator Foundation ' },
    { text: '(SSTIF)', bold: true },
    { text: ' from ' },
    { text: `${startDate} to ${endDate}`, bold: true },
    { text: '. It was a pleasure to have you as a part of our team and witness your growth and development during your time here.' },
  ]);

  // 3. Paragraph 2
  const rawAchievement = data.achievementParagraph ||
    `During your internship, ${studentName} have gained valuable experience and contributed significantly to the project. Your enthusiasm, hard work, and dedication were truly appreciated by everyone in the team.`;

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

  // 4. Paragraph 3
  drawStyledParagraph([
    {
      text: 'We believe that your exposure to the latest techniques, production processes, and research activities has prepared you well for your future endeavours. We hope that the knowledge and skills you have acquired will be beneficial to you in your future academic pursuits and career.',
    },
  ]);

  // 5. Paragraph 4
  drawStyledParagraph([
    { text: 'We would like to present you with this certificate of completion, which recognizes your successful completion of the ' },
    { text: `“${projectName}”`, bold: true },
    { text: ' internship program. We hope that you will cherish this certificate as a testament to your hard work and dedication.' },
  ]);

  // 6. Paragraph 5
  drawStyledParagraph([{ text: 'Thank You,' }]);

  // Sign-off (name + title) is already pre-printed on the certificate template,
  // so we intentionally do not draw it here to avoid a duplicate signature.

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

