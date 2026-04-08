
import { supabase } from '../lib/supabase';
import type { Sensor } from '../data/sensors';

export const SensorService = {
    // --- DEVICES CRUD ---

    // Fetch all devices with their latest status
    async getDevices() {
        const { data, error } = await supabase
            .from('flood_sensors')
            .select('*')
            .order('created_at', { ascending: true });

        if (error) {
            console.error("Failed to fetch devices:", error);
            return [];
        }
        return data || [];
    },

    async addDevice(device: Partial<Sensor>) {
        const { error } = await supabase
            .from('flood_sensors')
            .insert([{
                id: device.id,
                label: device.label,
                lat: device.lat,
                lng: device.lng,
                status: 'active'
            }]);

        if (error) throw error;
    },

    async deleteDevice(id: string) {
        const { error } = await supabase
            .from('flood_sensors')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    // --- ALERTS SYSTEM ---

    async fetchAlerts() {
        const { data, error } = await supabase
            .from('alerts')
            .select(`*, flood_sensors(label)`)
            .order('created_at', { ascending: false })
            .limit(50);
        return { data, error };
    },

    async confirmAlert(alertId: number, isConfirmed: boolean) {
        // Logic: Mark as confirmed (True Alarm) or Dismiss (False Alarm)
        // For now, we update the 'is_confirmed' flag.
        const { error } = await supabase
            .from('alerts')
            .update({ is_confirmed: isConfirmed })
            .eq('id', alertId);
        if (error) throw error;
    },

    // Get all devices that have active, unconfirmed alerts
    async getActiveAlerts() {
        const { data, error } = await supabase
            .from('alerts')
            .select('device_id, type')
            .eq('is_confirmed', false);

        if (error) {
            console.error("Error fetching active alerts:", error);
            return [];
        }
        return data || [];
    },

    // --- REALTIME READINGS ---

    // Fetch latest reading for all nodes (to hydrate state)
    async getLatestReadings() {
        // Optimisation: Fetch distinct on node_id would be better in SQL function,
        // but for <1000 devices, a simple limit-sort fetch is acceptable for MVP.
        const { data, error } = await supabase
            .from('sensor_readings')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(500); // Fetch enough history to cover fleet

        if (error) {
            console.error('Error fetching readings:', error);
            return [];
        }
        return data;
    },

    // Subscribe to new readings
    subscribeToReadings(onNewReading: (payload: any) => void) {
        return supabase
            .channel('public:sensor_readings')
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'sensor_readings' },
                (payload) => {
                    onNewReading(payload.new);
                }
            )
            .subscribe();
    },

    // Get history for charts
    async getHistoricalReadings(nodeId: string | 'all', timeRange: '24h' | '7d') {
        const hours = timeRange === '24h' ? 24 : 168;
        const startTime = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

        let query = supabase
            .from('sensor_readings')
            .select('*')
            .gt('created_at', startTime)
            .order('created_at', { ascending: true });

        if (nodeId !== 'all') {
            query = query.eq('node_id', nodeId);
        }

        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    }
};
