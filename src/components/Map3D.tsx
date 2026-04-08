import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './Map.css';
import type { Sensor } from '../data/sensors';

interface Map3DProps {
    theme: 'light' | 'dark';
    sensors: Sensor[];
    onSensorSelect: (sensorId: string) => void;
}

export default function Map3D({ theme, sensors, onSensorSelect }: Map3DProps) {
    const mapContainer = useRef<HTMLDivElement>(null);
    const map = useRef<maplibregl.Map | null>(null);
    const markersRef = useRef<maplibregl.Marker[]>([]);
    const [lng] = useState(-0.1870); // Accra
    const [lat] = useState(5.6037); // Accra
    const [zoom] = useState(13);

    // Search State
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<Sensor[]>([]);

    // Search Logic
    useEffect(() => {
        if (!searchQuery.trim()) {
            setSearchResults([]);
            return;
        }
        const results = sensors.filter(s =>
            s.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
            s.id.includes(searchQuery)
        );
        setSearchResults(results);
    }, [searchQuery, sensors]);

    const handleSearchSelect = (sensor: Sensor) => {
        map.current?.flyTo({
            center: [sensor.lng, sensor.lat],
            zoom: 17,
            pitch: 60,
            essential: true
        });
        onSensorSelect(sensor.id);
        setSearchQuery('');
        setSearchResults([]);
    };

    const [mapStyle, setMapStyle] = useState<'streets' | 'satellite'>('streets');

    // Toggle Style Function
    const toggleMapStyle = () => {
        setMapStyle(prev => prev === 'streets' ? 'satellite' : 'streets');
    };

    // Update map style
    useEffect(() => {
        if (!map.current) return;

        if (mapStyle === 'streets') {
            // Revert to "Original" CartoDB Styles (Clean, Professional Vector)
            // Voyager: Detailed but clean colors (Good for Light Theme)
            // Dark Matter: For Dark Theme
            const styleUrl = theme === 'dark' // Use prop theme if needed, but let's default to Voyager for "Streets" view as it has the places
                ? 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
                : 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';

            map.current.setStyle(styleUrl);
        } else {
            // Satellite Style (ArcGIS World Imagery)
            map.current.setStyle({
                version: 8,
                sources: {
                    'satellite-source': {
                        type: 'raster',
                        tiles: [
                            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
                        ],
                        tileSize: 256,
                        attribution: '&copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
                    }
                },
                layers: [
                    {
                        id: 'satellite-layer',
                        type: 'raster',
                        source: 'satellite-source',
                        minzoom: 0,
                        maxzoom: 22
                    }
                ]
            });
        }
    }, [mapStyle]);

    // Render Markers
    useEffect(() => {
        if (!map.current) return;

        markersRef.current.forEach(marker => marker.remove());
        markersRef.current = [];

        sensors.forEach(sensor => {
            const el = document.createElement('div');
            el.className = `sensor-peg ${sensor.status}`;

            const getIcon = (status: string) => {
                if (status === 'critical') return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.2 0 1.8.5 2.5 1"></path></svg>`;
                if (status === 'warning') return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
                return `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`;
            };

            el.innerHTML = `
                <div class="pin-wrap">
                    <svg class="pin-svg" viewBox="0 0 24 24">
                        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
                    </svg>
                    <div class="pin-icon">${getIcon(sensor.status)}</div>
                </div>
                ${sensor.status === 'critical' ? '<div class="rings"><div class="ring-pulse"></div></div>' : ''}
            `;

            el.addEventListener('click', (e) => {
                e.stopPropagation();
                onSensorSelect(sensor.id);
            });

            const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
                .setLngLat([sensor.lng, sensor.lat])
                .addTo(map.current!);

            markersRef.current.push(marker);
        });
    }, [sensors, onSensorSelect]);

    // Init Map
    useEffect(() => {
        if (map.current || !mapContainer.current) return;

        map.current = new maplibregl.Map({
            container: mapContainer.current,
            // Revert to Clean Vector Style (Voyager)
            // This matches the "Proemion" aesthetic better than raw OSM
            style: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
            center: [lng, lat],
            zoom: zoom,
            maxZoom: 24, // Allow deep zooming (User requested "5x" essentially)
            minZoom: 10,
            pitch: 60, // 3D Isometric View (User explicitly requested "no top view")
            bearing: -20,
            antialias: true
        });

        // Simple Navigation: Just Zoom (+/-) and Rotation reset. 
        // User found the complex visualizePitch compass "tricky".
        map.current.addControl(new maplibregl.NavigationControl({
            showCompass: true, // Keep simple compass for North reset
            showZoom: true,
            visualizePitch: false // Disable the complex gyroscope-like pitch control ring
        }), 'top-right');
    }, []);

    return (
        <div className="map-wrap">
            <div ref={mapContainer} className="map" />

            {/* Style Toggle */}
            <button className="style-toggle-btn" onClick={toggleMapStyle} title="Switch Map View">
                {mapStyle === 'streets' ? '🛰️ Satellite' : '🗺️ Map'}
            </button>

            {/* Search Overlay */}
            <div className="search-overlay">
                <div className="search-box-wrapper">
                    <span className="search-icon">🔍</span>
                    <input
                        type="text"
                        placeholder="Search sensors..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                        <button className="clear-btn" onClick={() => setSearchQuery('')}>✕</button>
                    )}
                </div>

                {searchResults.length > 0 && (
                    <div className="search-results">
                        {searchResults.map(sensor => (
                            <div
                                key={sensor.id}
                                className="search-result-item"
                                onClick={() => handleSearchSelect(sensor)}
                            >
                                <span className={`status-dot ${sensor.status}`}></span>
                                <div className="result-info">
                                    <span className="result-name">{sensor.label}</span>
                                    <span className="result-loc">Lat: {sensor.lat.toFixed(4)}, Lng: {sensor.lng.toFixed(4)}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
