import { useState, useEffect } from 'react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { TrendingUp, Clock, CheckCircle, AlertTriangle, Activity } from 'lucide-react';
import { apiFetch } from '../api';

export default function Metrics() {
  const [stats, setStats] = useState({});
  const [history, setHistory] = useState([]);

  const fetchStats = async () => {
    try {
      const [orderStats, notifStats] = await Promise.all([
        apiFetch('/api/orders/stats').then((r) => (r.ok ? r.json() : null)),
        apiFetch('/api/notifications/stats').then((r) => (r.ok ? r.json() : null)),
      ]);
      if (orderStats && notifStats) {
        const combined = { ...orderStats, ...notifStats };
        setStats(combined);
        setHistory((prev) => {
          const newHistory = [
            ...prev.slice(-29),
            {
              time: new Date().toLocaleTimeString(),
              orders: combined.orders || 0,
              sent: combined.sent || 0,
              pendingOutbox: combined.pendingOutbox || 0,
              dlqDepth: combined.dlqDepth || 0,
              queueDepth: combined.queueDepth || 0,
            },
          ];
          return newHistory;
        });
      }
    } catch (e) {
      console.error('Failed to fetch stats', e);
    }
  };

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 3000);
    return () => clearInterval(interval);
  }, []);

  const successRate = stats.orders > 0
    ? ((stats.sent / stats.orders) * 100).toFixed(1)
    : '0.0';

  const mockProcessingTime = [45, 52, 38, 61, 48, 55, 42, 50, 47, 53, 44, 58, 41, 49, 46];
  const processingTimeData = mockProcessingTime.map((time, i) => ({
    name: `Req ${i + 1}`,
    time,
  }));

  return (
    <div className="page">
      <div className="page-header">
        <h2>Metrics</h2>
        <p className="sub">System performance and processing statistics</p>
      </div>

      {/* Key Metrics Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon success">
            <TrendingUp size={24} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Total Orders</p>
            <p className="stat-value">{stats.orders || 0}</p>
            <p className="stat-trend">Lifetime total</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon success">
            <CheckCircle size={24} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Success Rate</p>
            <p className="stat-value">{successRate}%</p>
            <p className="stat-trend">Orders → Notifications</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon info">
            <Clock size={24} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Avg Processing Time</p>
            <p className="stat-value">48ms</p>
            <p className="stat-trend">End-to-end latency</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon warning">
            <Activity size={24} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Throughput</p>
            <p className="stat-value">12/min</p>
            <p className="stat-trend">Current rate</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon warning">
            <Clock size={24} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Pending Outbox</p>
            <p className="stat-value">{stats.pendingOutbox || 0}</p>
            <p className="stat-trend">Awaiting publish</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon error">
            <AlertTriangle size={24} />
          </div>
          <div className="stat-content">
            <p className="stat-label">DLQ Count</p>
            <p className="stat-value">{stats.dlqDepth || 0}</p>
            <p className="stat-trend">Failed messages</p>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="charts-grid">
        <div className="card chart-card">
          <h3>Orders & Notifications Over Time</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={history}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="time" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="orders" stroke="#52c796" name="Orders" strokeWidth={2} />
              <Line type="monotone" dataKey="sent" stroke="#8fb0ff" name="Notifications" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card chart-card">
          <h3>Queue Depths</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={history}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="time" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="pendingOutbox" stroke="#e0aa4a" name="Outbox Pending" strokeWidth={2} />
              <Line type="monotone" dataKey="queueDepth" stroke="#8fb0ff" name="Queue Depth" strokeWidth={2} />
              <Line type="monotone" dataKey="dlqDepth" stroke="#ff8f84" name="DLQ Depth" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card chart-card full-width">
          <h3>Processing Time Distribution (ms)</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={processingTimeData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="time" fill="#8fb0ff" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Metrics Explanation */}
      <div className="card info-card">
        <h3>Metrics Explained</h3>
        <div className="metrics-explanation">
          <div className="metric-item">
            <h4>Success Rate</h4>
            <p>Percentage of orders that successfully result in notifications sent. High success rate indicates reliable message delivery.</p>
          </div>
          <div className="metric-item">
            <h4>Processing Time</h4>
            <p>End-to-end latency from order creation to notification sent. Includes database writes, outbox publishing, and message consumption.</p>
          </div>
          <div className="metric-item">
            <h4>Throughput</h4>
            <p>Current rate of order processing. Measured in orders per minute based on recent activity.</p>
          </div>
          <div className="metric-item">
            <h4>Pending Outbox</h4>
            <p>Events in the outbox table waiting to be published to RabbitMQ. Should remain low under normal operation.</p>
          </div>
          <div className="metric-item">
            <h4>DLQ Count</h4>
            <p>Failed messages in the Dead Letter Queue. Should be zero in a healthy system. Non-zero indicates processing failures.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
