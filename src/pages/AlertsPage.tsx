import React, { useState, useEffect } from 'react';
import { SensorService } from '../services/sensorService';
import './AlertsPage.css';

export default function AlertsPage() {
    const [alerts, setAlerts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    const loadAlerts = async () => {
        try {
            setLoading(true);
            const { data, error } = await SensorService.fetchAlerts();
            if (data) setAlerts(data);
            if (error) console.error(error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAlerts();
        // Poll for new alerts
        const interval = setInterval(loadAlerts, 10000);
        return () => clearInterval(interval);
    }, []);

    const handleConfirm = async (id: number, confirmed: boolean) => {
        try {
            await SensorService.confirmAlert(id, confirmed);
            loadAlerts(); // Refresh UI
        } catch (err) {
            alert("Action failed: " + err);
        }
    };

    return (
        <div className="alerts-page">
            <header className="page-header">
                <h1>System Alerts & Confirmation</h1>
                <button onClick={loadAlerts} className="refresh-btn">🔄 Refresh</button>
            </header>

            <div className="alerts-list">
                {loading && alerts.length === 0 ? <p>Loading alerts...</p> : null}

                {!loading && alerts.length === 0 && (
                    <div className="empty-state">
                        <h3>All Clear! ✅</h3>
                        <p>No active alerts requiring confirmation.</p>
                    </div>
                )}

                {alerts.map(alert => (
                    <div key={alert.id} className={`alert-card ${alert.type} ${alert.is_confirmed ? 'confirmed' : ''}`}>
                        <div className="alert-content">
                            <span className="alert-time">
                                {new Date(alert.created_at).toLocaleString()}
                            </span>
                            <h4>{alert.type.toUpperCase()}: {alert.devices?.label || alert.device_id}</h4>
                            <p>{alert.message}</p>
                            {alert.is_confirmed && <span className="confirmed-badge">✓ Confirmed</span>}
                        </div>
                        <div className="alert-actions">
                            {!alert.is_confirmed && (
                                <>
                                    <button
                                        className="action-btn false-alarm"
                                        onClick={() => handleConfirm(alert.id, false)}
                                    >
                                        ❌ False Alarm
                                    </button>
                                    <button
                                        className="action-btn confirm"
                                        onClick={() => handleConfirm(alert.id, true)}
                                    >
                                        ✅ Confirm Issue
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
