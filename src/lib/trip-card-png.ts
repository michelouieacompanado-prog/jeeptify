import { TripResult } from './find-rides';
import { estimateTripEta } from './eta';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Generates and downloads a crisp, offline PNG trip summary card for phone gallery or Messenger.
 */
export function downloadTripCardPng(
  trip: TripResult,
  originLabel: string | null,
  destinationLabel: string | null
): void {
  if (typeof document === 'undefined') return;

  const eta = estimateTripEta(
    trip.totalRideKm,
    trip.totalWalkMeters,
    trip.legs.length
  );

  const scale = 2; // HiDPI / Retina crispness
  const width = 420;
  const stepLinesCount = trip.legs.length * 2 + 1;
  const height = 275 + stepLinesCount * 30;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  // Soft warm canvas background
  ctx.fillStyle = '#F3F1EC';
  ctx.fillRect(0, 0, width, height);

  // Inner white rounded card
  drawRoundedRect(ctx, 16, 16, width - 32, height - 32, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Header brand
  ctx.fillStyle = '#007AFF';
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('JEEPTIFY · ILIGAN CITY', 36, 48);

  // Origin -> Destination
  const titleText = `${originLabel ?? 'Origin'} → ${destinationLabel ?? 'Destination'}`;
  ctx.fillStyle = '#1C1C1E';
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    titleText.length > 38 ? `${titleText.slice(0, 37)}…` : titleText,
    36,
    76
  );

  // Route badges row
  let bx = 36;
  const by = 92;
  trip.legs.forEach((leg, idx) => {
    if (idx > 0) {
      ctx.fillStyle = '#8E8E93';
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('→', bx, by + 17);
      bx += 18;
    }
    const bw = Math.max(36, leg.routeCode.length * 10 + 16);
    drawRoundedRect(ctx, bx, by, bw, 24, 6);
    ctx.fillStyle = leg.routeColor;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 12px monospace';
    ctx.fillText(leg.routeCode, bx + 8, by + 16);
    bx += bw + 8;
  });

  // Summary strip (Fare + ETA + Ride km)
  drawRoundedRect(ctx, 36, 130, width - 72, 46, 10);
  ctx.fillStyle = '#F7F7F9';
  ctx.fill();
  ctx.fillStyle = '#1C1C1E';
  ctx.font = '700 16px monospace';
  const fareStr =
    trip.totalFare !== null ? `₱${trip.totalFare.toFixed(2)}` : 'Fare N/A';
  ctx.fillText(fareStr, 48, 158);

  ctx.fillStyle = '#545459';
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    `${eta.label}  ·  ~${trip.totalRideKm.toFixed(1)} km  ·  walk ${trip.totalWalkMeters} m`,
    132,
    157
  );

  // Step-by-step list
  let sy = 204;
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillStyle = '#545459';
  ctx.fillText('STEPS', 36, sy - 10);

  trip.legs.forEach((leg, idx) => {
    const walkText =
      idx === 0
        ? `Walk ${leg.walkBeforeMeters} m to board ${leg.routeCode}`
        : `Walk ${leg.walkBeforeMeters} m to transfer to ${leg.routeCode}`;
    ctx.fillStyle = '#545459';
    ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(`• ${walkText}`, 36, sy + 6);
    sy += 26;

    const legFare = leg.fare !== null ? `₱${leg.fare}` : 'N/A';
    const rideLine = `Board ${leg.routeCode} (${leg.routeName}) · ~${leg.rideKm.toFixed(1)} km · ${legFare}`;
    ctx.fillStyle = '#1C1C1E';
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(
      rideLine.length > 52 ? `${rideLine.slice(0, 51)}…` : rideLine,
      46,
      sy + 4
    );
    sy += 30;
  });

  ctx.fillStyle = '#545459';
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    `• Walk ${trip.walkAfterLastMeters} m to ${destinationLabel ?? 'destination'}`,
    36,
    sy + 6
  );

  // Footer note
  ctx.fillStyle = '#8E8E93';
  ctx.font = '400 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    'Estimated fare only. Driver fare and valid ID decide final amount.',
    36,
    height - 32
  );

  const link = document.createElement('a');
  const slug = trip.legs.map((l) => l.routeCode).join('-');
  link.download = `jeeptify-trip-${slug}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
