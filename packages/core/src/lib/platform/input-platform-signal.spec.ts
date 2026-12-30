import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { InputPlatform } from "../bindings/classify";
import type { InputPlatformSource } from "./input-platform-signal";
import { createInputPlatformSignal } from "./input-platform-signal";

interface FakeDevice {
	readonly isWatched: () => boolean;
	readonly setPlatform: (platform: InputPlatform) => void;
	readonly source: InputPlatformSource;
}

function createDevice(initial: InputPlatform): FakeDevice {
	let platform = initial;
	let notify: (() => void) | undefined;

	return {
		isWatched: () => notify !== undefined,
		setPlatform: (updated) => {
			platform = updated;
			notify?.();
		},
		source: {
			find: () => platform,
			watch: (onChanged) => {
				notify = onChanged;
				return () => {
					notify = undefined;
				};
			},
		},
	};
}

function createHeadlessSource(): InputPlatformSource {
	return {
		find: () => {},
		watch: () => {},
	};
}

describe("input-platform-signal", () => {
	describe("getInputPlatform", () => {
		it("should report the device's platform", () => {
			expect.assertions(1);

			const signal = createInputPlatformSignal(createDevice("gamepad").source);

			expect(signal.getInputPlatform()).toBe("gamepad");
		});

		it("should report the override in preference to the device", () => {
			expect.assertions(1);

			const signal = createInputPlatformSignal(createDevice("keyboard").source);
			signal.setInputPlatformOverride("touch");

			expect(signal.getInputPlatform()).toBe("touch");
		});

		it("should throw with no device and no override in force", () => {
			expect.assertions(1);

			const signal = createInputPlatformSignal(createHeadlessSource());

			expect(() => {
				signal.getInputPlatform();
			}).toThrow("client-only");
		});
	});

	describe("onInputPlatformChanged", () => {
		it("should fire with the new platform when the device changes", () => {
			expect.assertions(1);

			const device = createDevice("keyboard");
			const signal = createInputPlatformSignal(device.source);
			const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
			signal.onInputPlatformChanged(onChanged);

			device.setPlatform("gamepad");

			expect(listener).toHaveBeenCalledWith("gamepad");
		});

		it("should stay silent while an override is in force", () => {
			expect.assertions(1);

			const device = createDevice("keyboard");
			const signal = createInputPlatformSignal(device.source);
			signal.setInputPlatformOverride("touch");
			const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
			signal.onInputPlatformChanged(onChanged);

			device.setPlatform("gamepad");

			expect(listener).never.toHaveBeenCalled();
		});

		it("should fire once when a cleared override disagrees with the device", () => {
			expect.assertions(2);

			const signal = createInputPlatformSignal(createDevice("gamepad").source);
			signal.setInputPlatformOverride("touch");
			const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
			signal.onInputPlatformChanged(onChanged);

			signal.setInputPlatformOverride(undefined);

			expect(listener).toHaveBeenCalledOnce();
			expect(listener).toHaveBeenCalledWith("gamepad");
		});

		it("should stay silent when an override matches the current platform", () => {
			expect.assertions(1);

			const signal = createInputPlatformSignal(createDevice("gamepad").source);
			const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
			signal.onInputPlatformChanged(onChanged);

			signal.setInputPlatformOverride("gamepad");

			expect(listener).never.toHaveBeenCalled();
		});

		it("should stop delivering after disconnect", () => {
			expect.assertions(1);

			const device = createDevice("keyboard");
			const signal = createInputPlatformSignal(device.source);
			const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
			const disconnect = signal.onInputPlatformChanged(onChanged);

			disconnect();
			device.setPlatform("gamepad");

			expect(listener).never.toHaveBeenCalled();
		});

		it("should watch the device until the last listener leaves", () => {
			expect.assertions(2);

			const device = createDevice("keyboard");
			const signal = createInputPlatformSignal(device.source);
			const first = signal.onInputPlatformChanged(() => {});
			const second = signal.onInputPlatformChanged(() => {});

			first();

			expect(device.isWatched()).toBeTrue();

			second();

			expect(device.isWatched()).toBeFalse();
		});

		it("should deliver override changes with no device behind it", () => {
			expect.assertions(2);

			const signal = createInputPlatformSignal(createHeadlessSource());
			const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
			signal.onInputPlatformChanged(onChanged);

			signal.setInputPlatformOverride("gamepad");

			expect(listener).toHaveBeenCalledWith("gamepad");

			signal.setInputPlatformOverride(undefined);

			expect(listener).toHaveBeenCalledOnce();
		});

		it("should tell each listener about one change", () => {
			expect.assertions(2);

			const device = createDevice("keyboard");
			const signal = createInputPlatformSignal(device.source);
			const [first, onFirst] = jest.fn<void, [InputPlatform]>();
			const [second, onSecond] = jest.fn<void, [InputPlatform]>();
			signal.onInputPlatformChanged(onFirst);
			signal.onInputPlatformChanged(onSecond);

			device.setPlatform("gamepad");

			expect(first).toHaveBeenCalledOnce();
			expect(second).toHaveBeenCalledOnce();
		});

		it("should stay silent when the device reports the same platform again", () => {
			expect.assertions(1);

			const device = createDevice("keyboard");
			const signal = createInputPlatformSignal(device.source);
			const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
			signal.onInputPlatformChanged(onChanged);

			device.setPlatform("gamepad");
			device.setPlatform("gamepad");

			expect(listener).toHaveBeenCalledOnce();
		});

		it("should watch the device once for all listeners", () => {
			expect.assertions(1);

			const [watch, watchDevice] = jest.fn<undefined, [() => void]>();
			const signal = createInputPlatformSignal({
				find: () => "keyboard",
				watch: watchDevice,
			});

			signal.onInputPlatformChanged(() => {});
			signal.onInputPlatformChanged(() => {});

			expect(watch).toHaveBeenCalledOnce();
		});

		it("should release the device once when a listener disconnects twice", () => {
			expect.assertions(1);

			const [release, releaseDevice] = jest.fn<void, []>();
			const signal = createInputPlatformSignal({
				find: () => "keyboard",
				watch: () => releaseDevice,
			});
			const disconnect = signal.onInputPlatformChanged(() => {});

			disconnect();
			disconnect();

			expect(release).toHaveBeenCalledOnce();
		});

		it("should keep two signals apart", () => {
			expect.assertions(3);

			const device = createDevice("keyboard");
			const other = createDevice("keyboard");
			const signal = createInputPlatformSignal(device.source);
			const otherSignal = createInputPlatformSignal(other.source);
			const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
			const disconnect = signal.onInputPlatformChanged(onChanged);
			otherSignal.onInputPlatformChanged(() => {});

			other.setPlatform("gamepad");
			device.setPlatform("gamepad");
			disconnect();

			expect(listener).toHaveBeenCalledOnce();
			expect(device.isWatched()).toBeFalse();
			expect(other.isWatched()).toBeTrue();
		});
	});
});
