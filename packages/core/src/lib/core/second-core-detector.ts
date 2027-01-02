const TURNS_BEFORE_WARNING = 60;

export interface CoreUse {
	isDestroyed: boolean;
	readonly order: number;
	readonly origin: string;
	turns: number;
}

export class SecondCoreDetector {
	private coreCount = 0;
	private isWatching = true;
	private latest: CoreUse | undefined;

	public add(origin: string): CoreUse {
		this.coreCount++;
		return { isDestroyed: false, order: this.coreCount, origin, turns: 0 };
	}

	public update(core: CoreUse): void {
		if (!this.isWatching || core.isDestroyed) {
			return;
		}

		const previous = this.latest;
		this.latest = core;
		if (previous === undefined || previous.isDestroyed || previous.order >= core.order) {
			return;
		}

		core.turns++;
		if (core.turns === TURNS_BEFORE_WARNING) {
			this.isWatching = false;
			warn(
				"[flux] this game updates two cores. A handle works only with the core that made it, " +
					"and a claim, a capture or a sink in one core does not stop input in the other. " +
					"Make one core and share it. If the second core replaces the first, " +
					"call destroy on the first.\n" +
					`First core made at:${previous.origin}\nSecond core made at:${core.origin}`,
			);
		}
	}
}
