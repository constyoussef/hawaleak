import {
  CLAIM_DISTANCE_WARN_M,
  claimDistances,
  claimWarnings,
  readExifGps,
} from './claim-evidence'

const PLACE = { lat: 30.0, lng: 31.0 }
/** About 111.2 m per 0.001 degree of latitude. */
const north = (m: number) => PLACE.lat + m / 111_195

/** A tiny JPEG whose EXIF holds only a GPS position, built byte by byte. */
function jpegWithGps(lat: number, lng: number): Buffer {
  const dms = (v: number) => {
    const a = Math.abs(v)
    const d = Math.floor(a)
    const m = Math.floor((a - d) * 60)
    const s = (a - d - m / 60) * 3600
    return [d, m, Math.round(s * 1000)] as const
  }
  const tiff = Buffer.alloc(128)
  tiff.write('II', 0, 'ascii')
  tiff.writeUInt16LE(42, 2)
  tiff.writeUInt32LE(8, 4)
  // IFD0: one entry, the pointer to the GPS IFD.
  tiff.writeUInt16LE(1, 8)
  tiff.writeUInt16LE(0x8825, 10)
  tiff.writeUInt16LE(4, 12)
  tiff.writeUInt32LE(1, 14)
  tiff.writeUInt32LE(26, 18)
  tiff.writeUInt32LE(0, 22)
  // GPS IFD at 26: LatRef, Lat, LngRef, Lng; the rationals live at 80 and 104.
  tiff.writeUInt16LE(4, 26)
  const entry = (i: number, tag: number, type: number, count: number, value: () => void) => {
    const o = 28 + i * 12
    tiff.writeUInt16LE(tag, o)
    tiff.writeUInt16LE(type, o + 2)
    tiff.writeUInt32LE(count, o + 4)
    value.call(null)
    return o + 8
  }
  const ref = (i: number, tag: number, letter: string) => {
    const o = entry(i, tag, 2, 2, () => undefined)
    tiff.write(letter, o, 'ascii')
  }
  const rationals = (i: number, tag: number, at: number, v: number) => {
    const o = entry(i, tag, 5, 3, () => undefined)
    tiff.writeUInt32LE(at, o)
    const [d, m, s1000] = dms(v)
    tiff.writeUInt32LE(d, at)
    tiff.writeUInt32LE(1, at + 4)
    tiff.writeUInt32LE(m, at + 8)
    tiff.writeUInt32LE(1, at + 12)
    tiff.writeUInt32LE(s1000, at + 16)
    tiff.writeUInt32LE(1000, at + 20)
  }
  ref(0, 0x0001, lat >= 0 ? 'N' : 'S')
  rationals(1, 0x0002, 80, lat)
  ref(2, 0x0003, lng >= 0 ? 'E' : 'W')
  rationals(3, 0x0004, 104, lng)
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff])
  const app1 = Buffer.alloc(4)
  app1.writeUInt16BE(0xffe1, 0)
  app1.writeUInt16BE(body.length + 2, 2)
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app1, body, Buffer.from([0xff, 0xd9])])
}

describe('claimDistances', () => {
  it('measures each point to the branch and the points to each other, in whole metres', () => {
    const d = claimDistances(
      { photoLat: north(50), photoLng: PLACE.lng, exifLat: north(-30), exifLng: PLACE.lng },
      PLACE,
    )
    expect(d.gpsM).toBeGreaterThanOrEqual(49)
    expect(d.gpsM).toBeLessThanOrEqual(51)
    expect(d.exifM).toBeGreaterThanOrEqual(29)
    expect(d.exifM).toBeLessThanOrEqual(31)
    expect(d.disagreeM).toBeGreaterThanOrEqual(79)
    expect(d.disagreeM).toBeLessThanOrEqual(81)
    for (const v of Object.values(d)) expect(Number.isInteger(v)).toBe(true)
  })

  it('is 0 at the branch itself', () => {
    expect(claimDistances({ photoLat: 30, photoLng: 31, exifLat: 30, exifLng: 31 }, PLACE)).toEqual({
      gpsM: 0,
      exifM: 0,
      disagreeM: 0,
    })
  })

  it('gives null for what is missing', () => {
    expect(claimDistances({ photoLat: 30, photoLng: 31 }, PLACE)).toEqual({
      gpsM: 0,
      exifM: null,
      disagreeM: null,
    })
    expect(claimDistances({ exifLat: 30, exifLng: null }, PLACE)).toEqual({
      gpsM: null,
      exifM: null,
      disagreeM: null,
    })
  })
})

describe('claimWarnings', () => {
  const d = (gpsM: number | null, exifM: number | null, disagreeM: number | null) => ({ gpsM, exifM, disagreeM })

  it('uses 150 m, and only strictly over warns', () => {
    expect(CLAIM_DISTANCE_WARN_M).toBe(150)
    expect(claimWarnings(d(150, 150, 150))).toEqual([])
    expect(claimWarnings(d(151, 150, 150))).toEqual(['gps-far'])
    expect(claimWarnings(d(150, 151, 150))).toEqual(['exif-far'])
    expect(claimWarnings(d(150, 150, 151))).toEqual(['disagree'])
  })

  it('warns exif-missing when there is no EXIF position, and never exif-far then', () => {
    expect(claimWarnings(d(10, null, null))).toEqual(['exif-missing'])
  })

  it('reports every warning that applies', () => {
    expect(claimWarnings(d(500, 900, 1200))).toEqual(['gps-far', 'exif-far', 'disagree'])
  })

  it('is quiet when everything is close', () => {
    expect(claimWarnings(d(10, 20, 15))).toEqual([])
  })
})

describe('readExifGps', () => {
  it('reads the position from a JPEG with GPS EXIF', async () => {
    const got = await readExifGps(jpegWithGps(30.0444, 31.2357))
    expect(got).not.toBeNull()
    expect(got!.lat).toBeCloseTo(30.0444, 4)
    expect(got!.lng).toBeCloseTo(31.2357, 4)
  })

  it('reads southern and western positions as negative', async () => {
    const got = await readExifGps(jpegWithGps(-33.8688, -70.6693))
    expect(got!.lat).toBeCloseTo(-33.8688, 4)
    expect(got!.lng).toBeCloseTo(-70.6693, 4)
  })

  it('returns null for a JPEG with no EXIF', async () => {
    await expect(readExifGps(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))).resolves.toBeNull()
  })

  it('returns null, without throwing, for garbage, empty and truncated input', async () => {
    await expect(readExifGps(Buffer.from('not an image at all'))).resolves.toBeNull()
    await expect(readExifGps(Buffer.alloc(0))).resolves.toBeNull()
    await expect(readExifGps(jpegWithGps(30, 31).subarray(0, 40))).resolves.toBeNull()
  })
})
