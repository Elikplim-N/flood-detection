import { useMemo, useState, useEffect } from 'react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    PieChart, Pie, Cell,
    BarChart, Bar
} from 'recharts';
import type { Sensor } from '../data/sensors';
import { SensorService } from '../services/sensorService';
import './Analytics.css';

export interface SystemReport {
    id: string;
    title: string;
    message: string;
    type: 'info' | 'warning' | 'critical';
    time: string;
}

interface AnalyticsProps {
    sensors: Sensor[];
    reports: SystemReport[];
    onDownload: () => void;
}

const COLORS = ['#22c55e', '#eab308', '#ef4444']; // Safe, Warning, Critical

export default function Analytics({ sensors, reports, onDownload }: AnalyticsProps) {
    const [timeRange, setTimeRange] = useState<'24h' | '7d'>('24h');
    const [filterSensorId, setFilterSensorId] = useState<string>('all');

    // 1. Calculate Status Distribution for Pie Chart
    const statusData = useMemo(() => {
        const counts = { safe: 0, warning: 0, critical: 0 };
        sensors.forEach(s => counts[s.status]++);
        return [
            { name: 'Safe', value: counts.safe },
            { name: 'Warning', value: counts.warning },
            { name: 'Critical', value: counts.critical },
        ];
    }, [sensors]);

    // 2. Prepare Battery Data for Bar Chart
    const batteryData = useMemo(() => {
        return sensors.map(s => ({
            name: s.label,
            battery: s.battery,
        }));
    }, [sensors]);

    // 3. Real History Data fetching
    const [historyData, setHistoryData] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        const loadHistory = async () => {
            setIsLoading(true);
            try {
                const data = await SensorService.getHistoricalReadings(filterSensorId, timeRange);

                // Process data for Recharts
                // If it's too dense, we might want to aggregate it, but for now we display all points
                const formatted = data.map((r: any) => ({
                    time: new Date(r.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    fullDate: new Date(r.created_at).toLocaleString(),
                    level: Number(r.water_level)
                }));

                setHistoryData(formatted);
            } catch (error) {
                console.error("Failed to load history:", error);
            } finally {
                setIsLoading(false);
            }
        };

        loadHistory();
    }, [filterSensorId, timeRange]);

    return (
        <div className="analytics-container">
            <div className="analytics-header">
                <h2>System Analytics & Reports</h2>
                <div className="actions">
                    <select
                        className="filter-select"
                        value={filterSensorId}
                        onChange={(e) => setFilterSensorId(e.target.value)}
                    >
                        <option value="all">All Sensors</option>
                        {sensors.map(s => (
                            <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                    </select>

                    <select
                        className="filter-select"
                        value={timeRange}
                        onChange={(e) => setTimeRange(e.target.value as '24h' | '7d')}
                    >
                        <option value="24h">Last 24 Hours</option>
                        <option value="7d">Last 7 Days</option>
                    </select>

                    <button className="download-btn" onClick={onDownload}>
                        📥 Download Report
                    </button>
                </div>
            </div>

            <div className="charts-grid">
                {/* Status Distribution */}
                <div className="chart-card">
                    <h3>Sensor Status Overview</h3>
                    <div className="chart-wrapper">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={statusData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={80}
                                    fill="#8884d8"
                                    paddingAngle={5}
                                    dataKey="value"
                                >
                                    {statusData.map((_, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index]} />
                                    ))}
                                </Pie>
                                <Tooltip contentStyle={{ backgroundColor: '#1a1a1a', border: 'none' }} />
                                <Legend verticalAlign="bottom" height={36} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Battery Health */}
                <div className="chart-card">
                    <h3>Device Battery Health</h3>
                    <div className="chart-wrapper">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={batteryData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                                <XAxis dataKey="name" stroke="#888" />
                                <YAxis stroke="#888" />
                                <Tooltip cursor={{ fill: '#333' }} contentStyle={{ backgroundColor: '#1a1a1a', border: 'none' }} />
                                <Bar dataKey="battery" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Water Level Trend */}
                <div className="chart-card wide">
                    <h3>
                        {filterSensorId === 'all' ? 'Average' : 'Node'} Water Level Trend
                        ({timeRange === '24h' ? '24 Hours' : '7 Days'})
                    </h3>
                    <div className="chart-wrapper">
                        {isLoading ? (
                            <div className="chart-loading">Loading historical data...</div>
                        ) : historyData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={historyData}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                                    <XAxis dataKey="time" stroke="#888" />
                                    <YAxis stroke="#888" unit="%" />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: '#1a1a1a', border: 'none' }}
                                        labelStyle={{ color: '#888' }}
                                        labelFormatter={(v, payload) => payload[0]?.payload.fullDate || v}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="level"
                                        stroke={filterSensorId === 'all' ? "#0ea5e9" : "#6366f1"}
                                        strokeWidth={3}
                                        dot={{ r: 2 }}
                                        activeDot={{ r: 6 }}
                                        name="Water Level"
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="no-data-message">No sensor data recorded for this period.</div>
                        )}
                    </div>
                </div>
            </div>

            <div className="reports-section">
                <h3>System Reports</h3>
                <div className="report-list">
                    {reports.map(report => (
                        <div key={report.id} className={`report-item ${report.type}`}>
                            <span className="icon">
                                {report.type === 'critical' ? '⚠️' : report.type === 'warning' ? '⚡' : 'ℹ️'}
                            </span>
                            <div className="content">
                                <h4>{report.title}</h4>
                                <p>{report.message}</p>
                            </div>
                            <span className="time">{report.time}</span>
                        </div>
                    ))}
                    {reports.length === 0 && (
                        <div className="no-reports">No reports generated yet.</div>
                    )}
                </div>
            </div>
        </div>
    );
}
