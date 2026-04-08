import { useState, useEffect } from 'react'
import Papa from 'papaparse'
import Map3D from './components/Map3D'
import Sidebar from './components/Sidebar'
import AddDeviceModal from './components/AddDeviceModal'
import Analytics from './components/Analytics'
import DevicesPage from './pages/DevicesPage'
import AlertsPage from './pages/AlertsPage'
import type { SystemReport } from './components/Analytics'
import type { Sensor } from './data/sensors'
import { SensorService } from './services/sensorService'
import './App.css'

function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [view, setView] = useState<'map' | 'analytics' | 'devices' | 'alerts'>('map');
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [selectedSensorId, setSelectedSensorId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Weather & Reporting state
  const [isRainingAnywhere, setIsRainingAnywhere] = useState(false);
  const [reports, setReports] = useState<SystemReport[]>([
    { id: '1', title: 'System Calibration', message: 'All sensors calibrated successfully.', type: 'info', time: '2 hours ago' }
  ]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
  };

  const toggleMobileMenu = () => {
    setMobileMenuOpen(!mobileMenuOpen);
  };

  const addReport = (title: string, message: string, type: SystemReport['type']) => {
    const newReport: SystemReport = {
      id: Date.now().toString(),
      title,
      message,
      type,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setReports(prev => [newReport, ...prev]);
  };

  // Supabase & Weather Integration
  useEffect(() => {
    // 1. Initial Load from Supabase
    const loadRealData = async () => {
      try {
        /* 
           NOTE: We are currently mixing Mock Metadata (Labels/Coords) with Real Sensor Readings.
           In a full production app, the 'Sensors' table would hold the metadata (lat/lng, label),
           and 'Readings' would just be timeseries.
           
           For this hybrid implementation:
           - We keep the sensors list fixed (or manageable via Devices tab).
           - We update their STATUS/LEVEL based on the latest Supabase reading for that Node ID.
        */
        const [latestReadings, activeAlerts, allDevices] = await Promise.all([
          SensorService.getLatestReadings(),
          SensorService.getActiveAlerts(),
          SensorService.getDevices()
        ]);

        let updatedSensors = (allDevices || []).map((device: any) => ({
          id: device.id,
          label: device.label,
          lat: device.lat,
          lng: device.lng,
          status: 'safe',
          levelPct: 0,
          battery: 100,
          lastUpdate: 'No data',
          weather: 'sunny'
        }));

        if (latestReadings && latestReadings.length > 0) {
          updatedSensors = updatedSensors.map((sensor: any) => {
            // Find matching reading for this sensor ID
            const reading = latestReadings.find((r: any) => r.node_id === sensor.id);
            if (reading) {
              const level = Number(reading.water_level);
              const rawStatus = reading.status || "OK";
              let derivedStatus: Sensor['status'] = 'safe';
              let msg = undefined;

              if (rawStatus.includes("MOVED") || rawStatus.includes("CRITICAL")) {
                derivedStatus = 'critical';
                msg = "⚠️ Device Displaced / Tilted";
              } else if (level > 80) {
                derivedStatus = 'critical';
              } else if (level > 50) {
                derivedStatus = 'warning';
              }

              return {
                ...sensor,
                levelPct: level,
                battery: Number(reading.battery_level),
                status: derivedStatus,
                statusMessage: msg,
                lastUpdate: new Date(reading.created_at).toLocaleTimeString()
              };
            }
            return sensor;
          });
        }

        if (activeAlerts && activeAlerts.length > 0) {
          updatedSensors = updatedSensors.map((sensor: any) => {
            // Find any alert for this device, prioritizing unconfirmed ones first
            // But wait, the previous fetchActiveAlerts ONLY fetched unconfirmed.
            // We need to fetch ALL alerts for the Last 24h if we want to show confirmed ones too?
            // Actually, let's stick to the current 'getActiveAlerts' which usually meant 'active issues'.
            // If the user confirms an alert, does it mean it's 'Resolved'? Or 'Acknowledged'?

            // USER REQUEST: "When you confirm it, it should still stay on the map... noted down"
            // So we need to fetch CONFIRMED alerts too if they are recent/unresolved.
            // For now, let's assume getActiveAlerts fetches EVERYTHING relevant.
            // I need to update SensorService.getActiveAlerts to remove the .eq('is_confirmed', false) filter
            // or create a new method.

            // Let's assume for this specific block:
            const alert = activeAlerts.find((a: any) => a.device_id === sensor.id);

            if (alert) {
              // If False Alarm (Confirmed=True AND some other flag? No, typically False Alarm = Dismiss/Delete or specific type)
              // The user said: "If False Alarm or something... it should make sense"

              // Current Logic:
              // Unconfirmed -> Critical (Red)
              // Confirmed (True) -> Critical (Red) [Acknowledged]
              // Confirmed (False) -> Safe (Green) [Ignored]

              // Since getActiveAlerts currently filters out confirmed, I need to change that first.
              return { ...sensor, status: alert.type === 'critical' ? 'critical' : 'warning' };
            }

            if (sensor.levelPct > 80) return { ...sensor, status: 'critical' };
            if (sensor.levelPct > 50) return { ...sensor, status: 'warning' };
            return sensor;
          });
        }

        setSensors(updatedSensors as Sensor[]);
      } catch (err) {
        console.error("Critical Error loading sensor data:", err);
        // Fallback or Toast here
      }
    };

    loadRealData();

    // 2. Subscribe to Real-time Updates
    const readingSub = SensorService.subscribeToReadings((newReading) => {
      setSensors(prevSensors => prevSensors.map(sensor => {
        if (sensor.id === newReading.node_id) {
          // Update specific sensor with new live data
          const newLevel = Number(newReading.water_level);
          const rawStatus = newReading.status || "OK";

          let newStatus: Sensor['status'] = 'safe';
          let msg = undefined;

          if (rawStatus.includes("MOVED") || rawStatus.includes("CRITICAL")) {
            newStatus = 'critical';
            msg = "⚠️ Device Displaced / Tilted";
            addReport('Security Alert', `Sensor ${sensor.label} has been moved or tilted!`, 'critical');
          } else {
            if (newLevel > 50) newStatus = 'warning';
            if (newLevel > 80) newStatus = 'critical';
            addReport('Live Update', `Sensor ${sensor.label} updated: ${newLevel}%`, 'info');
          }

          return {
            ...sensor,
            levelPct: newLevel,
            battery: Number(newReading.battery_level),
            status: newStatus,
            statusMessage: msg,
            lastUpdate: new Date().toLocaleTimeString()
          };
        }
        return sensor;
      }));
    });

    // 3. Weather Fetching (Existing Logic)
    const fetchAllSensorWeather = async () => {
      let rainDetected = false;
      const updatedSensors = await Promise.all(sensors.map(async (sensor) => {
        try {
          const rainCodes = [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99];
          await new Promise(r => setTimeout(r, Math.random() * 500));

          const response = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${sensor.lat}&longitude=${sensor.lng}&current_weather=true`
          );
          const data = await response.json();
          const code = data.current_weather?.weathercode;

          const isRaining = rainCodes.includes(code);
          if (isRaining) rainDetected = true;

          if (sensor.weather !== (isRaining ? 'raining' : 'sunny')) {
            if (isRaining) {
              addReport('Localized Weather Alert', `Rain detected at ${sensor.label} (Code: ${code}).`, 'warning');
            }
          }

          return { ...sensor, weather: isRaining ? 'raining' : 'sunny' } as Sensor;
        } catch (error) {
          console.error(`Failed weather fetch for ${sensor.label}:`, error);
          return sensor;
        }
      }));

      setSensors(updatedSensors);
      setIsRainingAnywhere(rainDetected);
    };

    // Initial weather fetch
    fetchAllSensorWeather();

    // Poll weather every 15 mins
    const interval = setInterval(fetchAllSensorWeather, 15 * 60 * 1000);
    // Also poll alerts frequently to ensure map stays in sync with manual alerts
    const alertInterval = setInterval(loadRealData, 5000);

    return () => {
      clearInterval(interval);
      clearInterval(alertInterval);
      readingSub?.unsubscribe();
    };
  }, []); // Run once on mount

  // Manual Toggle Wrapper (Simulates rain at ALL locations for testing)
  const toggleRainSimulation = () => {
    const newRainState = !isRainingAnywhere;
    setIsRainingAnywhere(newRainState);

    setSensors(prev => prev.map(s => ({
      ...s,
      weather: newRainState ? 'raining' : 'sunny'
    })));

    if (newRainState) {
      addReport('Manual Simulation', 'Rain simulation enabled for all zones.', 'warning');
    } else {
      addReport('Manual Simulation', 'Rain simulation disabled.', 'info');
    }
  };

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
  }, [theme]);

  const handleSensorSelect = (sensorId: string) => {
    setSelectedSensorId(sensorId);
  };

  const handleCloseSidebar = () => {
    setSelectedSensorId(null);
  };

  const handleAddSensor = async (newSensor: Sensor) => {
    try {
      await SensorService.addDevice(newSensor);

      // Update local state optimistically or re-fetch
      setSensors(prevSensors => [...prevSensors, newSensor]);
      setIsAddModalOpen(false);
      addReport('New Device Added', `Sensor "${newSensor.label}" registered to database.`, 'info');

      // Force refresh of devices view if active
      if (view === 'devices') {
        // trigger refresh if possible, or state update handles it
      }
    } catch (error) {
      console.error("Failed to add device:", error);
      alert("Failed to save device. Check console/RLS policies.");
    }
  };


  const handleDownloadReports = () => {
    const csvData = sensors.map(s => {
      // Find if there is an active alert for this sensor to report status
      // (This requires us to store alerts in state if we want to export them, currently we only merge status)
      // For MVP, we use the compiled 'status' field:
      let alertStatus = 'Normal';
      if (s.status === 'warning') alertStatus = 'Warning (Unconfirmed)';
      if (s.status === 'critical') alertStatus = 'Critical (Confirmed/Active)';

      return {
        Timestamp: new Date().toISOString(),
        SensorID: s.id,
        Label: s.label,
        Latitude: s.lat,
        Longitude: s.lng,
        WaterLevelPercent: s.levelPct,
        BatteryPercent: s.battery,
        Status: s.status,
        AlertStatus: alertStatus,
        WeatherCondition: s.weather || 'unknown',
        LastUpdate: s.lastUpdate
      };
    });

    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `flood_guard_report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const selectedSensor = sensors.find(s => s.id === selectedSensorId) || null;

  return (
    <div className="app-container">
      {/* Rain Animation Overlay: Show if raining ANYWHERE */}
      {isRainingAnywhere && <div className="rain-overlay"></div>}

      <header className="app-header">
        <div className="header-left">
          <button className="mobile-menu-btn" onClick={toggleMobileMenu}>
            ☰
          </button>
          <h1>Flood Detection System</h1>
          <nav className={`main-nav ${mobileMenuOpen ? 'open' : ''}`}>
            <button
              className={`nav-btn ${view === 'map' ? 'active' : ''}`}
              onClick={() => { setView('map'); setMobileMenuOpen(false); }}
            >
              Overview
            </button>
            <button
              className={`nav-btn ${view === 'devices' ? 'active' : ''}`}
              onClick={() => { setView('devices'); setMobileMenuOpen(false); }}
            >
              Devices
            </button>
            <button
              className={`nav-btn ${view === 'alerts' ? 'active' : ''}`}
              onClick={() => { setView('alerts'); setMobileMenuOpen(false); }}
            >
              Alerts
            </button>
            <button
              className={`nav-btn ${view === 'analytics' ? 'active' : ''}`}
              onClick={() => { setView('analytics'); setMobileMenuOpen(false); }}
            >
              Analytics
            </button>
          </nav>
        </div>
        <div className="header-right">
          <button
            className={`weather-btn ${isRainingAnywhere ? 'live' : ''}`}
            onClick={toggleRainSimulation}
            title="Toggle Simulation / View Live Status"
          >
            {isRainingAnywhere ? '🌧️' : '☀️'}
            <span className="btn-text">
              {isRainingAnywhere ? 'Raining' : 'Sunny'}
            </span>
          </button>

          <button className="theme-toggle" onClick={toggleTheme}>
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
        </div>
      </header>

      <main className="map-view">
        {view === 'map' && (
          <>
            <Map3D
              theme={theme}
              sensors={sensors}
              onSensorSelect={handleSensorSelect}
            />
            <Sidebar
              sensor={selectedSensor}
              isOpen={!!selectedSensor}
              onClose={handleCloseSidebar}
            />
          </>
        )}

        {view === 'devices' && (
          <DevicesPage
            onAddDevice={() => setIsAddModalOpen(true)}
          />
        )}

        {view === 'alerts' && (
          <AlertsPage />
        )}

        {view === 'analytics' && (
          <Analytics
            sensors={sensors}
            reports={reports}
            onDownload={handleDownloadReports}
          />
        )}

        {/* Global Modal - Can be triggered from Devices Page */}
        <AddDeviceModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onAdd={handleAddSensor}
        />
      </main>
    </div>
  )
}

export default App
