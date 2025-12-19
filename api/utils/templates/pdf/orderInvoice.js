const PDFDocument = require("pdfkit");
const path = require("path");
const { generateInvoiceNumber } = require("../../commonFunc");
async function generateInvoiceBuffer(order, items, charges, paymentInfo) {
  const invoiceNo = generateInvoiceNumber(order.id);

  const doc = new PDFDocument({ margin: 40, size: [700, 842] });
  const stream = doc.pipe(require("stream").PassThrough());
  const fontPath = path.join(
    __dirname,
    "../../../../public/fonts/Noto_Sans/static/NotoSans-Bold.ttf"
  );
  doc.font(fontPath);
  const logoPath = path.join(
    __dirname,
    "../../../../public/assets/launcher_icon.png"
  );
  doc.image(logoPath, 40, 20, { width: 80 }); // adjust size as needed
  doc.moveDown(5); // spacing after logo
  // ======================
  // HEADER
  // ======================
  doc.fontSize(20).text("", { align: "center" }).moveDown(1);
  // ======================
  // SELLER DETAILS
  // ======================
  const seller = order.seller;
  doc.fontSize(12).text("Sold By:");
  doc.text(seller.name);
  doc.text(`Address: ${seller.address}`);
  doc.moveDown(1);
  // ======================
  // INVOICE META DATA
  // ======================
  doc.text(`Invoice No: ${invoiceNo}`);
  doc.text(`Invoice Date: ${new Date().toLocaleDateString()}`);
  doc.text(`Date Of Order: ${new Date(order.createdAt).toLocaleDateString()}`);
  doc.moveDown(1);
  // ======================
  // BILLING ADDRESS
  // ======================
  const a = order.address;
  doc.text("Billing Address:", { underline: true });
  doc.text(`${a.contactName}`);
  doc.text(a.line1);
  if (a.line2) doc.text(a.line2);
  doc.text(`${a.city}, ${a.state} ${a.postalCode}`);
  doc.text(a.country);
  doc.moveDown(1.5);
  // ======================
  // TABLE HEADER
  // ======================
  doc.fontSize(12).text("Item", 40, doc.y, { continued: true });
  doc.text("Qty", 150, doc.y, { continued: true });
  doc.text("Unit Price ₹", 190, doc.y, { continued: true });
  doc.text("HSN", 230, doc.y, { continued: true });
  doc.text("Discount ₹", 270, doc.y, { continued: true });
  doc.text("Taxes ₹", 310, doc.y, { continued: true });
  doc.text("Total ₹", 350, doc.y);
  doc.moveDown(0.5);
  doc.moveTo(40, doc.y).lineTo(665, doc.y).stroke();
  doc.moveDown(0.6);
  // ======================
  // TABLE ROWS (DYNAMIC)
  // ======================
items.forEach((item) => {
  const title = item.productInfo.title;
  const quantity = Number(item.quantity);;
  const price = Number(item.unitPrice);
  const discount = String(parseFloat(item.discount) || "0");
  const tax = Number(item.tax);
  const hsn = String(item.hsn || "0");

  const subtotal = price * quantity;  // ok
  const taxAmount = subtotal * tax;
  const total = (subtotal + taxAmount).toFixed(2);  // ok

  const startY = doc.y;

  // ---- TITLE column (wraps cleanly inside cell) ----
  doc.text(title, 40, startY, {
    width: 140,     // **FINAL FIXED WIDTH**
    continued: false,
  });

  const wrappedHeight = doc.y - startY;
  const rowY = startY;

  // ---- OTHER columns (perfect alignment) ----
  doc.text(quantity, 200, rowY, { width: 40 });
  doc.text(price, 270, rowY, { width: 40 });
  doc.text(hsn, 360, rowY, { width: 40 });
  doc.text(discount, 430, rowY, { width: 50 });
  doc.text(tax, 530, rowY, { width: 50 });
  doc.text(total, 600, rowY, { width: 60 });

  // Move Y below largest wrapped height
  doc.y = startY + wrappedHeight + 8;
});


  doc.moveDown(1);
  doc.x = 40;
  // ======================
  // CHARGES (DYNAMIC)
  // ======================
  const c = charges;
  if (c.convenienceFee)
    doc.text(`Convenience Charges: ₹ ${c.convenienceFee.toFixed(2)}`);
  if (c.convenienceGST)
    doc.text(`GST@5% on Convenience Charges: ₹ ${c.convenienceGST.toFixed(2)}`);
  if (c.platformFee)
    doc.text(`Platform Charges: ₹ ${c.platformFee.toFixed(2)}`);
  if (c.platformGST)
    doc.text(`GST@5% on Platform Charges: ₹ ${c.platformGST.toFixed(2)}`);
  if (c.shipping) doc.text(`Shipping Charges: ₹ ${c.shipping.toFixed(2)}`);
  if (c.shippingGST)
    doc.text(`GST@18% on Shipping: ₹ ${c.shippingGST.toFixed(2)}`);
  doc.moveDown(1);
  // ======================
  // GRAND TOTAL
  // ======================
  doc.fontSize(14).text(`Total: ₹ ${order.total}`, { align: "right" });
  doc.moveDown(2);
  // ======================
  // PAYMENT DETAILS
  // ======================
  doc.fontSize(12).text("Payment Details", { underline: true });
  doc.text(`Payment Method: upi`);
  doc.text(`Transaction ID: ${paymentInfo.providerPaymentId}`);
  doc.text(`Payment Date: ${new Date().toLocaleDateString()}`);
  doc.moveDown(2);
  // ======================
  // SIGNATURE
  // ======================
  doc.text("Signature: Scanned");
  doc.text("Authorised Signatory");
  doc.end();
  // Convert PDF stream to buffer
  // const buffer = await getStream(stream);
  const chunks = [];
  return await new Promise((resolve, reject) => {
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end", () => {
      resolve({ buffer: Buffer.concat(chunks), invoiceNo });
    });
    stream.on("error", reject);
  });
}
module.exports = generateInvoiceBuffer;