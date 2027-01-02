import { defineConfig } from "@isentinel/jest-roblox";

export default defineConfig({
	extends: "../../jest.shared.ts",
	test: {
		setupFiles: ["@flux/test-utils/react-setup"],
	},
});
