import fs from 'fs';
import path from 'path';
import { describe, it, expect } from 'vitest';

const SPOTS = JSON.parse(fs.readFileSync(path.resolve('src/data/spots.json'), 'utf8'));
const META = JSON.parse(fs.readFileSync(path.resolve('public/data/meta_index.json'), 'utf8'));
const SEARCH_LITE = JSON.parse(fs.readFileSync(path.resolve('public/data/search_lite.json'), 'utf8'));
const GRID_DIR = path.resolve('public/data/api_grid');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(GRID_DIR, 'manifest.json'), 'utf8'));

describe('Data & Shard / api_grid Schema Parity', () => {
  it('meta_index.json counts match spots.json accurately', () => {
    expect(META.totalSpots).toBe(SPOTS.length);
    expect(META.categoryCounts.all).toBe(SPOTS.length);
    const catSum = Object.entries(META.categoryCounts)
      .filter(([k]) => k !== 'all')
      .reduce((sum, [, v]) => sum + v, 0);
    expect(catSum).toBe(SPOTS.length);
    const shardSum = Object.values(META.shardCounts).reduce((sum, v) => sum + v, 0);
    expect(shardSum).toBe(SPOTS.length);
  });

  it('search_lite.json v2 dictionary indices are all in bounds', () => {
    expect(SEARCH_LITE.v).toBe(2);
    expect(SEARCH_LITE.r.length).toBe(SPOTS.length);
    const d = SEARCH_LITE.d;
    for (const row of SEARCH_LITE.r) {
      expect(row[3]).toBeGreaterThanOrEqual(-1);
      expect(row[3]).toBeLessThan(d.b.length);
      expect(row[4]).toBeGreaterThanOrEqual(0);
      expect(row[4]).toBeLessThan(d.c.length);
      expect(row[5]).toBeGreaterThanOrEqual(0);
      expect(row[5]).toBeLessThan(d.p.length);
      expect(row[6]).toBeGreaterThanOrEqual(-1);
      expect(row[6]).toBeLessThan(d.st.length);
      expect(row[10]).toBeGreaterThanOrEqual(0);
      expect(row[10]).toBeLessThan(d.sh.length);
    }
  });

  it('api_grid manifest matches disk files, spot counts, zero dup IDs, <=380KB, and bbox containment', () => {
    const diskCells = fs.readdirSync(GRID_DIR).filter((f) => f.endsWith('.json') && f !== 'manifest.json');
    expect(MANIFEST.totalCells).toBe(diskCells.length);

    let totalGridSpots = 0;
    const seenIds = new Set();
    for (const cell of MANIFEST.cells) {
      const fullPath = path.join(GRID_DIR, cell.f);
      expect(fs.existsSync(fullPath)).toBe(true);
      const sizeBytes = fs.statSync(fullPath).size;
      expect(sizeBytes).toBeLessThanOrEqual(380 * 1024);

      const items = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      expect(items.length).toBe(cell.n);
      totalGridSpots += items.length;
      const [minLat, minLng, maxLat, maxLng] = cell.b;
      for (const s of items) {
        expect(s.id).toBeTruthy();
        expect(seenIds.has(s.id)).toBe(false);
        seenIds.add(s.id);
        expect(s.lat).toBeGreaterThanOrEqual(minLat - 0.0002);
        expect(s.lat).toBeLessThanOrEqual(maxLat + 0.0002);
        expect(s.lng).toBeGreaterThanOrEqual(minLng - 0.0002);
        expect(s.lng).toBeLessThanOrEqual(maxLng + 0.0002);
      }
    }
    expect(totalGridSpots).toBe(SPOTS.length);
  });

  it('no duplicate IDs exist in spots.json', () => {
    const seen = new Set();
    for (const s of SPOTS) {
      expect(s.id).toBeTruthy();
      expect(seen.has(s.id)).toBe(false);
      seen.add(s.id);
    }
  });
});
