import { circle, difference, polygon, square, union } from 'scad-js';
import type { KeyPlacement } from './interfaces.js';

const createRotatedSquareGeometry = (
  keySize: number,
  extrusionHeight: number,
  centerXPosition: number,
  centerYPosition: number,
  rotationDegrees: number,
) =>
  square([keySize, keySize], { center: true })
    .rotate_z(rotationDegrees)
    .linear_extrude(extrusionHeight)
    .translate([centerXPosition, centerYPosition, 0]);

export const createAllSwitchCutouts = (keyPlacements: KeyPlacement[], size: number, height: number) =>
  keyPlacements.map(({ pos: { x, y }, rot }) => createRotatedSquareGeometry(size, height, x, y, rot));

/**
 * Kailh Choc hotswap socket (CPG135001S30) - CadQuery-derived geometry.
 * Constants from user's CadQuery script (hotswap_pin_inset, pin2_offset, solder voids, etc.)
 */
const HOTSWAP_PIN_INSET = 4.4;
const HOTSWAP_SUPPORT_THICK = 0.2;
const HOTSWAP_SOLDER_TAG_HEIGHT = 2.5;
const HOTSWAP_CENTER_DIAG_PADDING = 0.3;
const HOTSWAP_CENTER_HORIZ_PADDING = 0.5;
const HOTSWAP_PIN2_OFFSET_X = 5.05;
const HOTSWAP_PIN2_OFFSET_Y = 2.2;
const HOTSWAP_Z = 3;
const PIN_DIA = 3;
const PIN_RADIUS = PIN_DIA / 2;
const SOLDER_VOID_DIA = 3;
const SOLDER_VOID_RADIUS = SOLDER_VOID_DIA / 2;

/** Socket body polygon points from CadQuery path (moveTo, hLine, vLine, line, tangentArcPoint, close). */
const HOTSWAP_SOCKET_POLYGON_POINTS: [number, number][] = (() => {
  const h = HOTSWAP_SOLDER_TAG_HEIGHT / 2;
  const startX = -HOTSWAP_PIN_INSET - HOTSWAP_CENTER_HORIZ_PADDING / 2;
  const startY = -h;
  const cd = HOTSWAP_CENTER_DIAG_PADDING;
  const ch = HOTSWAP_CENTER_HORIZ_PADDING;
  return [
    [startX, startY],
    [startX + 2.15, startY],
    [startX + 2.15, startY - 1.175],
    [startX + 2.15 + 4.027 + cd + ch, startY - 1.175],
    [0.747, 0.688],
    [1.644, 1.513],
    [1.644 + 2.361 - cd, 1.513],
    [1.644 + 2.361 - cd + 0.77, 1.513 + 0.77],
    [1.644 + 2.361 - cd + 0.77, 1.513 + 0.77 + 0.405],
    [1.644 + 2.361 - cd + 0.77 + 2.05, 1.513 + 0.77 + 0.405],
    [1.644 + 2.361 - cd + 0.77 + 2.05, 1.513 + 0.77 + 0.405 + HOTSWAP_SOLDER_TAG_HEIGHT],
    [1.644 + 2.361 - cd + 0.77, 1.513 + 0.77 + 0.405 + HOTSWAP_SOLDER_TAG_HEIGHT],
    [1.644 + 2.361 - cd + 0.77, 1.513 + 0.77 + 0.405 + HOTSWAP_SOLDER_TAG_HEIGHT + 0.355],
    [1.644 + 2.361 - cd + 0.77 - 0.77, 1.513 + 0.77 + 0.405 + HOTSWAP_SOLDER_TAG_HEIGHT + 0.355 + 0.77],
    [1.644 + 2.361 - cd + 0.77 - 0.77 - 3.21 - cd - ch, 1.513 + 0.77 + 0.405 + HOTSWAP_SOLDER_TAG_HEIGHT + 0.355 + 0.77],
    [1.644 + 2.361 - cd + 0.77 - 0.77 - 3.21 - cd - ch - 0.77, 1.513 + 0.77 + 0.405 + HOTSWAP_SOLDER_TAG_HEIGHT + 0.355 + 0.77 - 0.77],
    [1.644 + 2.361 - cd + 0.77 - 0.77 - 3.21 - cd - ch - 0.77, 1.513 + 0.77 + 0.405 + HOTSWAP_SOLDER_TAG_HEIGHT + 0.355 + 0.77 - 0.77 - 0.53],
    [-0.9, -0.9],
    [-0.9 + (cd - 3), -0.9],
    [-0.9 + (cd - 3), -0.9 - 0.225],
    [-0.9 + (cd - 3) - 2.15, -0.9 - 0.225],
    [-0.9 + (cd - 3) - 2.15, -0.9 - 0.225 - HOTSWAP_SOLDER_TAG_HEIGHT],
  ];
})();

/** One socket in local coords (pin1 at origin): socket body recess + pin holes (with 0.2mm support ring) + solder voids. */
const createOneSocketRecess3D = (extrusionHeight: number) => {
  const socketBody = polygon(HOTSWAP_SOCKET_POLYGON_POINTS).linear_extrude(extrusionHeight + 0.1).translate_z(-0.05);

  const pin1Through = circle(PIN_RADIUS).linear_extrude(extrusionHeight + 0.1).translate([0, 0, -0.05]);
  const pin2Through = circle(PIN_RADIUS)
    .linear_extrude(extrusionHeight + 0.1)
    .translate([HOTSWAP_PIN2_OFFSET_X, HOTSWAP_PIN2_OFFSET_Y, -0.05]);

  const solderVoidRight = circle(SOLDER_VOID_RADIUS)
    .linear_extrude(extrusionHeight + 0.1)
    .translate([5.5, 2.5, -0.05]);
  const solderVoidLeft = circle(SOLDER_VOID_RADIUS)
    .linear_extrude(extrusionHeight + 0.1)
    .translate([-2.5, 2.5, -0.05]);

  return union(socketBody, pin1Through, pin2Through, solderVoidRight, solderVoidLeft);
};

/** Distance from switch center to pin1 for socket on the right (switch half-width - inset). */
const CHOC_SWITCH_HALF = 13.8 / 2;
const SOCKET_PIN1_OFFSET_FROM_CENTER = CHOC_SWITCH_HALF - HOTSWAP_PIN_INSET;

/**
 * Single key hotswap cutout: central switch square + right socket + left socket (mirrored).
 * Each socket = body polygon + 2 pin holes (with support ring) + 2 solder voids.
 */
const createChocHotswapCutout3DOneKey = (outerSize: number, extrusionHeight: number) => {
  const central = square([outerSize, outerSize], { center: true }).linear_extrude(extrusionHeight);

  const socketRight = createOneSocketRecess3D(extrusionHeight).translate([
    SOCKET_PIN1_OFFSET_FROM_CENTER,
    0,
    0,
  ]);
  const socketLeft = createOneSocketRecess3D(extrusionHeight)
    .mirror_x()
    .translate([-SOCKET_PIN1_OFFSET_FROM_CENTER, 0, 0]);

  return union(central, socketRight, socketLeft);
};

/**
 * All keys: Choc hotswap cutouts (CadQuery-style socket body + pin holes + solder voids).
 */
export const createAllChocHotswapCutouts = (
  keyPlacements: KeyPlacement[],
  outerSize: number,
  extrusionHeight: number,
) =>
  keyPlacements.map(({ pos: { x, y }, rot }) =>
    createChocHotswapCutout3DOneKey(outerSize, extrusionHeight)
      .rotate_z(rot)
      .translate([x, y, 0]),
  );
