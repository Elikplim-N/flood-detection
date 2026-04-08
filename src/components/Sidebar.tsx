import React from 'react';
import './Sidebar.css';
import type { Sensor } from '../data/sensors';

interface SidebarProps {
    sensor: Sensor | null;
    isOpen: boolean;
    onClose: () => void;
}

export default function Sidebar({ sensor, isOpen, onClose }: SidebarProps) {
    if (!sensor) return <div className={`sidebar ${isOpen ? 'open' : ''}`}></div>;

    const batteryColor = sensor.battery > 50 ? 'var(--success)' : (sensor.battery > 20 ? 'var(--warning)' : 'var(--danger)');

    return (
        <div className={`sidebar ${isOpen ? 'open' : ''}`}>
            <div className="sidebar-header">
                <h2>Device Details</h2>
                <button className="close-btn" onClick={onClose}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
            </div>

            <div className="sidebar-content">
                <h3 style={{ margin: '0 0 4px 0', fontSize: '1.25rem', color: 'var(--text-primary)' }}>{sensor.label}</h3>
                <p style={{ margin: '0 0 20px 0', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>ID: {sensor.id}</p>

                <div className="detail-card">
                    <div className="detail-row">
                        <span className="detail-label">Status</span>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                            <span className={`status-badge ${sensor.status}`}>{sensor.status}</span>
                            {sensor.statusMessage && (
                                <span style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', fontWeight: 600 }}>
                                    {sensor.statusMessage}
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="status-item">
                        <span className="label">Current Water Level</span>
                        <span className="value">{sensor.levelPct}%</span>
                        <div className="bar-container">
                            <div className="bar-fill" style={{ width: `${sensor.levelPct}%`, backgroundColor: sensor.status === 'critical' ? 'var(--danger)' : sensor.status === 'warning' ? 'var(--warning)' : 'var(--success)' }}></div>
                        </div>
                    </div>
                    <div className="detail-row">
                        <span className="detail-label">Last Update</span>
                        <span className="detail-value" style={{ fontWeight: 400 }}>{sensor.lastUpdate}</span>
                    </div>
                </div>

                <div className="detail-card">
                    <div className="detail-row">
                        <span className="detail-label">Battery Level</span>
                        <div className="battery-display" style={{ color: batteryColor }}>
                            <div className="battery-icon">
                                <div className="battery-level" style={{ width: `${sensor.battery}%` }}></div>
                            </div>
                            <span className="detail-value" style={{ color: batteryColor }}>{sensor.battery}%</span>
                        </div>
                    </div>
                </div>

                <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${sensor.lat},${sensor.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="directions-btn"
                >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11" /></svg>
                    Get Directions
                </a>

            </div>
        </div>
    );
}
