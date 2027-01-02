interface Listener {
	readonly callback: (...parameters: ReadonlyArray<unknown>) => void;
	readonly connection: RBXScriptConnection;
}

/**
 * A signal that a test fires, for code that takes an engine signal such as
 * `Players.PlayerAdded`.
 *
 * The handlers run at once, before {@link FakeSignal.fire} returns. The signals
 * of a game are deferred: their handlers run later. To test the order of
 * events, use a `BindableEvent` with `awaitDefer` instead.
 *
 * @example
 *
 * ```ts
 * const playerAdded = new FakeSignal<(player: Player) => void>();
 * const joined = new Array<Player>();
 * playerAdded.Connect((player) => {
 * 	joined.push(player);
 * });
 *
 * playerAdded.fire(player);
 *
 * expect(joined).toStrictEqual([player]);
 * ```
 *
 * @template T - The type of the handlers.
 */
export class FakeSignal<T extends Callback = Callback> implements RBXScriptSignal<T> {
	private readonly listeners = new Array<Listener>();

	/**
	 * Connects a handler to each later {@link FakeSignal.fire}.
	 *
	 * @param callback - The handler to run.
	 * @returns The connection of the handler.
	 */
	public Connect(callback: T): RBXScriptConnection {
		return this.listen((...parameters) => {
			callback(...parameters);
		});
	}

	/**
	 * Does the same as {@link FakeSignal.Connect}: the handler does not run in
	 * parallel.
	 *
	 * @param callback - The handler to run.
	 * @returns The connection of the handler.
	 */
	public ConnectParallel(callback: T): RBXScriptConnection {
		return this.Connect(callback);
	}

	/**
	 * Calls the connected handlers at once, in the order that they connected.
	 *
	 * A handler that disconnects before its turn does not run. A handler that
	 * connects during the call runs only from the next call.
	 *
	 * @param parameters - The values to pass to each handler.
	 * @throws The error of a handler. The handlers after it do not run.
	 */
	public fire(...parameters: Parameters<T>): void {
		const values: ReadonlyArray<unknown> = parameters;
		for (const { callback, connection } of [...this.listeners]) {
			if (connection.Connected) {
				callback(...values);
			}
		}
	}

	/**
	 * Connects a handler to only the next {@link FakeSignal.fire}. It
	 * disconnects before the handler runs.
	 *
	 * @param callback - The handler to run.
	 * @returns The connection of the handler.
	 */
	public Once(callback: T): RBXScriptConnection {
		return this.listenOnce((...parameters) => {
			callback(...parameters);
		});
	}

	/**
	 * Yields the current thread until the next {@link FakeSignal.fire}.
	 *
	 * @returns The values that were fired.
	 */
	public Wait(): ReturnType<RBXScriptSignal<T>["Wait"]> {
		const thread = coroutine.running();
		this.listenOnce((...parameters) => {
			task.spawn(thread, ...parameters);
		});
		return coroutine.yield() as ReturnType<RBXScriptSignal<T>["Wait"]>; // oxlint-disable-line typescript/no-unsafe-type-assertion -- the thread resumes only with the fired values
	}

	private listen(callback: Listener["callback"]): RBXScriptConnection {
		const connection = {
			Connected: true,
			Disconnect() {
				this.Connected = false;
			},
			[Symbol.dispose]() {
				this.Disconnect();
			},
		} satisfies RBXScriptConnection;
		this.listeners.push({ callback, connection });
		return connection;
	}

	private listenOnce(callback: Listener["callback"]): RBXScriptConnection {
		const connection = this.listen((...parameters) => {
			connection.Disconnect();
			callback(...parameters);
		});
		return connection;
	}
}
