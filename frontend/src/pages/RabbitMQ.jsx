import { useState, useEffect } from 'react';
import { ArrowRight, AlertTriangle, CheckCircle, Activity, Server } from 'lucide-react';
import { apiFetch } from '../api';

export default function RabbitMQ() {
  const [stats, setStats] = useState({});
  const [providerUp, setProviderUp] = useState(true);

  const fetchStats = async () => {
    try {
      const data = await apiFetch('/api/notifications/stats').then((r) => (r.ok ? r.json() : null));
      if (data) {
        setStats(data);
        setProviderUp(!data.failing);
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

  return (
    <div className="page">
      <div className="page-header">
        <h2>RabbitMQ Topology</h2>
        <p className="sub">Message broker topology and queue health</p>
      </div>

      {/* Stats */}
      <div className="stats-grid small">
        <div className="stat-card">
          <div className="stat-icon info">
            <Activity size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Queue Depth</p>
            <p className="stat-value">{stats.queueDepth || 0}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon error">
            <AlertTriangle size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">DLQ Depth</p>
            <p className="stat-value">{stats.dlqDepth || 0}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className={`stat-icon ${providerUp ? 'success' : 'error'}`}>
            <Server size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Consumer Status</p>
            <p className="stat-value">{providerUp ? 'Healthy' : 'Failing'}</p>
          </div>
        </div>
      </div>

      {/* Topology Diagram */}
      <div className="card">
        <h3>Message Flow Topology</h3>
        <div className="topology-diagram">
          {/* Success Path */}
          <div className="topology-path success">
            <div className="topology-node exchange">
              <div className="node-header">
                <Server size={20} />
                <span>orders.exchange</span>
              </div>
              <p className="node-type">Direct Exchange</p>
              <p className="node-detail">Routing Key: order.created</p>
            </div>

            <ArrowRight className="topology-arrow" size={24} />

            <div className="topology-node queue">
              <div className="node-header">
                <Activity size={20} />
                <span>notification.queue</span>
              </div>
              <p className="node-type">Queue</p>
              <p className="node-detail">Messages: {stats.queueDepth || 0}</p>
              <div className="node-badge success">
                <CheckCircle size={12} />
                <span>DLQ Configured</span>
              </div>
            </div>

            <ArrowRight className="topology-arrow" size={24} />

            <div className="topology-node consumer">
              <div className="node-header">
                <Server size={20} />
                <span>Notification Service</span>
              </div>
              <p className="node-type">Consumer</p>
              <p className={`node-detail ${providerUp ? 'healthy' : 'unhealthy'}`}>
                Status: {providerUp ? 'Running' : 'Simulated Failure'}
              </p>
            </div>
          </div>

          {/* Failure Path */}
          <div className="topology-path failure">
            <div className="topology-node queue dlq">
              <div className="node-header">
                <AlertTriangle size={20} />
                <span>notification.dlq</span>
              </div>
              <p className="node-type">Dead Letter Queue</p>
              <p className="node-detail">Messages: {stats.dlqDepth || 0}</p>
              {stats.dlqDepth > 0 && (
                <div className="node-badge error">
                  <AlertTriangle size={12} />
                  <span>Contains Failed Messages</span>
                </div>
              )}
            </div>

            <ArrowRight className="topology-arrow dashed" size={24} />

            <div className="topology-node exchange dlx">
              <div className="node-header">
                <Server size={20} />
                <span>orders.dlx</span>
              </div>
              <p className="node-type">Dead Letter Exchange</p>
              <p className="node-detail">Handles Failed Messages</p>
            </div>
          </div>
        </div>
      </div>

      {/* Info Cards */}
      <div className="info-grid">
        <div className="card info-card">
          <h3>Success Path</h3>
          <p>
            <strong>orders.exchange</strong> → <strong>notification.queue</strong> → <strong>Notification Service</strong>
          </p>
          <p>
            Events flow from the exchange to the queue using the routing key <code>order.created</code>.
            The notification service consumes messages and sends notifications.
          </p>
        </div>

        <div className="card info-card">
          <h3>Failure Path</h3>
          <p>
            <strong>notification.queue</strong> → <strong>orders.dlx</strong> → <strong>notification.dlq</strong>
          </p>
          <p>
            When message processing fails (max retries exceeded, consumer error, etc.),
            messages are automatically routed to the Dead Letter Exchange (DLX) and stored in the DLQ
            for inspection and redrive.
          </p>
        </div>

        <div className="card info-card">
          <h3>Dead Letter Queue (DLQ)</h3>
          <p>
            The DLQ captures failed messages for:
          </p>
          <ul>
            <li>Investigation of failure reasons</li>
            <li>Manual redrive to retry processing</li>
            <li>Preventing message loss</li>
            <li>Observability and debugging</li>
          </ul>
          <p>
            Visit the <strong>DLQ</strong> page to view failed messages and perform redrive operations.
          </p>
        </div>
      </div>
    </div>
  );
}
