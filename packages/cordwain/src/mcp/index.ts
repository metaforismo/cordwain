/**
 * Cordwain MCP server entry point.
 * Step 4 implements find, read, check, explain, tokens and render tools here.
 */
export const MCP_TOOLS = ["find", "read", "check", "explain", "tokens", "render"] as const;
export type McpToolName = (typeof MCP_TOOLS)[number];
