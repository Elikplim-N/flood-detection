export interface Sensor {
    id: string;
    lat: number;
    lng: number;
    levelPct: number; // Percentage 0-100
    status: 'safe' | 'warning' | 'critical';
    statusMessage?: string; // e.g. "Device Displaced" or "Water High"
    weather?: 'sunny' | 'raining';
    label: string;
    battery: number; // Percentage
    lastUpdate: string;
}

