/*const fs = require('fs');
const { PDFDocument } = require('pdf-lib');

async function check() {
  const bytes = fs.readFileSync('public/templates/Internship format-.pdf');
  const pdfDoc = await PDFDocument.load(bytes);
  const form = pdfDoc.getForm();
  const fields = form.getFields();
  console.log("FIELDS COUNT:", fields.length);
  fields.forEach(field => {
    console.log(`- ${field.getName()} [${field.constructor.name}]`);
  });
}

check().catch(console.error);
'''
*/
