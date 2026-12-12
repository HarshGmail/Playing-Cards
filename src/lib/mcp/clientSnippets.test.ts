import { describe, it, expect } from 'vitest';
import { buildConnectionGuides, buildEndpointUrl, describeMcpTools } from './clientSnippets';

const ENDPOINT_URL = 'https://cards.example.test/api/mcp';
const REAL_TOKEN = 'pc_abc123DEF456';

function allSnippetCode(guides: ReturnType<typeof buildConnectionGuides>): string[] {
  return guides.flatMap((guide) => guide.snippets.map((snippet) => snippet.code));
}

describe('buildConnectionGuides', () => {
  it('uses the placeholder when no token has been revealed', () => {
    const codes = allSnippetCode(buildConnectionGuides({ endpointUrl: ENDPOINT_URL, token: null }));

    expect(codes.length).toBeGreaterThan(0);
    for (const code of codes) {
      expect(code).toContain('<your-token>');
      expect(code).not.toContain('null');
      expect(code).not.toContain('undefined');
    }
  });

  it('fills in a revealed token and drops the placeholder', () => {
    const codes = allSnippetCode(buildConnectionGuides({ endpointUrl: ENDPOINT_URL, token: REAL_TOKEN }));

    for (const code of codes) {
      expect(code).toContain(`Bearer ${REAL_TOKEN}`);
      expect(code).not.toContain('<your-token>');
    }
  });

  it('includes the endpoint URL in every snippet', () => {
    const guides = buildConnectionGuides({ endpointUrl: ENDPOINT_URL, token: REAL_TOKEN });

    for (const guide of guides) {
      expect(guide.snippets.length).toBeGreaterThan(0);
      for (const snippet of guide.snippets) {
        expect(snippet.code).toContain(ENDPOINT_URL);
      }
    }
  });

  it('gives the Claude Code guide a claude mcp add command', () => {
    const [claudeCode] = buildConnectionGuides({ endpointUrl: ENDPOINT_URL, token: REAL_TOKEN });

    expect(claudeCode.title).toBe('Claude Code');
    expect(claudeCode.snippets[0].code).toBe(
      `claude mcp add --transport http playing-cards ${ENDPOINT_URL} --header "Authorization: Bearer ${REAL_TOKEN}"`
    );
  });

  it('gives the local config guide a valid mcpServers JSON entry that runs mcp-remote', () => {
    const localConfig = buildConnectionGuides({ endpointUrl: ENDPOINT_URL, token: REAL_TOKEN })[1];
    const parsed = JSON.parse(localConfig.snippets[0].code);

    expect(parsed.mcpServers['playing-cards'].command).toBe('npx');
    expect(parsed.mcpServers['playing-cards'].args).toEqual([
      '-y',
      'mcp-remote',
      ENDPOINT_URL,
      '--header',
      `Authorization: Bearer ${REAL_TOKEN}`,
    ]);
  });
});

describe('buildEndpointUrl', () => {
  it('appends the MCP route to the origin', () => {
    expect(buildEndpointUrl('https://cards.example.test')).toBe(ENDPOINT_URL);
  });
});

describe('describeMcpTools', () => {
  it('maps each tool to its name and description', () => {
    const summaries = describeMcpTools({
      list_friends: { description: 'List friends.' },
      end_match: { description: 'End a match.' },
    });

    expect(summaries).toEqual([
      { name: 'list_friends', description: 'List friends.' },
      { name: 'end_match', description: 'End a match.' },
    ]);
  });
});
