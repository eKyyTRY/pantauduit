import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOTS = ["src/app", "src/components"];
const EXTENSIONS = new Set([".ts", ".tsx", ".css"]);
const violations = [];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full);
    } else if ([...EXTENSIONS].some((ext) => full.endsWith(ext))) {
      checkFile(full);
    }
  }
}

function checkFile(file) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    const matchPx = line.match(/text-\[(\d+(?:\.\d+)?)px\]/);
    if (matchPx && Number(matchPx[1]) < 12) {
      violations.push({ file, line: index + 1, rule: matchPx[0], reason: "di bawah 12 px" });
    }
    const matchRem = line.match(/text-\[(\d*\.?\d+)rem\]/);
    if (matchRem && Number(matchRem[1]) < 0.75) {
      violations.push({ file, line: index + 1, rule: matchRem[0], reason: "di bawah 0.75rem (12 px)" });
    }
    const cssPx = line.match(/font-size:\s*(\d+(?:\.\d+)?)px/);
    if (cssPx && Number(cssPx[1]) < 12) {
      violations.push({ file, line: index + 1, rule: cssPx[0], reason: "di bawah 12 px" });
    }
    const cssRem = line.match(/font-size:\s*(\d*\.?\d+)rem/);
    if (cssRem && Number(cssRem[1]) < 0.75) {
      violations.push({ file, line: index + 1, rule: cssRem[0], reason: "di bawah 0.75rem (12 px)" });
    }
    const inlinePx = line.match(/fontSize:\s*(\d+(?:\.\d+)?)\b/);
    if (inlinePx && Number(inlinePx[1]) < 12) {
      violations.push({ file, line: index + 1, rule: inlinePx[0], reason: "di bawah 12 px" });
    }
  });
}

for (const root of ROOTS) walk(root);

if (violations.length === 0) {
  console.log("Tipografi aman: tidak ada ukuran font di bawah 12 px di src/app dan src/components.");
  process.exit(0);
}

for (const item of violations) {
  console.error(`${relative(process.cwd(), item.file)}:${item.line} ${item.rule} (${item.reason})`);
}
console.error(`\n${violations.length} pelanggaran ukuran font minimum 12 px.`);
process.exit(1);
