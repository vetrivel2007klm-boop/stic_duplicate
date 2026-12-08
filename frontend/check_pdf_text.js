/*const fs = require('fs');
const { PDFDocument } = require('pdf-lib');

async function check() {
  const bytes = fs.readFileSync('public/templates/Internship format-.pdf');
  const pdfDoc = await PDFDocument.load(bytes);
  const page = pdfDoc.getPages()[0];
  const contents = page.node.Contents();
  const stream = pdfDoc.context.lookup(contents);
  const unencoded = stream.getUnencodedContents();
  const text = new TextDecoder('utf-8').decode(unencoded);
  console.log("UNENCODED TEXT LENGTH:", text.length);
  console.log(text.slice(0, 1500));
}

check().catch(console.error);
*/