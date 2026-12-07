import fs from 'fs';
import path from 'path';
import {
  validateRoutesDirectory,
  formatValidationMarkdown,
} from '../src/lib/route-validator';

const ROUTES_DIR = path.resolve(process.cwd(), 'Jeepney Routes (GeoJSON)');
const REPORT_DIR = path.resolve(process.cwd(), 'reports');
const REPORT_FILE = path.join(REPORT_DIR, 'route-validation.md');

function runValidation() {
  console.log('='.repeat(100));
  console.log(' JEEPTIFY ROUTE VALIDATION REPORT');
  console.log(` Target Directory: ${ROUTES_DIR}`);
  console.log('='.repeat(100));

  if (!fs.existsSync(ROUTES_DIR)) {
    console.error(`ERROR: Directory not found: ${ROUTES_DIR}`);
    process.exit(1);
  }

  const summary = validateRoutesDirectory(ROUTES_DIR);

  console.log('');
  console.log(
    'File'.padEnd(36) +
      'Code'.padEnd(7) +
      'Name'.padEnd(28) +
      'Points'.padStart(8) +
      'Length'.padStart(10) +
      'Status'.padStart(10) +
      '  Reason'
  );
  console.log('-'.repeat(120));

  for (const r of summary.reports) {
    const fileCol = r.filename.slice(0, 34).padEnd(36);
    const codeCol = (r.code ?? '-').padEnd(7);
    const nameCol = (r.name ? r.name.slice(0, 26) : '-').padEnd(28);
    const ptsCol = String(r.pointCount).padStart(8);
    const lenCol = `${r.lengthKm.toFixed(2)} km`.padStart(10);
    const statusCol = r.status.padStart(10);
    const reasonCol = r.reasons.length > 0 ? r.reasons.join('; ') : 'None';

    console.log(
      `${fileCol}${codeCol}${nameCol}${ptsCol}${lenCol}${statusCol}  ${reasonCol}`
    );

    if (r.nonLineFeatures.length > 0) {
      console.log(
        `  -> Ignored non-line features (landmarks): ${r.nonLineFeatures.join(', ')}`
      );
    }
  }

  if (summary.duplicates.length > 0) {
    console.log('\n[!] DUPLICATE ROUTE CODES DETECTED:');
    for (const dup of summary.duplicates) {
      console.log(`  Code "${dup.code}" duplicated in: ${dup.files.join(', ')}`);
    }
  }

  // Write markdown report to reports/route-validation.md
  if (!fs.existsSync(REPORT_DIR)) {
    fs.mkdirSync(REPORT_DIR, { recursive: true });
  }
  fs.writeFileSync(REPORT_FILE, formatValidationMarkdown(summary), 'utf-8');

  console.log('\n' + '='.repeat(100));
  console.log(
    `Total Files: ${summary.totalFiles} | OK: ${summary.okCount} | WARNING: ${summary.warningCount} | ERROR (skipped): ${summary.errorCount}`
  );
  console.log(`Report written to: ${REPORT_FILE}`);
  console.log('='.repeat(100));

  if (summary.errorCount > 0) {
    console.warn(
      `\nNote: ${summary.errorCount} file(s) had errors and will be skipped during build.`
    );
  }

  // Only fail with non-zero exit if --strict flag is passed
  if (process.argv.includes('--strict') && summary.errorCount > 0) {
    process.exit(1);
  }
}

runValidation();
