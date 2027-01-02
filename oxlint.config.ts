import { GLOB_SRC } from "@isentinel/eslint-config";
import { isentinel } from "@isentinel/eslint-config/oxlint";

const PACKAGE_SOURCE = [`packages/*/{src,test}/${GLOB_SRC}`];

export default isentinel({
	name: "flux",
	antiSlop: true,
	configDirectory: import.meta.dirname,
	ignores: ["**/out-test/**/*", "**/out-tsc/**/*", "types/roblox/**/*"],
	jsPlugins: false,
	keepInEslint: ["ts/only-throw-error"],
	options: {
		typeAware: true,
	},
	roblox: {
		files: PACKAGE_SOURCE,
		filesTypeAware: PACKAGE_SOURCE,
	},
	test: {
		jest: {
			extended: true,
		},
		vitest: false,
	},
	type: "package",
});
