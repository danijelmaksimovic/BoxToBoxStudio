/**
 * Stand-in for jsPDF's optional helpers html2canvas and canvg (not dompurify: the app sanitizes SVG with it).
 * BOX TO BOX draws PDFs from SVG with svg2pdf and never calls jsPDF's html() or addSvgAsImage(),
 * so about 360 kB stays out of the app and its offline cache.
 */
export default {}
