import type { ActionMap } from "../../actions/action-types";
import type { InputInstanceData, InstanceSearch } from "./input-instances";
import { adoptInputContext, INPUT_FOLDER_NAME } from "./input-instances";

interface SearchOptions {
	readonly actions: ActionMap;
	readonly contextNames: ReadonlyArray<string>;
	readonly search: InstanceSearch;
}

interface FolderQuery {
	readonly parent: Instance;
	readonly search: InstanceSearch;
}

interface ContextQuery {
	readonly contextName: string;
	readonly folder: Folder;
	readonly made: ReadonlySet<Instance>;
	readonly search: InstanceSearch;
}

export function searchInputContexts(
	data: InputInstanceData,
	{ actions, contextNames, search }: SearchOptions,
): void {
	const { made, parent } = data;
	useInputFolders({ parent, search }, (folder) => {
		for (const contextName of contextNames) {
			useInputContext({ contextName, folder, made, search }, (inputContext) => {
				adoptInputContext(data, { actions, contextName, inputContext, search });
			});
		}
	});
}

function useInputFolders({ parent, search }: FolderQuery, onFound: (folder: Folder) => void): void {
	function tryFolder(child: Instance): void {
		if (child.Name === INPUT_FOLDER_NAME && classIs(child, "Folder")) {
			onFound(child);
		}
	}

	for (const child of parent.GetChildren()) {
		tryFolder(child);
	}

	search.push(parent.ChildAdded.Connect(tryFolder));
}

function useInputContext(
	{ contextName, folder, made, search }: ContextQuery,
	onFound: (inputContext: InputContext) => void,
): void {
	function isMatch(child: Instance): child is InputContext {
		return (
			child.Name === contextName &&
			classIs(child, "InputContext") &&
			child.Parent === folder &&
			!made.has(child)
		);
	}

	for (const child of folder.GetChildren()) {
		if (isMatch(child)) {
			onFound(child);
			return;
		}
	}

	search.push(
		folder.ChildAdded.Connect((child) => {
			if (isMatch(child)) {
				onFound(child);
			}
		}),
	);
}
