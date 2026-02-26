import * as A from 'fp-ts/Array';
import { pipe } from 'fp-ts/function';
import { difference, type ScadObject, union } from 'scad-js';
import { createAllConnectors } from './connector.js';
import type { KeyboardConfig, KeyPlacement, Point2D } from './interfaces.js';
import { createAllChocHotswapCutouts, createAllSwitchCutouts } from './switch-sockets.js';
import { createRoundedSquare } from './utils.js';

const createOuterWallBox = (
  outerWidth: number,
  outerHeight: number,
  plateWidth: number,
  plateHeight: number,
  totalHeight: number,
  plateThickness: number,
  cornerRadius: number,
) => {
  const outerSquare = createRoundedSquare(outerWidth, outerHeight, cornerRadius);
  const baseSquare = createRoundedSquare(plateWidth, plateHeight, cornerRadius);

  return difference(
    outerSquare.linear_extrude(totalHeight),
    baseSquare.linear_extrude(totalHeight - plateThickness + 0.1).translate_z(-0.1),
  ).translate([outerWidth / 2, outerHeight / 2, 0]);
};

const createSwitchCutouts = (keyPlacements: KeyPlacement[], size: number, height: number, zOffset: number) =>
  union(...createAllSwitchCutouts(keyPlacements, size, height + 0.1)).translate_z(zOffset);

/**
 * Solid blocks under each key with recessed pockets for hotswap socket housings.
 * The wallBox has a cavity under the plate; we add blocks to fill under each key, then carve pockets.
 */
const createHotswapBlocksWithPockets = (
  keyPlacements: KeyPlacement[],
  pocketSize: number,
  pocketDepth: number,
  topWallHeight: number,
) => {
  const blockHeight = topWallHeight;
  const blockSolid = union(
    ...createAllSwitchCutouts(keyPlacements, pocketSize, blockHeight + 0.1),
  ).translate_z(0);
  const pocketRecess = union(
    ...createAllSwitchCutouts(keyPlacements, pocketSize, pocketDepth + 0.1),
  ).translate_z(topWallHeight - pocketDepth);
  return difference(blockSolid, pocketRecess);
};

const createSwitchFrame = (
  keyPlacements: KeyPlacement[],
  innerSize: number,
  frameThickness: number,
  height: number,
  zOffset: number,
) =>
  difference(
    union(...createAllSwitchCutouts(keyPlacements, innerSize + frameThickness, height)),
    union(...createAllSwitchCutouts(keyPlacements, innerSize, height + 0.1)).translate_z(-0.05),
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

  return enabledConnectors.length > 0 ? union(...enabledConnectors).translate([plateOffset.x, plateOffset.y, 0]) : null;
};

export function generateKeyboardPlate(
  keyPlacements: KeyPlacement[],
  plateWidth: number,
  plateHeight: number,
  plateOffset: Point2D,
  config: KeyboardConfig,
) {
  const { thickness: wallThickness, height: topWallHeight } = config.enclosure.walls;
  const plateThickness = config.enclosure.plate.topThickness;
  const cornerRadius = config.enclosure.cornerRadius ?? 0.5;
  const { outer, inner, height, startHeight } = config.switch.cutout;

  const totalHeight = plateThickness + topWallHeight;
  const outerWidth = plateWidth + 2 * wallThickness;
  const outerHeight = plateHeight + 2 * wallThickness;

  const wallBox = createOuterWallBox(outerWidth, outerHeight, plateWidth, plateHeight, totalHeight, plateThickness, cornerRadius);

  const switchCutouts = config.switch.hotswap
    ? union(
        ...createAllChocHotswapCutouts(keyPlacements, outer, plateThickness + 0.1),
      ).translate_z(topWallHeight - 0.05)
    : createSwitchCutouts(keyPlacements, outer, plateThickness, topWallHeight - 0.05);

  const pocketDepth = config.switch.hotswap ? config.switch.cutout.pocketDepth : undefined;
  const pocketSize = config.switch.hotswap ? config.switch.cutout.pocketSize : undefined;
  const hotswapBlocks =
    pocketDepth != null && pocketSize != null
      ? createHotswapBlocksWithPockets(keyPlacements, pocketSize, pocketDepth, topWallHeight)
      : null;

  const baseWithCutouts = difference(wallBox, switchCutouts);
  const baseWithHotswap =
    hotswapBlocks ? union(baseWithCutouts, hotswapBlocks) : baseWithCutouts;

  let switchFrame = createSwitchFrame(keyPlacements, inner, 2.6, height, topWallHeight - startHeight);
  let reinforcementFrame = createSwitchFrame(keyPlacements, outer, 3, height + 2.55, topWallHeight - 2.55 - 0.05);

  if (config.switch.hotswap) {
    const frameCutoutPunch = union(
      ...createAllChocHotswapCutouts(keyPlacements, outer, 6),
    ).translate_z(topWallHeight - 3);
    switchFrame = difference(switchFrame, frameCutoutPunch);
    reinforcementFrame = difference(reinforcementFrame, frameCutoutPunch);
  }

  const connectorCutouts = createConnectorCutouts(plateWidth, plateHeight, plateOffset, config);

  return pipe(union(baseWithHotswap, switchFrame, reinforcementFrame), (geometry) =>
    connectorCutouts ? difference(geometry, connectorCutouts) : geometry,
  );
}
