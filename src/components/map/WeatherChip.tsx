'use client';

import React, { useEffect, useState } from 'react';
import { Sun, Cloud, CloudRain, CloudLightning, CloudDrizzle } from 'lucide-react';
import { APP_CONFIG } from '@/lib/config';

export interface WeatherInfo {
  tempC: number;
  label: string;
  code: number;
  isRaining: boolean;
}

interface WeatherChipProps {
  onWeatherChange?: (info: WeatherInfo) => void;
}

function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code >= 45 && code <= 48) return 'Hazy';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95) return 'Storm';
  return 'Cloudy';
}

function WeatherIcon({ code }: { code: number }) {
  if (code === 0) return <Sun className="w-3.5 h-3.5 text-amber-500" aria-hidden />;
  if (code >= 95) return <CloudLightning className="w-3.5 h-3.5 text-amber-600" aria-hidden />;
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className="w-3.5 h-3.5 text-sky-600" aria-hidden />;
  }
  if (code >= 51 && code <= 57) {
    return <CloudDrizzle className="w-3.5 h-3.5 text-sky-500" aria-hidden />;
  }
  return <Cloud className="w-3.5 h-3.5 text-transit-secondary" aria-hidden />;
}

export function WeatherChip({ onWeatherChange }: WeatherChipProps) {
  const [weather, setWeather] = useState<WeatherInfo | null>(null);

  useEffect(() => {
    let active = true;
    const [lon, lat] = APP_CONFIG.defaultCenter;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=Asia%2FManila`;

    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.current) return;
        const temp = data.current.temperature_2m;
        const code = data.current.weather_code;
        if (typeof temp === 'number' && typeof code === 'number') {
          const info: WeatherInfo = {
            tempC: Math.round(temp),
            code,
            label: describeWmoCode(code),
            isRaining: code >= 51,
          };
          setWeather(info);
          onWeatherChange?.(info);
        }
      })
      .catch(() => {
        // Silently stay hidden when offline
      });

    return () => {
      active = false;
    };
  }, [onWeatherChange]);

  if (!weather) return null;

  return (
    <div
      title={`Current Iligan City weather: ${weather.tempC}°C, ${weather.label}`}
      className="glass-panel flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/72 backdrop-blur-2xl backdrop-saturate-[180%] shadow-[0_6px_20px_rgba(0,0,0,0.1)] border border-black/[0.12] ring-1 ring-inset ring-white/75 text-xs font-medium text-transit-text select-none"
    >
      <WeatherIcon code={weather.code} />
      <span className="font-mono tabular-nums font-semibold">
        {weather.tempC}°C
      </span>
      <span className="hidden sm:inline text-transit-secondary">
        · {weather.label}
      </span>
    </div>
  );
}
