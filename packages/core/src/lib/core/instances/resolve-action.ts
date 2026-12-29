type ActionsByContext = ReadonlyMap<string, ReadonlyMap<string, InputAction>>;

export function resolveActionInstance(
	actionsByContext: ActionsByContext,
	orderedContexts: ReadonlyArray<string>,
	actionName: string,
): InputAction | undefined {
	for (const contextName of orderedContexts) {
		const inputAction = actionsByContext.get(contextName)?.get(actionName);
		if (inputAction !== undefined) {
			return inputAction;
		}
	}

	return undefined;
}
