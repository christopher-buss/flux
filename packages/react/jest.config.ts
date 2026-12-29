import { defineConfig } from "@isentinel/jest-roblox";

export default defineConfig({
	extends: "../../jest.package.config.ts",
	test: {
		setupFiles: ["@flux/test-utils/react-setup"],
	},
});
