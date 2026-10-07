import { projectToBox } from '../projection'

const BOX = { left: 0, right: 100, top: 0, bottom: 200 }

describe('projectToBox', () => {
  it('maps west→left, east→right, north→top, south→bottom', () => {
    const project = projectToBox(
      [
        { lat: 30.1, lng: 31.2 }, // north-west
        { lat: 30.0, lng: 31.4 }, // south-east
      ],
      BOX,
    )
    expect(project({ lat: 30.1, lng: 31.2 })).toEqual({ x: 0, y: 0 })
    expect(project({ lat: 30.0, lng: 31.4 })).toEqual({ x: 100, y: 200 })
    const mid = project({ lat: 30.05, lng: 31.3 })
    expect(mid.x).toBeCloseTo(50)
    expect(mid.y).toBeCloseTo(100)
  })

  it('centres a single point instead of dividing by zero', () => {
    expect(projectToBox([{ lat: 30, lng: 31 }], BOX)({ lat: 30, lng: 31 })).toEqual({ x: 50, y: 100 })
  })
})
