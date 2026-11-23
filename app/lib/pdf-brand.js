/** Draw the Tracevia T as vector shapes, keeping it sharp at any print size. */
export function drawPdfBrandMark(pdf,x,y,size){
 pdf.setFillColor(216,203,179);pdf.roundedRect(x,y,size,size,size*.25,size*.25,"F");
 pdf.setFillColor(30,30,28);
 pdf.rect(x+size*.2,y+size*.25,size*.6,size*.15,"F");
 pdf.rect(x+size*.425,y+size*.4,size*.15,size*.35,"F");
 pdf.setFillColor(190,152,113);pdf.rect(x+size*.7,y+size*.575,size*.1,size*.175,"F");
}
