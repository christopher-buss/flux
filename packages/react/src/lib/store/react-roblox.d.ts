export {};

/** Adds what the types of the renderer do not have. */
declare module "@rbxts/react-roblox" {
	/**
	 * Renders the updates that the callback schedules before it returns.
	 *
	 * @param callback - Runs immediately.
	 */
	function flushSync(callback: () => void): void;
}
