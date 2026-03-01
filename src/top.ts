import * as A from "fp-ts/Array";
import { pipe } from "fp-ts/function";
import { difference, type ScadObject, union } from "scad-js";
import { createAllConnectors } from "./connector.js";
import type { KeyboardConfig, KeyPlacement, Point2D } from "./interfaces.js";
import { createAllSwitchCutouts } from "./switch-sockets.js";
import { createRoundedSquare } from "./utils.js";

// --- HOTSWAP VOID CUTOUTS (underside pockets) -------------------------------

type HotswapConfig = {
  enabled?: boolean;
  depth?: number; // pocket depth into the plate
  slopXY?: number; // extra clearance
  mainW?: number;
  mainH?: number;
  pinW?: number;
  pinH?: number;
  pin1X?: number;
  pin1Y?: number;
  pin2X?: number;
  pin2Y?: number;
  solderW?: number;
  solderH?: number;
  solder1X?: number;
  solder1Y?: number;
  solder2X?: number;
  solder2Y?: number;
};

const getKeyXYR = (kp: any) => {
  const x = kp?.position?.x ?? kp?.x ?? 0;
  const y = kp?.position?.y ?? kp?.y ?? 0;
  const r = kp?.rotation ?? kp?.rot ?? kp?.angle ?? 0; // degrees
  return { x, y, r };
};

const createHotswapPocket = (cfg: Required<HotswapConfig>) => {
  const s = cfg.slopXY;

  // Main cavity under the switch
  const main = createRoundedSquare(cfg.mainW + s, cfg.mainH + s, 0.6);

  // Two smaller “pin bays” (helps the socket legs / plastic features)
  const pin1 = createRoundedSquare(cfg.pinW + s, cfg.pinH + s, 0.4).translate([
    cfg.pin1X,
    cfg.pin1Y,
    0,
  ]);
  const pin2 = createRoundedSquare(cfg.pinW + s, cfg.pinH + s, 0.4).translate([
    cfg.pin2X,
    cfg.pin2Y,
    0,
  ]);

  // Optional solder relief bays (rectangular; simple + prints well)
  const solder1 = createRoundedSquare(
    cfg.solderW + s,
    cfg.solderH + s,
    0.4,
  ).translate([cfg.solder1X, cfg.solder1Y, 0]);
  const solder2 = createRoundedSquare(
    cfg.solderW + s,
    cfg.solderH + s,
    0.4,
  ).translate([cfg.solder2X, cfg.solder2Y, 0]);

  return union(main, pin1, pin2, solder1, solder2).linear_extrude(cfg.depth);
};

const createHotswapCutouts = (
  keyPlacements: KeyPlacement[],
  plateThickness: number,
  plateUndersideZ: number,
  config: KeyboardConfig,
) => {
  const hs: HotswapConfig = (config as any)?.switch?.hotswap ?? {};
  if (!hs.enabled) return null;

  const depth = Math.min(hs.depth ?? 2.8, Math.max(0.2, plateThickness - 0.2));

  const cfg: Required<HotswapConfig> = {
    enabled: true,
    depth,
    slopXY: hs.slopXY ?? 0.35,

    // These are sane starting dims for Kailh Choc hotswap modules.
    // You WILL tune mainW/mainH + slopXY to your exact socket + printer.
    mainW: hs.mainW ?? 14.6,
    mainH: hs.mainH ?? 6.6,

    pinW: hs.pinW ?? 3.2,
    pinH: hs.pinH ?? 2.4,
    pin1X: hs.pin1X ?? -4.4,
    pin1Y: hs.pin1Y ?? 0.0,
    pin2X: hs.pin2X ?? 5.05,
    pin2Y: hs.pin2Y ?? 2.2,

    solderW: hs.solderW ?? 3.2,
    solderH: hs.solderH ?? 3.2,
    solder1X: hs.solder1X ?? -6.6,
    solder1Y: hs.solder1Y ?? -2.0,
    solder2X: hs.solder2X ?? 6.6,
    solder2Y: hs.solder2Y ?? -2.0,
  };

  const pocket = createHotswapPocket(cfg);

  // Place one pocket per key, rotate with the key if rotation exists
  const pockets = keyPlacements.map((kp) => {
    const { x, y, r } = getKeyXYR(kp as any);

    const placed = r
      ? pocket.rotate_z(r).translate([x, y, plateUndersideZ - cfg.depth])
      : pocket.translate([x, y, plateUndersideZ - cfg.depth]);

    return placed;
  });

  return union(...pockets);
};

