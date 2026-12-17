/**
 * 統一於 MapLibre GL style.load 時掛載步行生活圈、路線軌跡、Supercluster 聚類與 Hover 圓環圖層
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
          '#1a68d1',
          25,
          '#00489d',
          60,
          '#1e3a8a'
        ],
        'circle-radius': ['step', ['get', 'point_count'], 18, 25, 22, 60, 26],
        'circle-stroke-width': 3,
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
          'text-size': 13,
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
