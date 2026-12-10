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
}

/** Where the vase form comes from. */
export type FormSource = 'revolve' | 'section' | 'mesh'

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
  points: ControlPoint[]
  /** Clay shrinkage to compensate, percent (0–25). The print is scaled up by 1 / (1 - s). */
  shrinkage: number
  texture: TextureSettings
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
