import { useState } from 'react';
import type { Sensor } from '../data/sensors';
import './AddDeviceModal.css';

interface AddDeviceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: (sensor: Sensor) => void;
}

export default function AddDeviceModal({ isOpen, onClose, onAdd }: AddDeviceModalProps) {
    const [label, setLabel] = useState('');
    const [nodeId, setNodeId] = useState('');
    const [lat, setLat] = useState<number | ''>('');
    const [lng, setLng] = useState<number | ''>('');
    const [status, setStatus] = useState<Sensor['status']>('safe');
    const [isLocating, setIsLocating] = useState(false);

    if (!isOpen) return null;

    const handleLocate = () => {
        setIsLocating(true);
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    setLat(position.coords.latitude);
                    setLng(position.coords.longitude);
                    setIsLocating(false);
                },
                (error) => {
                    console.error("Error getting location", error);
                    setIsLocating(false);
                    alert("Could not get your location. Please ensure location services are enabled.");
                }
            );
        } else {
            alert("Geolocation is not supported by this browser.");
            setIsLocating(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!label || !nodeId || lat === '' || lng === '') return;

        const newSensor: Sensor = {
            id: nodeId,
            label,
            lat: Number(lat),
            lng: Number(lng),
            levelPct: 0,
            status,
            battery: 100,
            lastUpdate: 'Pending First Sync'
        };

        onAdd(newSensor);
        // Reset form
        setLabel('');
        setNodeId('');
        setLat('');
        setLng('');
        setStatus('safe');
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content">
                <div className="modal-header">
                    <h2>Add New Device</h2>
                    <button className="close-btn" onClick={onClose}>&times;</button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Device Label Name</label>
                        <input
                            type="text"
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                            placeholder="e.g. North St. Drain"
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Device ID (from Firmware)</label>
                        <input
                            type="text"
                            value={nodeId}
                            onChange={(e) => setNodeId(e.target.value)}
                            placeholder="e.g. SENSOR-001"
                            required
                        />
                    </div>

                    <div className="form-group row">
                        <div className="col">
                            <label>Latitude</label>
                            <input
                                type="number"
                                step="any"
                                value={lat}
                                onChange={(e) => setLat(parseFloat(e.target.value))}
                                required
                            />
                        </div>
                        <div className="col">
                            <label>Longitude</label>
                            <input
                                type="number"
                                step="any"
                                value={lng}
                                onChange={(e) => setLng(parseFloat(e.target.value))}
                                required
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <button type="button" className="locate-btn" onClick={handleLocate} disabled={isLocating}>
                            {isLocating ? 'Locating...' : '📍 Use My Current Location'}
                        </button>
                    </div>

                    <div className="form-group">
                        <label>Initial Status</label>
                        <select value={status} onChange={(e) => setStatus(e.target.value as any)}>
                            <option value="safe">Safe (Green)</option>
                            <option value="warning">Warning (Yellow)</option>
                            <option value="critical">Critical (Red)</option>
                        </select>
                    </div>

                    <div className="modal-actions">
                        <button type="button" className="cancel-btn" onClick={onClose}>Cancel</button>
                        <button type="submit" className="submit-btn" disabled={!label || lat === '' || lng === ''}>
                            Add Device
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
