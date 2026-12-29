import type { InputPlatform } from "../bindings/classify";
import { createEngineInputSource } from "./engine-source";
import type { InputPlatformListener } from "./input-platform-signal";
import { createInputPlatformSignal } from "./input-platform-signal";

const shared = createInputPlatformSignal(
	createEngineInputSource({
		runService: game.GetService("RunService"),
		userInputService: game.GetService("UserInputService"),
	}),
);

/**
 * Reports the input platform the player is currently using.
 *
 * It reads `UserInputService.PreferredInput`. An override takes precedence over
 * the device, for this function and for {@link onInputPlatformChanged}.
 *
 * @returns The current platform.
 * @throws Off the client with no override in force, because there is no player
 *   device to read.
 * @example
 *
 * ```ts
 * getInputPlatform(); // → "gamepad", with a pad in hand
 * ```
 */
export const getInputPlatform: () => InputPlatform = shared.getInputPlatform;

/**
 * Subscribes to changes of the current input platform.
 *
 * The listener runs only when the value of {@link getInputPlatform} changes, so
 * a device change below an override is silent. Off the client, it hears only
 * override changes. Subscribing never throws.
 *
 * @param listener - Called with the new platform each time it changes.
 * @returns A disconnect function.
 * @example
 *
 * ```ts
 * const disconnect = onInputPlatformChanged((platform) => {
 * 	glyphs.setPlatform(platform);
 * });
 * ```
 */
export const onInputPlatformChanged: (listener: InputPlatformListener) => () => void =
	shared.onInputPlatformChanged;

/**
 * Forces the platform that every reader sees, or releases it back to the
 * player's device.
 *
 * Use it for a Studio "force gamepad" toggle and in tests. A test that sets an
 * override must clear it.
 *
 * @param platform - The platform to force, or `undefined` to follow the device
 *   again.
 * @example
 *
 * ```ts
 * setInputPlatformOverride("touch"); // every reader now reports touch
 * setInputPlatformOverride(undefined); // back to the device
 * ```
 */
export const setInputPlatformOverride: (platform: InputPlatform | undefined) => void =
	shared.setInputPlatformOverride;
