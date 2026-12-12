const MCP_ENDPOINT_PATH = '/api/mcp';
const MCP_SERVER_NAME = 'playing-cards';
const TOKEN_PLACEHOLDER = '<your-token>';
const AUTH_HEADER_NAME = 'Authorization';
const BEARER_SCHEME = 'Bearer';
const NPX_COMMAND = 'npx';
const MCP_REMOTE_PACKAGE = 'mcp-remote';
const NPX_AUTO_CONFIRM_FLAG = '-y';
const HEADER_FLAG = '--header';

export interface CodeSnippet {
  label: string;
  code: string;
}

export interface ConnectionGuide {
  id: string;
  title: string;
  steps: string[];
  snippets: CodeSnippet[];
}

export interface ConnectionInput {
  endpointUrl: string;
  token: string | null;
}

export interface McpToolSummary {
  name: string;
  description: string;
}

export function buildEndpointUrl(origin: string): string {
  return `${origin}${MCP_ENDPOINT_PATH}`;
}

function authorizationHeader(token: string | null): string {
  return `${AUTH_HEADER_NAME}: ${BEARER_SCHEME} ${token ?? TOKEN_PLACEHOLDER}`;
}

function claudeCodeGuide({ endpointUrl, token }: ConnectionInput): ConnectionGuide {
  return {
    id: 'claude-code',
    title: 'Claude Code',
    steps: [
      'Run this command in a terminal.',
      'Start Claude Code and run /mcp to check that playing-cards is connected.',
    ],
    snippets: [
      {
        label: 'Terminal',
        code: `claude mcp add --transport http ${MCP_SERVER_NAME} ${endpointUrl} ${HEADER_FLAG} "${authorizationHeader(token)}"`,
      },
    ],
  };
}

function localConfigGuide({ endpointUrl, token }: ConnectionInput): ConnectionGuide {
  const config = {
    mcpServers: {
      [MCP_SERVER_NAME]: {
        command: NPX_COMMAND,
        args: [NPX_AUTO_CONFIRM_FLAG, MCP_REMOTE_PACKAGE, endpointUrl, HEADER_FLAG, authorizationHeader(token)],
      },
    },
  };
  return {
    id: 'local-config',
    title: 'Claude Desktop and apps that use a local config file',
    steps: [
      'Open the config file for the app. In Claude Desktop, go to Settings, then Developer, then Edit Config.',
      'Add the playing-cards entry under mcpServers. Keep any servers already listed there.',
      'Save the file and restart the app. Node.js must be installed, because npx runs mcp-remote.',
    ],
    snippets: [{ label: 'claude_desktop_config.json', code: JSON.stringify(config, null, 2) }],
  };
}

function genericHttpGuide({ endpointUrl, token }: ConnectionInput): ConnectionGuide {
  return {
    id: 'generic-http',
    title: 'Other HTTP MCP clients',
    steps: [
      'Choose the Streamable HTTP transport. Some apps call it HTTP or remote.',
      'Enter the endpoint URL and add the Authorization header.',
    ],
    snippets: [
      {
        label: 'Connection details',
        code: `URL: ${endpointUrl}\n${authorizationHeader(token)}`,
      },
    ],
  };
}

export function buildConnectionGuides(input: ConnectionInput): ConnectionGuide[] {
  return [claudeCodeGuide(input), localConfigGuide(input), genericHttpGuide(input)];
}

export function describeMcpTools(tools: Record<string, { description: string }>): McpToolSummary[] {
  return Object.entries(tools).map(([name, tool]) => ({ name, description: tool.description }));
}
