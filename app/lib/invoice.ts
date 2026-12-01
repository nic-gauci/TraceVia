import { drawPdfBrandMark } from "./pdf-brand.js";
import { jsPDF } from "jspdf";
import { formatMoney } from "./money";
import { applyPdfTheme, PDF_COLOURS } from "./pdf-theme.js";

type PurchaseReceipt={
  planName:string;
  credits:number;
  amountCents:number|null;
  currency:string;
  status:string;
  purchasedAt:string;
  reference:string|null;
  organisationName:string;
  billingEmail:string;
};

function safeFilePart(value:string){
  return value.replace(/[^a-z0-9]+/gi,"-").replace(/^-|-$/g,"").slice(0,48)||"purchase";
}

export function buildPurchaseReceipt(invoice:PurchaseReceipt){
  const pdf=new jsPDF({unit:"mm",format:"a4"});
  applyPdfTheme(pdf);
  const pageWidth=pdf.internal.pageSize.getWidth();
  const ink=PDF_COLOURS.ink;
  const green=PDF_COLOURS.accent;
  const muted=PDF_COLOURS.muted;
  const purchased=new Date(invoice.purchasedAt);
  const receiptId=invoice.reference?.replace(/^(checkout|invoice):/,"")||`CC-${purchased.getTime()}`;
  const amount=invoice.amountCents===null?"Not recorded":formatMoney(invoice.amountCents,invoice.currency);

  pdf.setFillColor(...ink);
  pdf.rect(0,0,pageWidth,40,"F");
  pdf.setFillColor(...PDF_COLOURS.sand);
  pdf.rect(18,39,pageWidth-36,1,"F");
  pdf.setTextColor(255,255,255);
  pdf.setFont("Geist","bold");
  pdf.setFontSize(23);
  drawPdfBrandMark(pdf,18,7,15);
  pdf.text("Tracevia",38,18);
  pdf.setFont("Geist","normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...PDF_COLOURS.sand);
  pdf.text("Purchase receipt",18,29);
  pdf.setFontSize(8);
  pdf.text(`Receipt ${receiptId}`,pageWidth-18,20,{align:"right",maxWidth:85});
  pdf.text(purchased.toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"}),pageWidth-18,28,{align:"right"});

  pdf.setTextColor(...green);
  pdf.setFont("Geist","bold");
  pdf.setFontSize(8);
  pdf.text("BILLED TO",18,64);
  pdf.setTextColor(...ink);
  pdf.setFontSize(13);
  pdf.text(invoice.organisationName,18,72);
  pdf.setFont("Geist","normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...muted);
  pdf.text(invoice.billingEmail||"Billing email not recorded",18,79);

  pdf.setDrawColor(...PDF_COLOURS.line);
  pdf.setFillColor(...PDF_COLOURS.pale);
  pdf.roundedRect(18,94,pageWidth-36,42,3,3,"FD");
  const columns=[18,88,128,158];
  const labels=["PLAN","CREDITS","STATUS","AMOUNT"];
  const values=[invoice.planName,String(invoice.credits),invoice.status,amount];
  labels.forEach((label,index)=>{
    const x=columns[index]+(index===0?6:0);
    pdf.setFont("Geist","bold");
    pdf.setFontSize(7);
    pdf.setTextColor(...green);
    pdf.text(label,x,106);
    pdf.setFontSize(index===3?12:10);
    pdf.setTextColor(...ink);
    pdf.text(values[index],x,119,{maxWidth:index===0?58:38});
  });

  pdf.setFont("Geist","bold");
  pdf.setFontSize(8);
  pdf.setTextColor(...green);
  pdf.text("PAYMENT DETAILS",18,153);
  pdf.setFont("Geist","normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...muted);
  pdf.text("Purchase date",18,164);
  pdf.text("Payment reference",18,173);
  pdf.setTextColor(...ink);
  pdf.text(purchased.toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"}),62,164);
  const referenceLines=pdf.splitTextToSize(invoice.reference||receiptId,pageWidth-80);
  pdf.text(referenceLines,62,173);

  pdf.setDrawColor(...PDF_COLOURS.line);
  pdf.line(18,267,pageWidth-18,267);
  pdf.setFontSize(7.5);
  pdf.setTextColor(...muted);
  pdf.text("This receipt records a completed Tracevia purchase. It is not a tax invoice.",18,275);
  pdf.text("Tracevia - AML screening workspace",18,283);
  pdf.text("Page 1 of 1",pageWidth-18,283,{align:"right"});

  pdf.setProperties({title:`Tracevia receipt - ${invoice.planName}`,subject:"Tracevia purchase receipt",author:"Tracevia",keywords:"receipt, purchase, Tracevia"});
  return pdf;
}

export function downloadPurchaseReceipt(invoice:PurchaseReceipt){
  const reference=invoice.reference?.replace(/^(checkout|invoice):/, "") || `CC-${new Date(invoice.purchasedAt).getTime()}`;
  buildPurchaseReceipt(invoice).save(`Tracevia-receipt-${safeFilePart(reference)}.pdf`);
}
