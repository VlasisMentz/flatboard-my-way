import * as E from 'fp-ts/Either';
import { pipe } from 'fp-ts/function';
import * as O from 'fp-ts/Option';
import type { EdgeMargin, KeyboardConfig, ParameterProfile, SwitchSpec } from './interfaces.js';
import { KEYBOARD_PROFILES } from './profile-loader.js';
import { SWITCH_SPECS } from './switches.js';
import { deepMerge } from './utils.js';

export * from './connector-specs.js';
export * from './interfaces.js';
export * from './profile-loader.js';
export * from './switches.js';

const getProfile = (profileName: string): O.Option<ParameterProfile> =>
  pipe(KEYBOARD_PROFILES[profileName], O.fromNullable);

const getSwitchSpec = (switchType: string): O.Option<(typeof SWITCH_SPECS)[keyof typeof SWITCH_SPECS]> =>
  pipe(SWITCH_SPECS[switchType as keyof typeof SWITCH_SPECS], O.fromNullable);

function createFinalConfig(profileName: string): KeyboardConfig {
  return pipe(
    getProfile(profileName),
    O.fold(
      () => {
        throw new Error(`Profile '${profileName}' not found`);
      },
      (profile) => {
        if (!profile.switch?.type) {
          return createConfigFromProfile(profile as MergedProfile);
        }
        const switchType = profile.switch.type;
        const switchSpecOption = getSwitchSpec(switchType);

        return pipe(
          switchSpecOption,
          O.fold(
            () => {
              console.warn(`Switch spec '${switchType}' not found. Using profile defaults.`);
              return createConfigFromProfile(profile as MergedProfile);
            },
            (switchSpec) =>
              pipe(
                deepMerge(
                  profile as Record<string, unknown>,
                  switchSpec as unknown as Partial<Record<string, unknown>>,
                ),
                E.getOrElse(() => {
                  console.error('Deep merge failed, using profile without switch spec');
                  return profile as Record<string, unknown>;
                }),
                (merged) => createConfigFromProfile(merged as MergedProfile),
              ),
          ),
        );
      },
    ),
  );
}

const normalizeEdgeMargin = (edgeMargin: number | EdgeMargin | undefined): EdgeMargin => {
  if (typeof edgeMargin === 'number') {
    return { top: edgeMargin, bottom: edgeMargin, left: edgeMargin, right: edgeMargin };
  }
  if (edgeMargin) {
    return edgeMargin;
  }
  // Default fallback
  return { top: 0, bottom: 0, left: 0, right: 0 };
};

type MergedProfile = ParameterProfile & {
  switch?: ParameterProfile['switch'] & { hotswapCutout?: SwitchSpec['switch']['hotswapCutout'] };
};

const createConfigFromProfile = (params: MergedProfile): KeyboardConfig => {
  const config = params as unknown as KeyboardConfig & { switch?: { hotswapCutout?: unknown } };

  // Normalize edgeMargin from number to EdgeMargin object if needed
  if (config.layout?.edgeMargin !== undefined) {
    config.layout.edgeMargin = normalizeEdgeMargin(config.layout.edgeMargin as number | EdgeMargin);
  }

  // Apply hotswap cutout when profile requests hotswap and spec provides hotswapCutout
  const hotswapCutout = config.switch?.hotswapCutout as SwitchSpec['switch']['hotswapCutout'] | undefined;
  if (config.switch?.hotswap && config.switch.cutout && hotswapCutout) {
    config.switch.cutout = {
      inner: hotswapCutout.inner,
      outer: hotswapCutout.outer,
      height: hotswapCutout.height,
      startHeight: hotswapCutout.startHeight,
      ...(hotswapCutout.pocketDepth != null && { pocketDepth: hotswapCutout.pocketDepth }),
      ...(hotswapCutout.pocketSize != null && { pocketSize: hotswapCutout.pocketSize }),
    };
  }
  if (config.switch && 'hotswapCutout' in config.switch) {
    delete (config.switch as unknown as Record<string, unknown>).hotswapCutout;
  }

  return config as KeyboardConfig;
};

export function createConfig(profileName: string): KeyboardConfig {
  return createFinalConfig(profileName);
}
