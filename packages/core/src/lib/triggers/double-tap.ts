import type { TriggerFactory, TriggerState } from "./trigger-types";

/** Options for the double-tap trigger. */
export interface DoubleTapOptions {
	/** Maximum time in seconds between taps. */
	readonly window: number;
}

/**
 * Creates a factory for triggers that fire on two rapid presses.
 *
 * @param options - Double-tap trigger configuration.
 * @returns A factory minting triggers that detect double taps.
 */
export function doubleTap({ window: tapWindow }: DoubleTapOptions): TriggerFactory {
	return () => {
		let timeSinceLastTap = math.huge;
		let didPress = false;

		return {
			reset(): void {
				timeSinceLastTap = math.huge;
				didPress = false;
			},

			update(magnitude, _, deltaTime): TriggerState {
				timeSinceLastTap += deltaTime;

				const isPressed = magnitude > 0;
				const isRisingEdge = isPressed && !didPress;
				didPress = isPressed;
				if (!isRisingEdge) {
					return "none";
				}

				if (timeSinceLastTap < tapWindow) {
					timeSinceLastTap = math.huge;
					return "triggered";
				}

				timeSinceLastTap = 0;
				return "none";
			},
		};
	};
}
