import { defineConfig } from "@isentinel/jest-roblox";

export default defineConfig({
	backend: "r-engine",
	jestPatches: true,
	jestPath: "ReplicatedStorage/rbxts_include/node_modules/@rbxts/jest/src",
	luauRoots: ["out-test"],
	placeFile: "test.rbxl",
	rojoProject: "test.project.json",
	test: {
		projects: [
			{
				test: {
					displayName: "unit",
					include: ["src/**/*.spec.ts", "src/**/*.spec.tsx"],
					outDir: "out-test/src",
					testTimeout: 30,
				},
			},
			{
				test: {
					displayName: "integration",
					include: ["test/integration/**/*.spec.ts", "test/integration/**/*.spec.tsx"],
					outDir: "out-test/test/integration",
				},
			},
		],
		setupFilesAfterEnv: ["@rbxts/jest-extended/all"],
		typecheck: {
			enabled: true,
			tsconfig: "tsconfig.spec-d.json",
		},
	},
});
