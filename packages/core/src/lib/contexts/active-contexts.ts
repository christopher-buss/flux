import { getContextConfig, getContextPriority } from "./context-config";
import type { ContextConfig } from "./define";

export class ActiveContexts<Name extends string> {
	private readonly names = new Array<Name>();

	private resolutionOrder: ReadonlyArray<Name> = [];

	constructor(
		private readonly contexts: Record<string, ContextConfig>,
		names: ReadonlyArray<Name>,
	) {
		for (const name of names) {
			this.add(name);
		}
	}

	public add(name: Name): void {
		if (this.has(name)) {
			return;
		}

		this.names.push(name);
		this.resolutionOrder = this.resolveOrder();
	}

	public getResolutionOrder(): ReadonlyArray<Name> {
		return this.resolutionOrder;
	}

	public has(name: Name): boolean {
		return this.names.includes(name);
	}

	public list(): ReadonlyArray<Name> {
		return [...this.names];
	}

	public remove(name: Name): void {
		const index = this.names.indexOf(name);
		if (index < 0) {
			error(`context not active: ${name}`);
		}

		this.names.remove(index);
		this.resolutionOrder = this.resolveOrder();
	}

	private getPriority(name: Name): number {
		return getContextPriority(getContextConfig(this.contexts, name));
	}

	private resolveOrder(): ReadonlyArray<Name> {
		const order = new Array<Name>();
		for (const name of this.sortNames()) {
			order.push(name);
			if (getContextConfig(this.contexts, name).sink === true) {
				break;
			}
		}

		return order;
	}

	private sortNames(): Array<Name> {
		const ranked = new Array<Name>();
		for (const name of this.names) {
			const priority = this.getPriority(name);
			let position = 0;
			for (const other of ranked) {
				if (this.getPriority(other) > priority) {
					position += 1;
				}
			}

			ranked.insert(position, name);
		}

		return ranked;
	}
}
