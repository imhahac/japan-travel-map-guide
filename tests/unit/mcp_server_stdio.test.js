import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { describe, it, expect } from 'vitest';

const execFileAsync = promisify(execFile);
const SERVER_PATH = path.resolve('scripts/mcp_server.js');

function runStdioBatch(lines) {
  return new Promise((resolve, reject) => {
    const child = execFile('node', [SERVER_PATH], { cwd: '/tmp', timeout: 20000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`${err.message}\n${stderr}`));
      const parsed = stdout
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      resolve(parsed);
    });
    child.stdin.write(`${lines.join('\n')}\n`);
    child.stdin.end();
  });
}

describe('scripts/mcp_server.js stdio JSON-RPC integration', () => {
  it('runs cleanly from /tmp and handles all core RPC methods and errors', async () => {
    expect(execFileAsync).toBeDefined();
    const responses = await runStdioBatch([
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'resources/list' }),
      JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: 'japan-map://meta/summary' } }),
      JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'resources/read', params: { uri: 'japan-map://unknown' } }),
      JSON.stringify({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'parse_query', arguments: { q: '新宿 步行5分 拉麵' } } }),
      JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'search_stations', arguments: { q: '新宿' } } }),
      JSON.stringify({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'find_detour_supply', arguments: { origin_lat: 25.03, origin_lng: 121.56, dest_lat: 35.69, dest_lng: 139.7 } } }),
      JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'nonexistent/method' }),
      '{bad json'
    ]);

    const byId = new Map(responses.map((r) => [r.id, r]));
    expect(byId.get(1).result.protocolVersion).toBe('2025-03-26');
    expect(byId.get(2).result.tools).toHaveLength(10);
    expect(byId.get(3).result.resources).toHaveLength(3);
    const metaText = JSON.parse(byId.get(4).result.contents[0].text);
    expect(metaText.totalSpots).toBeGreaterThan(28000);
    expect(byId.get(5).error.code).toBe(-32002);
    const parsedQ = JSON.parse(byId.get(6).result.content[0].text);
    expect(parsedQ.isSmart).toBe(true);
    const stationRes = JSON.parse(byId.get(7).result.content[0].text);
    expect(stationRes.total).toBeGreaterThanOrEqual(1);
    expect(byId.get(8).result.isError).toBe(true);
    expect(byId.get(9).error.code).toBe(-32601);
    expect(responses.some((r) => r.error?.code === -32700)).toBe(true);
  });
});
