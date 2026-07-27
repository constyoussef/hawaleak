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

    // Mock fallback reels for rich visual experience if DB items are fewer than requested
    const fallbackReels = [
      {
        id: 'reel-1',
        name: 'كافيه سكون',
        nameAr: 'كافيه سكون',
        type: 'CAFE',
        lat: 30.0444,
        lng: 31.2357,
        crowdStatus: 'LOW',
        coverImage: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80',
        videoUrl: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
        images: ['https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80'],
        likeCount: 342,
        saveCount: 128,
        rating: 4.9,
        distanceText: 'على بعد 1.2 كم',
        tags: ['هدوء تام', 'كافيه', 'جلسات خارجية'],
      },
      {
        id: 'reel-2',
        name: 'مطعم السرايا',
        nameAr: 'مطعم السرايا',
        type: 'RESTAURANT',
        lat: 30.0500,
        lng: 31.2400,
        crowdStatus: 'MODERATE',
        coverImage: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
        videoUrl: 'https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4',
        images: ['https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80'],
        likeCount: 512,
        saveCount: 230,
        rating: 4.8,
        distanceText: 'على بعد 2.5 كم',
        tags: ['مزدحم جزئياً', 'مطعم', 'عائلات'],
      },
      {
        id: 'reel-3',
        name: 'نادي الطاقة Fitness Hub',
        nameAr: 'نادي الطاقة',
        type: 'GYM',
        lat: 30.0600,
        lng: 31.2500,
        crowdStatus: 'HIGH',
        coverImage: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80',
        videoUrl: 'https://test-videos.co.uk/vids/sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4',
        images: ['https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80'],
        likeCount: 890,
        saveCount: 410,
        rating: 4.7,
        distanceText: 'على بعد 3.8 كم',
        tags: ['مزدحم', 'جيم', 'تدريب شخصي'],
      },
    ];

    const items = dbItems.map((p) => {
      let distanceText = 'قريب منك';
      if (userLat && userLng) {
        const d = this.calculateDistance(userLat, userLng, p.lat, p.lng);
        distanceText = `على بعد ${d.toFixed(1)} كم`;
      }
      return {
        ...p,
        coverImage: p.coverImage || fallbackReels[0].coverImage,
        distanceText,
        tags: [p.type, p.crowdStatus === 'LOW' ? 'هدوء تام' : p.crowdStatus === 'MODERATE' ? 'معتدل' : 'مزدحم'],
      };
    });

    const finalItems = items.length > 0 ? items : fallbackReels;

    return {
      items: finalItems,
      page,
      pageSize,
      hasMore: page * pageSize < (total || fallbackReels.length),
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
