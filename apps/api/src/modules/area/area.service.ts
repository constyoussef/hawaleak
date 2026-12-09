import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PlaceType } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { haversineKm } from '../places/geo';

/** The configured pilot area (centre + radius), without place counts. */
export interface AreaConfig {
  id: string;
  name: string;
  nameAr: string;
  lat: number;
  lng: number;
  radiusKm: number;
}

const DEFAULTS = {
  id: 'faqous',
  name: 'Faqous',
  nameAr: 'فاقوس',
  lat: 30.7283,
  lng: 31.797,
  radiusKm: 12,
};

@Injectable()
export class AreaService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  /** Area settings from env (PILOT_AREA_*), falling back to Faqous. */
  getConfig(): AreaConfig {
    const str = (key: string, fallback: string) => this.config.get<string>(key)?.trim() || fallback;
    const num = (key: string, fallback: number) => {
      const raw = this.config.get<string | number>(key);
      const n = raw === undefined || raw === '' ? NaN : Number(raw);
      return Number.isFinite(n) ? n : fallback;
    };
    return {
      id: str('PILOT_AREA_ID', DEFAULTS.id),
      name: str('PILOT_AREA_NAME', DEFAULTS.name),
      nameAr: str('PILOT_AREA_NAME_AR', DEFAULTS.nameAr),
      lat: num('PILOT_AREA_LAT', DEFAULTS.lat),
      lng: num('PILOT_AREA_LNG', DEFAULTS.lng),
      radiusKm: num('PILOT_AREA_RADIUS_KM', DEFAULTS.radiusKm),
    };
  }

  /**
   * The area plus how many places are inside it per category (`categories`,
   * by slug) and, for installed apps, per legacy type (`types`; places in
   * new categories have no type and are left out there).
   */
  async getArea() {
    const area = this.getConfig();
    // Pilot dataset is hundreds of places, so counting in memory is fine.
    const places = await this.prisma.place.findMany({
      select: { type: true, lat: true, lng: true, category: { select: { slug: true } } },
    });
    const typeCounts = new Map<PlaceType, number>();
    const categoryCounts = new Map<string, number>();
    for (const p of places) {
      if (haversineKm(area.lat, area.lng, p.lat, p.lng) > area.radiusKm) continue;
      if (p.type) typeCounts.set(p.type, (typeCounts.get(p.type) ?? 0) + 1);
      categoryCounts.set(p.category.slug, (categoryCounts.get(p.category.slug) ?? 0) + 1);
    }
    const types = [...typeCounts].map(([type, count]) => ({ type, count })).sort((a, b) => a.type.localeCompare(b.type));
    const categories = [...categoryCounts]
      .map(([slug, count]) => ({ slug, count }))
      .sort((a, b) => a.slug.localeCompare(b.slug));
    return { ...area, types, categories };
  }
}
