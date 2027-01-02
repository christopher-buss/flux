import ReactGlobals from "@rbxts/react-globals";

export function enableMockScheduler(): void {
	ReactGlobals.__ROACT_17_MOCK_SCHEDULER__ = true;
}
