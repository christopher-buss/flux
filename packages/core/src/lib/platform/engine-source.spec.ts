import { fromAny } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import { createEngineInputSource } from "./engine-source";

interface FakeServicesOptions {
	readonly isClient: boolean;
	readonly preferred?: Enum.PreferredInput;
}

function createFakeServices({
	isClient,
	preferred = Enum.PreferredInput.KeyboardAndMouse,
}: FakeServicesOptions) {
	const handlers = new Map<unknown, () => void>();

	const fakeRunService = {
		IsClient() {
			return isClient;
		},
	} satisfies Pick<RunService, "IsClient">;

	const fakeUserInputService = {
		GetPropertyChangedSignal(property) {
			const signal = {
				Connect(handler: () => void) {
					handlers.set(property, handler);
					const connection = {
						Disconnect() {
							handlers.delete(property);
						},
					} satisfies Pick<RBXScriptConnection, "Disconnect">;

					return fromAny<RBXScriptConnection, typeof connection>(connection);
				},
			} satisfies Pick<RBXScriptSignal, "Connect">;

			return fromAny<RBXScriptSignal, typeof signal>(signal);
		},
		PreferredInput: preferred,
	} satisfies Pick<UserInputService, "GetPropertyChangedSignal" | "PreferredInput">;

	return {
		isWatched: () => handlers.has("PreferredInput"),
		services: {
			runService: fromAny<RunService, typeof fakeRunService>(fakeRunService),
			userInputService: fromAny<UserInputService, typeof fakeUserInputService>(
				fakeUserInputService,
			),
		},
		setPreferred: (updated: Enum.PreferredInput) => {
			fakeUserInputService.PreferredInput = updated;
			handlers.get("PreferredInput")?.();
		},
	};
}

describe("createEngineInputSource", () => {
	describe("find", () => {
		it.each([
			[Enum.PreferredInput.KeyboardAndMouse, "keyboard"],
			[Enum.PreferredInput.Gamepad, "gamepad"],
			[Enum.PreferredInput.Touch, "touch"],
		])("should map %s to %s", (preferred, platform) => {
			expect.assertions(1);

			const { services } = createFakeServices({ isClient: true, preferred });

			expect(createEngineInputSource(services).find()).toBe(platform);
		});

		it("should report the device that the player changed to", () => {
			expect.assertions(1);

			const { services, setPreferred } = createFakeServices({ isClient: true });
			const source = createEngineInputSource(services);

			setPreferred(Enum.PreferredInput.Gamepad);

			expect(source.find()).toBe("gamepad");
		});

		it("should report no device off the client", () => {
			expect.assertions(1);

			const { services } = createFakeServices({ isClient: false });

			expect(createEngineInputSource(services).find()).toBeUndefined();
		});
	});

	describe("watch", () => {
		it("should call back when PreferredInput changes", () => {
			expect.assertions(2);

			const { services, setPreferred } = createFakeServices({ isClient: true });
			const [onChanged, handler] = jest.fn<void, []>();
			createEngineInputSource(services).watch(handler);

			expect(onChanged).never.toHaveBeenCalled();

			setPreferred(Enum.PreferredInput.Gamepad);

			expect(onChanged).toHaveBeenCalledOnce();
		});

		it("should release the connection when disconnected", () => {
			expect.assertions(2);

			const { isWatched, services } = createFakeServices({ isClient: true });
			const disconnect = createEngineInputSource(services).watch(() => {})!;

			expect(isWatched()).toBeTrue();

			disconnect();

			expect(isWatched()).toBeFalse();
		});

		it("should report nothing to watch off the client", () => {
			expect.assertions(2);

			const { isWatched, services } = createFakeServices({ isClient: false });

			expect(createEngineInputSource(services).watch(() => {})).toBeUndefined();
			expect(isWatched()).toBeFalse();
		});
	});
});
