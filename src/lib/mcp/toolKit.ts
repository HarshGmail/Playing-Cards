import { z } from 'zod';
import { McpToolError } from './errors';

export { McpToolError };

export interface ToolContext {
  userId: string;
  origin: string;
}

export interface RegisteredTool {
  description: string;
  inputSchema: z.ZodRawShape;
  handler(context: ToolContext, args: unknown): Promise<unknown>;
}

export interface ToolDefinition<Shape extends z.ZodRawShape> {
  description: string;
  inputSchema: Shape;
  handler: (context: ToolContext, args: z.infer<z.ZodObject<Shape>>) => Promise<unknown>;
}

export function defineTool<Shape extends z.ZodRawShape>(
  definition: ToolDefinition<Shape>
): ToolDefinition<Shape> {
  return definition;
}

export const LEAST_COUNT_TIEBREAKERS = ['more-consistent', 'lower-average', 'less-consistent'];

export const usernameParam = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .describe('Playing Cards username, as listed by list_friends');
export const matchIdParam = z.string().min(1).describe('Match id, from create_match or list_my_matches');

export function normaliseUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function requireKnownUsernames(requested: string[], found: { username: string }[]): void {
  const known = new Set(found.map((player) => player.username));
  const unknown = requested.filter((username) => !known.has(username));
  if (unknown.length > 0) {
    throw new McpToolError(`Unknown username: ${unknown.join(', ')}`);
  }
}

export function defaultMatchName(): string {
  return `Card night ${new Date().toISOString().slice(0, 10)}`;
}

export function playerJson(player: { username: string; name: string }) {
  return { username: player.username, name: player.name };
}
