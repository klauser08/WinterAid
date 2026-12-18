import ts from "typescript-eslint";
export default [
  { ignores: ["work/**", "outputs/**", "dist/**", "test-results/**"] },
  ...ts.configs.recommended,
  {
    rules: {
      "no-unreachable": "error",
      "no-constant-condition": "error",
      "no-dupe-keys": "error",
      "no-fallthrough": "error",
    },
  },
];
