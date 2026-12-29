import type { InputPlatform } from "../bindings/classify";
import type { InputPlatformSource } from "./input-platform-signal";

interface EngineInputServices {
	readonly runService: RunService;
	readonly userInputService: UserInputService;
}

export function createEngineInputSource({
	runService,
	userInputService,
}: EngineInputServices): InputPlatformSource {
	return {
		find: () => {
			if (!runService.IsClient()) {
				return;
			}

			return mapPreferredInput(userInputService.PreferredInput);
		},
		watch: (onChanged) => {
			if (!runService.IsClient()) {
				return;
			}

			const connection = userInputService
				.GetPropertyChangedSignal("PreferredInput")
				.Connect(onChanged);

			return () => {
				connection.Disconnect();
			};
		},
	};
}

function mapPreferredInput(preferred: Enum.PreferredInput): InputPlatform {
	if (preferred === Enum.PreferredInput.Gamepad) {
		return "gamepad";
	}

	if (preferred === Enum.PreferredInput.Touch) {
		return "touch";
	}

	return "keyboard";
}
