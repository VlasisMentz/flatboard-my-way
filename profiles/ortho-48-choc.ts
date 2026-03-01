import type { ParameterProfile } from "../src/interfaces.js";

export const profile = {
  layout: {
    mode: "single",
    matrix: {
      rowLayout: [
        { start: 0, length: 12, offset: 0 },
        { start: 0, length: 12, offset: 0 },
        { start: 0, length: 12, offset: 0 },
        { start: 0, length: 12, offset: 0 },
      ],
      // Row spacing only (Y). Between default 18 (72mm) and 16.5 (67.5mm). Columns stay 18mm.
      spacingY: 17.25,
    },
    edgeMargin: 1.5,
    baseDegrees: 0.0,
  },
  switch: {
    type: "choc",
    hotswap: {
      enabled: true,
      // tolerance knob (start here)
      slopXY: 0.35,

      // optional tuning:
      // depth: 2.8,
      // mainW: 14.6,
      // mainH: 6.6,
    },
  },
  enclosure: {
    plate: {
      topThickness: 1.3,
      bottomThickness: 1.0,
    },
    walls: {
      thickness: 1.2,
      height: 4.5,
    },
    connectors: [
      {
        type: "usbC",
        enabled: true,
        face: "top",
        position: 0.08,
        clearance: 0.2,
      },
      {
        type: "powerButton",
        enabled: true,
        face: "bottom",
        position: 0.1,
        clearance: 0.2,
      },
    ],
  },
};
