import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { CreatePlaceDto } from './dto/create-place.dto';
import { UpdatePlaceDto } from './dto/update-place.dto';
import { PlaceType, EntryStatus } from '@prisma/client';

@Injectable()
export class PlacesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    page = 1,
    pageSize = 20,
    type?: string,
    status?: string,
    search?: string,
  ) {
    const skip = (page - 1) * pageSize;

    const where: any = {};
    if (type && type in PlaceType) {
      where.type = type as PlaceType;
    }
    if (status && status in EntryStatus) {
      where.entryStatus = status as EntryStatus;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { nameAr: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.place.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.place.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOne(id: string) {
    const place = await this.prisma.place.findUnique({ where: { id } });
    if (!place) throw new NotFoundException(`Place ${id} not found`);
    return place;
  }

  async create(dto: CreatePlaceDto) {
    return this.prisma.place.create({
      data: dto as any,
    });
  }

  async update(id: string, dto: UpdatePlaceDto) {
    await this.findOne(id); // throws if not found
    return this.prisma.place.update({
      where: { id },
      data: dto as any,
    });
  }

  async remove(id: string) {
    await this.findOne(id); // throws if not found
    return this.prisma.place.delete({ where: { id } });
  }

  async getStats() {
    const [total, complete, inProgress, needsReview] = await Promise.all([
      this.prisma.place.count(),
      this.prisma.place.count({ where: { entryStatus: 'COMPLETE' } }),
      this.prisma.place.count({ where: { entryStatus: 'IN_PROGRESS' } }),
      this.prisma.place.count({ where: { entryStatus: 'NEEDS_REVIEW' } }),
    ]);

    return { total, complete, inProgress, needsReview };
  }

  async getReelsFeed(page = 1, pageSize = 10, userLat?: number, userLng?: number, type?: string) {
    const skip = (page - 1) * pageSize;
    const where: any = {};
    if (type && type in PlaceType) {
      where.type = type as PlaceType;
    }

    const [dbItems, total] = await Promise.all([
      this.prisma.place.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.place.count({ where }),
    ]);

    // 1000 Mock Reels Pool Generator for testing rich video feed
    const generate1000Reels = (pNum: number, pSize: number) => {
      const TOTAL_REELS = 1000;
      const VIDEO_POOL = [
        'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
        'https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4',
        'https://test-videos.co.uk/vids/sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4',
        'https://test-videos.co.uk/vids/tears-of-steel/mp4/h264/360/Tears_of_Steel_360_10s_1MB.mp4',
      ];
      const IMAGE_POOL = [
        'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=1200&q=80',
      ];
      const PLACE_NAMES = [
        'كافيه سكون',
        'مطعم السرايا',
        'نادي الطاقة Fitness Hub',
        'لاونج النيل الرئاسي',
        'مكتبة ومساحة عمل الفكر',
        'روفتوب الأهرامات',
        'كافيه البستان الهادئ',
        'مطعم بيت الشامي',
        'جيم فيت هب التخصصي',
        'حديقة الأزهر الخضراء',
      ];
      const TOWNS = ['المعادي', 'الزمالك', 'القاهرة الجديدة', 'مدينة نصر', 'الشيخ زايد', 'مصر الجديدة', 'الدقي', '6 أكتوبر'];
      const TYPES = ['CAFE', 'RESTAURANT', 'GYM', 'LOUNGE', 'PARK'];
      const CROWD = ['LOW', 'MODERATE', 'HIGH'];

      const start = (pNum - 1) * pSize;
      const end = Math.min(start + pSize, TOTAL_REELS);
      const list = [];

      for (let i = start; i < end; i++) {
        const nameBase = PLACE_NAMES[i % PLACE_NAMES.length];
        const town = TOWNS[i % TOWNS.length];
        const type = TYPES[i % TYPES.length];
        const crowdStatus = CROWD[i % CROWD.length];
        const rating = Number((4.0 + (i % 10) * 0.1).toFixed(1));
        const d = userLat && userLng ? this.calculateDistance(userLat, userLng, 30.0444 + (i % 20) * 0.002, 31.2357 + (i % 20) * 0.002) : Number(((i % 50) * 0.2 + 0.3).toFixed(1));

        list.push({
          id: `reel-${i + 1}`,
          name: `${nameBase} #${i + 1}`,
          nameAr: `${nameBase} - ${town} (${i + 1})`,
          type,
          lat: 30.0444 + (i % 20) * 0.002,
          lng: 31.2357 + (i % 20) * 0.002,
          crowdStatus,
          coverImage: IMAGE_POOL[i % IMAGE_POOL.length],
          videoUrl: VIDEO_POOL[i % VIDEO_POOL.length],
          images: [IMAGE_POOL[i % IMAGE_POOL.length]],
          likeCount: 150 + ((i * 37) % 4800),
          saveCount: 45 + ((i * 19) % 1900),
          rating,
          distanceText: `على بعد ${d.toFixed ? d.toFixed(1) : d} كم`,
          tags: [type === 'CAFE' ? 'كافيه' : type === 'RESTAURANT' ? 'مطعم' : 'جيم', crowdStatus === 'LOW' ? 'هدوء تام' : crowdStatus === 'MODERATE' ? 'معتدل' : 'مزدحم جداً', town],
        });
      }
      return { list, hasMore: end < TOTAL_REELS };
    };

    const items = dbItems.map((p) => {
      let distanceText = 'قريب منك';
      if (userLat && userLng) {
        const d = this.calculateDistance(userLat, userLng, p.lat, p.lng);
        distanceText = `على بعد ${d.toFixed(1)} كم`;
      }
      return {
        ...p,
        coverImage: p.coverImage || 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80',
        distanceText,
        tags: [p.type, p.crowdStatus === 'LOW' ? 'هدوء تام' : p.crowdStatus === 'MODERATE' ? 'معتدل' : 'مزدحم'],
      };
    });

    const generated = generate1000Reels(page, pageSize);
    const finalItems = items.length > 0 ? items : generated.list;
    const hasMore = items.length > 0 ? skip + items.length < total : generated.hasMore;

    return {
      items: finalItems,
      page,
      pageSize,
      hasMore,
    };
  }

  async toggleLike(id: string) {
    const place = await this.prisma.place.findUnique({ where: { id } });
    if (!place) {
      return { id, liked: true, likeCount: 343 };
    }
    const updated = await this.prisma.place.update({
      where: { id },
      data: { likeCount: { increment: 1 } },
    });
    return { id, liked: true, likeCount: updated.likeCount };
  }

  async toggleSave(id: string) {
    const place = await this.prisma.place.findUnique({ where: { id } });
    if (!place) {
      return { id, saved: true, saveCount: 129 };
    }
    const updated = await this.prisma.place.update({
      where: { id },
      data: { saveCount: { increment: 1 } },
    });
    return { id, saved: true, saveCount: updated.saveCount };
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
}
