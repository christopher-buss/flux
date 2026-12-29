const WARN_SECONDS = 5;

export class ReplicationWatch {
	private waited = 0;

	constructor(
		private readonly actionName: string,
		private readonly onTimeout: (message: string) => void,
	) {}

	public clear(): void {
		if (this.waited < WARN_SECONDS) {
			this.waited = 0;
		}
	}

	public wait(deltaTime: number): void {
		const wasWaiting = this.waited < WARN_SECONDS;
		this.waited += deltaTime;
		if (wasWaiting && this.waited >= WARN_SECONDS) {
			this.onTimeout(
				`InputAction "${this.actionName}" not replicated after ${WARN_SECONDS}s`,
			);
		}
	}
}
