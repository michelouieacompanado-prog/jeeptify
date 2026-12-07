import fs from 'fs';
import path from 'path';
import { haversineDistanceMeters, calculateLineLengthKm } from './geo';
import {
  parseRouteFilename,
  parseRouteGeoJson,
  detectRetracedStretches,
  compareRouteCodes,
} from './routes-loader';
import { APP_CONFIG } from './config';
import { RouteValidationReport, ValidationStatus } from './types';

export interface ValidationSummary {
  targetDir: string;
  reports: RouteValidationReport[];
  totalFiles: number;
  okCount: number;
  warningCount: number;
  errorCount: number;
  duplicates: Array<{ code: string; files: string[] }>;
}

/**
 * Validates all files in a GeoJSON routes directory without modifying any files.
 */
export function validateRoutesDirectory(routesDir: string): ValidationSummary {
  const files = fs
    .readdirSync(routesDir)
    .filter((f) => !fs.statSync(path.join(routesDir, f)).isDirectory());

  const reports: RouteValidationReport[] = [];
  const codeFrequency: Record<string, string[]> = {};

  for (const filename of files) {
    const filePath = path.join(routesDir, filename);
    const parsedName = parseRouteFilename(filename);

    if (!parsedName) {
      reports.push({
        filename,
        code: null,
        name: null,
        validFilename: false,
        parsed: false,
        status: 'ERROR',
        pointCount: 0,
        lengthKm: 0,
        outsideBBox: false,
        longSegments: 0,
        gapWarnings: [],
        retraceStretches: [],
        nonLineFeatures: [],
        pointDensityPerKm: 0,
        duplicateCode: false,
        reasons: ['Missing code in filename; expected "(CODE) Name.geojson"'],
        errorMessage: 'Does not match filename convention: (CODE) Name.geojson',
      });
      continue;
    }

    const { code, name } = parsedName;
    if (!codeFrequency[code]) codeFrequency[code] = [];
    codeFrequency[code].push(filename);

    try {
      const rawContent = fs.readFileSync(filePath, 'utf-8');
      const result = parseRouteGeoJson(rawContent);

      if (!result.ok) {
        const isOutOfBounds = Boolean(
          result.error && result.error.includes('outside Iligan City bounds')
        );
        reports.push({
          filename,
          code,
          name,
          validFilename: true,
          parsed: false,
          status: 'ERROR',
          pointCount: result.coordinates.length,
          lengthKm: 0,
          outsideBBox: isOutOfBounds,
          longSegments: 0,
          gapWarnings: result.gapWarnings,
          retraceStretches: [],
          nonLineFeatures: result.nonLineFeatures,
          pointDensityPerKm: 0,
          duplicateCode: false,
          reasons: [result.error ?? 'Failed to parse GeoJSON'],
          errorMessage: result.error,
        });
        continue;
      }

      const coords = result.coordinates;
      const lengthKm = calculateLineLengthKm(coords);
      const pointCount = coords.length;
      const pointDensityPerKm =
        lengthKm > 0 ? Math.round(pointCount / lengthKm) : 0;

      let longSegments = 0;
      for (let i = 0; i < coords.length - 1; i++) {
        const segMeters = haversineDistanceMeters(coords[i], coords[i + 1]);
        if (segMeters > APP_CONFIG.maxSegmentLengthMeters) {
          longSegments++;
        }
      }

      const retraceStretches = detectRetracedStretches(coords);
      const reasons: string[] = [];

      for (const g of result.gapWarnings) {
        reasons.push(g);
      }
      if (retraceStretches.length > 0) {
        for (const r of retraceStretches) {
          reasons.push(
            `Retraces road ~${r.lengthMeters}m ([${r.start[0].toFixed(5)}, ${r.start[1].toFixed(5)}] -> [${r.end[0].toFixed(5)}, ${r.end[1].toFixed(5)}])`
          );
        }
      }
      if (lengthKm < APP_CONFIG.minRouteLengthKm) {
        reasons.push(
          `Very short route (${lengthKm.toFixed(2)} km < ${APP_CONFIG.minRouteLengthKm} km)`
        );
      }
      if (pointDensityPerKm > APP_CONFIG.maxPointDensityPerKm) {
        reasons.push(
          `High point density (${pointDensityPerKm} pts/km > ${APP_CONFIG.maxPointDensityPerKm} pts/km)`
        );
      }
      if (longSegments > 0) {
        reasons.push(
          `${longSegments} segment(s) > ${APP_CONFIG.maxSegmentLengthMeters}m`
        );
      }

      const status: ValidationStatus = reasons.length > 0 ? 'WARNING' : 'OK';

      reports.push({
        filename,
        code,
        name,
        validFilename: true,
        parsed: true,
        status,
        pointCount,
        lengthKm,
        outsideBBox: false,
        longSegments,
        gapWarnings: result.gapWarnings,
        retraceStretches,
        nonLineFeatures: result.nonLineFeatures,
        pointDensityPerKm,
        duplicateCode: false,
        reasons,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected file read error';
      reports.push({
        filename,
        code,
        name,
        validFilename: true,
        parsed: false,
        status: 'ERROR',
        pointCount: 0,
        lengthKm: 0,
        outsideBBox: false,
        longSegments: 0,
        gapWarnings: [],
        retraceStretches: [],
        nonLineFeatures: [],
        pointDensityPerKm: 0,
        duplicateCode: false,
        reasons: [msg],
        errorMessage: msg,
      });
    }
  }

  // Flag duplicate route codes
  const duplicates = Object.entries(codeFrequency)
    .filter(([, list]) => list.length > 1)
    .map(([code, list]) => ({ code, files: list }));

  const dupCodes = new Set(duplicates.map((d) => d.code));
  for (const r of reports) {
    if (r.code && dupCodes.has(r.code)) {
      r.duplicateCode = true;
      r.reasons.push(`Duplicate route code "${r.code}"`);
      if (r.status === 'OK') {
        r.status = 'WARNING';
      }
    }
  }

  // Sort naturally by code (errors without code at the end)
  reports.sort((a, b) => {
    if (a.code && b.code) return compareRouteCodes(a.code, b.code);
    if (a.code) return -1;
    if (b.code) return 1;
    return a.filename.localeCompare(b.filename);
  });

  const okCount = reports.filter((r) => r.status === 'OK').length;
  const warningCount = reports.filter((r) => r.status === 'WARNING').length;
  const errorCount = reports.filter((r) => r.status === 'ERROR').length;

  return {
    targetDir: routesDir,
    reports,
    totalFiles: files.length,
    okCount,
    warningCount,
    errorCount,
    duplicates,
  };
}

/**
 * Formats the validation summary as a Markdown report for reports/route-validation.md.
 */
export function formatValidationMarkdown(summary: ValidationSummary): string {
  const lines: string[] = [];
  lines.push('# Jeeptify Route Validation Report');
  lines.push('');
  lines.push(`- **Target Directory:** \`${summary.targetDir}\``);
  lines.push(`- **Total Files:** ${summary.totalFiles}`);
  lines.push(`- **OK:** ${summary.okCount} | **WARNING:** ${summary.warningCount} | **ERROR (skipped):** ${summary.errorCount}`);
  lines.push('');
  lines.push('| File | Code | Name | Points | Length (km) | Status | Reason |');
  lines.push('| --- | --- | --- | ---: | ---: | --- | --- |');

  for (const r of summary.reports) {
    const reasonText =
      r.reasons.length > 0 ? r.reasons.join('; ') : 'None';
    lines.push(
      `| ${r.filename} | ${r.code ?? '-'} | ${r.name ?? '-'} | ${r.pointCount} | ${r.lengthKm.toFixed(2)} | ${r.status} | ${reasonText} |`
    );
  }

  const withLandmarks = summary.reports.filter((r) => r.nonLineFeatures.length > 0);
  if (withLandmarks.length > 0) {
    lines.push('');
    lines.push('## Ignored Non-Line Features (Landmarks / Points)');
    lines.push('');
    for (const r of withLandmarks) {
      lines.push(`- **${r.filename}**: ${r.nonLineFeatures.join(', ')}`);
    }
  }

  if (summary.duplicates.length > 0) {
    lines.push('');
    lines.push('## Duplicate Route Codes');
    lines.push('');
    for (const d of summary.duplicates) {
      lines.push(`- **${d.code}**: ${d.files.join(', ')}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}
