/// <reference path="./react-roblox.d.ts" />

import { flushSync } from "@rbxts/react-roblox";

let isBatching = false;

export function batchSync(callback: () => void): void {
	if (isBatching) {
		callback();
		return;
	}

	isBatching = true;
	try {
		flushSync(callback);
	} finally {
		isBatching = false;
	}
}