const createOuterWallBox = (
  outerWidth: number,
  outerHeight: number,
  plateWidth: number,
  plateHeight: number,
  totalHeight: number,
  plateThickness: number,
  cornerRadius: number,
) => {
  const outerSquare = createRoundedSquare(
    outerWidth,
    outerHeight,
    cornerRadius,
  );
  const baseSquare = createRoundedSquare(plateWidth, plateHeight, cornerRadius);

  return difference(
    outerSquare.linear_extrude(totalHeight),
    baseSquare
      .linear_extrude(totalHeight - plateThickness + 0.1)
      .translate_z(-0.1),
  ).translate([outerWidth / 2, outerHeight / 2, 0]);
};

const createSwitchCutouts = (
  keyPlacements: KeyPlacement[],
  size: number,
  height: number,
  zOffset: number,
) =>
  union(
    ...createAllSwitchCutouts(keyPlacements, size, height + 0.1),
  ).translate_z(zOffset);

const createSwitchFrame = (
  keyPlacements: KeyPlacement[],
  innerSize: number,
  frameThickness: number,
  height: number,
  zOffset: number,
) =>
  difference(
    union(
      ...createAllSwitchCutouts(
        keyPlacements,
        innerSize + frameThickness,
        height,
      ),
    ),
    union(
      ...createAllSwitchCutouts(keyPlacements, innerSize, height + 0.1),
    ).translate_z(-0.05),
  ).translate_z(zOffset);

const createConnectorCutouts = (
  plateWidth: number,
  plateHeight: number,
  plateOffset: Point2D,
  config: KeyboardConfig,
) => {
  const allConnectors = createAllConnectors(plateWidth, plateHeight, 0, config);
  const enabledConnectors = pipe(
    allConnectors,
    A.filter((c): c is ScadObject => c !== null),
  );

  return enabledConnectors.length > 0
    ? union(...enabledConnectors).translate([plateOffset.x, plateOffset.y, 0])
    : null;
};

export function generateKeyboardPlate(
  keyPlacements: KeyPlacement[],
  plateWidth: number,
  plateHeight: number,
  plateOffset: Point2D,
  config: KeyboardConfig,
) {
  const { thickness: wallThickness, height: topWallHeight } =
    config.enclosure.walls;
  const plateThickness = config.enclosure.plate.topThickness;
  const cornerRadius = config.enclosure.cornerRadius ?? 0.5;
  const { outer, inner, height, startHeight } = config.switch.cutout;

  const totalHeight = plateThickness + topWallHeight;
  const outerWidth = plateWidth + 2 * wallThickness;
  const outerHeight = plateHeight + 2 * wallThickness;

  const wallBox = createOuterWallBox(
    outerWidth,
    outerHeight,
    plateWidth,
    plateHeight,
    totalHeight,
    plateThickness,
    cornerRadius,
  );

  const switchCutouts = createSwitchCutouts(
    keyPlacements,
    outer,
    plateThickness,
    topWallHeight - 0.05,
  );

  // UNDERSIDE of the plate starts at z = topWallHeight
  const hotswapCutouts = createHotswapCutouts(
    keyPlacements,
    plateThickness,
    topWallHeight,
    config,
  );

  const switchFrame = createSwitchFrame(
    keyPlacements,
    inner,
    2.6,
    height,
    topWallHeight - startHeight,
  );
  const reinforcementFrame = createSwitchFrame(
    keyPlacements,
    outer,
    3,
    height + 2.55,
    topWallHeight - 2.55 - 0.05,
  );

  const connectorCutouts = createConnectorCutouts(
    plateWidth,
    plateHeight,
    plateOffset,
    config,
  );

  const base = difference(wallBox, switchCutouts);
  const baseWithHotswap = hotswapCutouts
    ? difference(base, hotswapCutouts)
    : base;

  return pipe(
    union(baseWithHotswap, switchFrame, reinforcementFrame),
    (geometry) =>
      connectorCutouts ? difference(geometry, connectorCutouts) : geometry,
  );
}
