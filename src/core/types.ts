/** A control point of the vase profile, in design (fired-size) millimetres. */
export interface ControlPoint {
  /** Height above the bed, mm. */
  z: number
  /** Radius from the vase axis, mm. */
  r: number
  /** NURBS weight (1 = ordinary B-spline). Higher pulls the curve towards the point. */
  w: number
}

export type TextureType = 'none' | 'waves' | 'verticalWaves' | 'bubbles' | 'alternative' | 'image'

/** A greyscale picture for the Image texture. */
export interface TextureImage {
  name: string
  w: number
  h: number
  /** Base64 of w × h bytes, row by row from the top; 0 = black, 255 = white. */
  data: string
}

export type ImageFit = 'wrap' | 'tile'

export interface TextureSettings {
  type: TextureType
  /** Peak radial offset, mm. */
  amplitude: number
  /** Waves / cells around the circumference (integer so the pattern closes). */
  count: number
  /** Vertical waves / Alternative: the pattern flips every N layers. */
  everyNLayers: number
  /** Vertical waves / Alternative: shift the start of the pattern by this many layers. */
  startOffset: number
  /** Bubbles: size of one bubble cell around and up, mm (fired size). */
  bubbleWidth: number
  bubbleHeight: number
  /** Image texture. */
  image: TextureImage | null
  /** wrap: the picture stretches once around and over the height; tile: tiles of a fixed size in mm. */
  imageFit: ImageFit
  /** Picture size, %: of the vase (wrap) or of 100 mm wide (tile). */
  imageScale: number
  /** Picture position around / up the vase, %. */
  imageX: number
  imageY: number
  imageRepeatX: boolean
  imageRepeatY: boolean
  /** Swap black and white (white pushes out). */
  imageInvert: boolean
  /** Z gradient, applies to every texture: 0 = uniform, 100 = fades to nothing away from the peak. */
  gradientStrength: number
  /** Z gradient: height of full strength, % (0 bottom, 50 middle, 100 top). */
  gradientPeak: number
  /** Points and planes that grow or fade the texture near them. */
  attractors: Attractor[]
  /** Texture strength away from every grow attractor, % (0 = only near them). */
  attractorOutside: number
}

export type AttractorKind = 'point' | 'plane'
export type AttractorEffect = 'grow' | 'fade'

/**
 * A texture attractor, placed in the Profile view (the vertical plane through the axis at `angle`).
 * Lengths are design (fired) mm; x is the signed distance from the axis (negative = left side of the view).
 */
export interface Attractor {
  id: string
  kind: AttractorKind
  x: number
  z: number
  /** Plane: second point of the line drawn in the Profile view; the plane runs perpendicular to the view. */
  x2: number
  z2: number
  /** Rotation about the vase axis, degrees (0 = the Profile view's plane, on +X). */
  angle: number
  /** Influence distance, mm. */
  radius: number
  effect: AttractorEffect
  /** 0–100 %. */
  strength: number
}

export type TwistEasing = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut'

export interface TwistSettings {
  /** Total rotation from the bottom to the top of the vase, degrees (positive = anticlockwise seen from above). */
  degrees: number
  easing: TwistEasing
}

/** Where the vase form comes from. */
export type FormSource = 'revolve' | 'section' | 'mesh' | 'loft'

/** Non-planar loft: smoothness (CAD continuity) of the section curves and of the loft through them. */
export type LoftContinuity = 1 | 2 | 3

/** The shape a loft section was made from. Editing a control point by hand makes it `custom`. */
export type LoftShape =
  | { kind: 'ellipse'; w: number; d: number; rotate: number }
  | { kind: 'polygon'; sides: number; w: number; d: number; rounding: number; rotate: number }
  | { kind: 'squircle'; w: number; d: number; power: number; rotate: number }
  /** Edited by hand; `from` is the shape it started as, so Reset can go back to it. */
  | { kind: 'custom'; from?: BaseLoftShape }

/** A loft section shape made from parameters (not edited by hand). */
export type BaseLoftShape = Exclude<LoftShape, { kind: 'custom' }>

/** A control point of a loft section: plan position about the vase axis and Z offset, design mm. */
export interface LoftPoint {
  x: number
  y: number
  dz: number
}

/** One section of a non-planar loft: a closed curve at a height, whose points can also move up and down. */
export interface LoftSection {
  /** Height of the section, design mm (the first is always 0). */
  z: number
  shape: LoftShape
  points: LoftPoint[]
  /** Tilt the whole section like a slanted plane: slope in degrees, rising towards `dir` (degrees from +X). */
  tilt: { deg: number; dir: number }
  /** Up/down waves around the section: `count` waves of `amp` mm, the first crest at `phase` degrees. */
  wave: { count: number; amp: number; phase: number }
  /**
   * Symmetry of the control points: `order` copies round the axis, each also mirrored when `mirror` is on (like a
   * kaleidoscope). Moving a point moves all its copies, in plan and in height. Absent = no symmetry.
   */
  symmetry?: LoftSymmetry
}

