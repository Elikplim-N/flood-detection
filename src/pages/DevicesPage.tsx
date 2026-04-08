import React, { useState, useEffect } from 'react';
import { SensorService } from '../services/sensorService';
import './DevicesPage.css';

interface DevicesPageProps {
    onAddDevice: () => void;
}

export default function DevicesPage({ onAddDevice }: DevicesPageProps) {
    const [devices, setDevices] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    // Fetch Devices from DB
    const loadDevices = async () => {
        try {
            setLoading(true);
            const data = await SensorService.getDevices();
            setDevices(data);
        } catch (err) {
            console.error("Failed to load devices", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDevices();
    }, []);

    const handleDelete = async (id: string, e: React.MouseEvent) => {
        // Prevent row click if any
        e.stopPropagation();
        if (confirm(`Are you sure you want to permanently delete device ${id}?`)) {
            try {
                await SensorService.deleteDevice(id);
                loadDevices(); // Refresh list to reflect deletion
            } catch (err) {
                alert("Error deleting device: " + err);
            }
        }
    };

    const filteredDevices = devices.filter(d =>
        d.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (d.label && d.label.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    return (
        <div className="devices-page">
            <header className="page-header">
                <div>
                    <h1>Device Management</h1>
                    <p className="subtitle">Manage your fleet of {devices.length} sensors (Connected to Supabase)</p>
                </div>
                <button className="add-btn-primary" onClick={onAddDevice}>
                    + Register New Device
                </button>
            </header>

            <div className="search-bar-row">
                <input
                    type="text"
                    placeholder="Search devices..."
                    className="table-search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
                <button onClick={loadDevices} className="refresh-btn">🔄 Refresh</button>
            </div>

            <div className="table-container">
                {loading ? <div className="loading-state">Loading devices from database...</div> : (
                    <table className="devices-table">
                        <thead>
                            <tr>
                                <th>Status</th>
                                <th>Device ID</th>
                                <th>Label</th>
                                <th>Coordinates</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredDevices.length === 0 ? (
                                <tr>
                                    <td colSpan={5} style={{ textAlign: 'center', padding: '32px' }}>
                                        No devices found. Add one to get started!
                                    </td>
                                </tr>
                            ) : filteredDevices.map(device => (
                                <tr key={device.id}>
                                    <td>
                                        <span className={`status-badge ${device.status === 'active' ? 'safe' : 'warning'}`}>
                                            {device.status?.toUpperCase() || 'UNKNOWN'}
                                        </span>
                                    </td>
                                    <td className="font-mono">{device.id}</td>
                                    <td>{device.label}</td>
                                    <td className="font-mono text-sm text-secondary">
                                        {device.lat?.toFixed(5)}, {device.lng?.toFixed(5)}
                                    </td>
                                    <td>
                                        <button
                                            className="delete-action"
                                            onClick={(e) => handleDelete(device.id, e)}
                                        >
                                            Delete
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
