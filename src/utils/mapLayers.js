import airportsData from '../data/airports.json';

const TW_AIRPORTS_GEOJSON = {
  type: 'FeatureCollection',
  features: airportsData.map((ap) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [ap.lng, ap.lat] },
    properties: {
      code: ap.code,
      name: ap.name,
      isFeatured: Boolean(ap.isFeatured),
      hasRail: Boolean(ap.hasRail),
      twDeps: Array.isArray(ap.twDepartures) ? ap.twDepartures.join(' / ') : '',
      transitSummary: ap.transitSummary || ''
    }
  }))
};

/**
 * 統一於 MapLibre GL style.load 時掛載步行生活圈、路線軌跡、Supercluster 聚類、台灣直飛機場圖層與 Hover 圓環圖層
 */
export function attachCustomMapLayers(map, {
  walkingCirclesRef,
  routeLineRef,
  spotsGeoJsonRef,
  hoveredSpotIdRef,
  appliedStyleKeyRef
}) {
  if (!map) return;

  // 1. Walking radius circles (500m / 1km / 2.5km)
  if (!map.getSource('walking-circles-source')) {
    map.addSource('walking-circles-source', {
      type: 'geojson',
      data: walkingCirclesRef.current
    });
    map.addLayer({
      id: 'walking-circles-fill',
      type: 'fill',
      source: 'walking-circles-source',
      paint: {
        'fill-color': ['get', 'fillColor'],
        'fill-opacity': ['get', 'fillOpacity']
      }
    });
    map.addLayer({
      id: 'walking-circles-line',
      type: 'line',
      source: 'walking-circles-source',
      paint: {
        'line-color': ['get', 'strokeColor'],
        'line-width': 2,
        'line-dasharray': [4, 3]
      }
    });
  }

  // 2. Route polyline layer
  if (!map.getSource('route-line-source')) {
    map.addSource('route-line-source', {
      type: 'geojson',
      data: routeLineRef.current
    });
    map.addLayer({
      id: 'route-line-layer',
      type: 'line',
      source: 'route-line-source',
      paint: {
        'line-color': '#7c3aed',
        'line-width': 3.5,
        'line-opacity': 0.85,
        'line-dasharray': [3, 2]
      }
    });
  }

  // 2.5 Taiwan Direct-Flight Airports Layer (mounted BELOW spots/clusters so spot clicks & pins stay on top)
  if (!map.getSource('tw-airports-source')) {
    const hasGlyphs =
      appliedStyleKeyRef.current !== 'offline_geojson' &&
      (typeof map.getStyle !== 'function' || Boolean(map.getStyle()?.glyphs));
    const isDarkStyle = appliedStyleKeyRef.current === 'dark' || appliedStyleKeyRef.current === 'gsi_photo';
    map.addSource('tw-airports-source', {
      type: 'geojson',
      data: TW_AIRPORTS_GEOJSON
    });
    map.addLayer({
      id: 'tw-airports-circle',
      type: 'circle',
      source: 'tw-airports-source',
      maxzoom: 9.2,
      paint: {
        'circle-color': ['case', ['get', 'isFeatured'], '#0284c7', '#4f46e5'],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['get', 'isFeatured'], 6, 4.5], 8, ['case', ['get', 'isFeatured'], 10, 8]],
        'circle-stroke-width': 2.2,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.94
      }
    });
    if (hasGlyphs) {
      map.addLayer({
        id: 'tw-airports-label',
        type: 'symbol',
        source: 'tw-airports-source',
        maxzoom: 9.2,
        layout: {
          'text-field': ['get', 'code'],
          'text-size': 10,
          'text-font': ['Noto Sans Bold'],
          'text-offset': [0, 1.35],
          'text-anchor': 'top',
          'text-allow-overlap': false
        },
        paint: {
          'text-color': isDarkStyle ? '#f8fafc' : '#0f172a',
          'text-halo-color': isDarkStyle ? 'rgba(15, 23, 42, 0.88)' : '#ffffff',
          'text-halo-width': 1.5
        }
      });
    }
  }

  // 3. Spots Supercluster source & WebGL GPU layers
  if (!map.getSource('spots-source')) {
    map.addSource('spots-source', {
      type: 'geojson',
      data: spotsGeoJsonRef.current,
      cluster: true,
      clusterMaxZoom: 15,
      clusterRadius: 42
    });

    map.addLayer({
      id: 'clusters',
      type: 'circle',
      source: 'spots-source',
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': [
          'step',
          ['get', 'point_count'],
          '#1d6fe8',
          20,
          '#00489d',
          60,
          '#0f2f66'
        ],
        'circle-radius': ['step', ['get', 'point_count'], 15, 20, 19, 60, 24],
        'circle-opacity': 0.92,
        'circle-stroke-width': 2.2,
        'circle-stroke-color': '#ffffff'
      }
    });

    const hasGlyphs =
      appliedStyleKeyRef.current !== 'offline_geojson' &&
      (typeof map.getStyle !== 'function' || Boolean(map.getStyle()?.glyphs));
    if (hasGlyphs) {
      map.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'spots-source',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
          'text-font': ['Noto Sans Bold']
        },
        paint: {
          'text-color': '#ffffff'
        }
      });
    }

    map.addLayer({
      id: 'unclustered-hover-ring',
      type: 'circle',
      source: 'spots-source',
      filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'id'], hoveredSpotIdRef.current || '']],
      paint: {
        'circle-color': 'rgba(37, 99, 235, 0.22)',
        'circle-radius': 16,
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#2563eb'
      }
    });

    map.addLayer({
      id: 'unclustered-point',
      type: 'circle',
      source: 'spots-source',
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': ['get', 'pinColor'],
        'circle-radius': 8.5,
        'circle-stroke-width': 2.2,
        'circle-stroke-color': '#ffffff'
      }
    });
  } else if (map.getLayer('unclustered-hover-ring')) {
    map.setFilter('unclustered-hover-ring', [
      'all',
      ['!', ['has', 'point_count']],
      ['==', ['get', 'id'], hoveredSpotIdRef.current || '']
    ]);
  }
}