export interface LoftSymmetry {
  /** Copies round the axis, 1–12 (1 with mirror = a single mirror line along 0°). */
  order: number
  mirror: boolean
  /** Turn of the whole pattern (its first mirror line / repeat edge), degrees from +X. Default 0. */
  angle?: number
}

/** Non-planar loft: sections stacked up the vase; the spiral follows the loft, so layers can tilt and vary in thickness. */
export interface LoftData {
  continuity: LoftContinuity
  /** Bottom to top. The first section lies flat on the bed. */
  sections: LoftSection[]
}

/** A plan-view section (from SVG/DXF) as normalised polar radii about its centroid (max = 1). */
export interface SectionData {
  name: string
  /** Radii at evenly spaced angles, counter-clockwise from +X. */
  radii: number[]
  /** Outline aspect for display: original width / height. */
  aspect: number
}

/** An imported surface (STL/STEP) resampled to a polar grid of radii, mm. */
export interface MeshData {
  name: string
  /** Height of the mesh, mm (design size, before shrinkage). */
  height: number
  thetaSteps: number
  zSteps: number
  /** Base64 Float32Array of (zSteps + 1) rows × thetaSteps radii; row j is at z = height · j / zSteps. */
  radii: string
  /** Radial scale applied to the stored radii (set by the Max diameter field), default 1. */
  scaleR?: number
}

export interface Design {
  name: string
  printerId: string
  source: FormSource
  section: SectionData | null
  mesh: MeshData | null
  /** Non-planar loft (experimental). */
  loft: LoftData | null
  points: ControlPoint[]
  /** Clay shrinkage to compensate, percent (0–25). The print is scaled up by 1 / (1 - s). */
  shrinkage: number
  texture: TextureSettings
  /** Rotation of the whole form and its texture about the vertical axis, building up the height. */
  twist: TwistSettings
}

export type ToolpathMode = 'spiral' | 'layers'
export type BaseMode = 'fitted' | 'oversized'
export type BasePattern = 'concentric' | 'alternate'

export interface PrintSettings {
  mode: ToolpathMode
  /** Nozzle diameter, mm. Also used as the bead width. */
  nozzle: number
  /** Layer height, mm (Z rise per revolution of the spiral). */
  layerHeight: number
  /** Height of the first layer on the bed, mm (default 40 % of the nozzle). Later layers stack `layerHeight` on it. */
  firstLayerHeight: number
  /** Print feedrate, mm/min. */
  feedrate: number
  /** Travel / non-printing feedrate, mm/min. */
  travelFeedrate: number
  /** Flow multiplier applied to all extrusion. */
  flow: number
  /**
   * Extrusion calibration: E units per mm³ of bead (E per mm = k · layerHeight · nozzle · flow).
   * 0.0175 comes from the first test print (9 Dec 2026): 8 mm nozzle, 3.5 mm layers printed well at ≈0.49 E/mm.
   */
  extrusionK: number
  /** Points per revolution of the wall spiral. */
  pointsPerRev: number
  /** Number of solid base layers (0 = open bottom). */
  baseLayers: number
  /** fitted: base edge under the wall line; oversized: extends `baseMargin` mm past it, to trim back after printing. */
  baseMode: BaseMode
  /** Oversized base: how far the base extends past the wall, mm. */
  baseMargin: number
  /** concentric: rings only; alternate: rings, then line layers (one perimeter + back-and-forth lines), in turn. */
  basePattern: BasePattern
  /** Distance between base spiral lines, mm. */
  baseSpacing: number
  /** Extra flow multiplier for the base. */
  baseFlow: number
  /** Non-planar loft: warn when a lap tilts more than this, degrees (the nozzle may touch the laps below). */
  maxSlope: number
  /** Non-planar loft: warn when a layer is thinner than this, % of the layer height. */
  minLayerPct: number
  /** Non-planar loft: warn when a layer is thicker than this, % of the layer height. */
  maxLayerPct: number
  /** Non-planar loft: 'fit' spaces each lap to keep its layers inside the limits; 'even' climbs the loft evenly. */
  loftSpacing: 'fit' | 'even'
  /** Non-planar loft: keep E per second steady by changing the feed with the layer thickness. */
  steadyFlow: boolean
  /** Steady flow: slowest and fastest wall feed, % of the feedrate. */
  minFeedPct: number
  maxFeedPct: number
  /** Nozzle shape for the collision check: outer diameter of the straight tip, its length, the cone's angle from
   * horizontal above it, and the widest diameter of the body (mm, °). */
  tipDiameter: number
  tipLength: number
  coneAngle: number
  bodyDiameter: number
  /** Collision check: how far (mm) the nozzle may sink into earlier clay before it counts. */
  collisionAllowance: number
  /** Bed coordinates of the vase axis. */
  originX: number
  originY: number
  startGcode: string
  endGcode: string
}

export interface Project {
  design: Design
  print: PrintSettings
}

export interface Printer {
  id: string
  name: string
  /** Printable diameter, mm. */
  diameter: number
  /** Printable height, mm. */
  height: number
  /** Prints taller than this need the printer's shelf removed, mm. */
  shelfHeight?: number
}

export interface Warning {
  level: 'warn' | 'error'
  text: string
}
