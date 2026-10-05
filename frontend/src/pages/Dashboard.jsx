import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import {
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Server,
  Database,
  MessageSquare,
  Mail,
  Zap,
  RefreshCw,
  ShoppingCart,
  ArrowRight,
  ShieldCheck,
  Flame,
  Send,
  Layers,
  Activity,
} from 'lucide-react';

const SAMPLE_ITEMS = ['MacBook Pro M3', 'Dell UltraSharp 4K', 'Sony WH-1000XM5', 'Keychron Q1 Pro', 'Logitech MX Master 3S'];

export default function Dashboard() {
  const [stats, setStats] = useState({});
  const [recentOrders, setRecentOrders] = useState([]);
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [providerUp, setProviderUp] = useState(true);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [actionMessage, setActionMessage] = useState(null);

  const fetchStats = async () => {
    try {
      const [orderStats, notifStats, ordersData, notifsData] = await Promise.all([
        apiFetch('/api/orders/stats').then((r) => (r.ok ? r.json() : null)),
        apiFetch('/api/notifications/stats').then((r) => (r.ok ? r.json() : null)),
        apiFetch('/api/orders').then((r) => (r.ok ? r.json() : [])),
        apiFetch('/api/notifications').then((r) => (r.ok ? r.json() : [])),
      ]);
      if (orderStats && notifStats) {
        setStats({ ...orderStats, ...notifStats });
        setProviderUp(!notifStats.failing);
      }
      if (Array.isArray(ordersData)) {
        setRecentOrders(ordersData.slice(0, 6));
      }
      if (Array.isArray(notifsData)) {
        setRecentNotifications(notifsData.slice(0, 6));
      }
    } catch (e) {
      console.error('Failed to fetch stats', e);
    }
  };

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleCreateQuickOrder = async () => {
    setCreatingOrder(true);
    setActionMessage(null);
    try {
      const randomItem = SAMPLE_ITEMS[Math.floor(Math.random() * SAMPLE_ITEMS.length)];
      const randomId = Math.floor(1000 + Math.random() * 9000);
      const res = await apiFetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          customerEmail: `devanshu${randomId}@example.com`,
          item: randomItem,
          quantity: 1,
        }),
      });
      if (res.ok) {
        const order = await res.json();
        setActionMessage({
          type: 'success',
          text: `Order #${String(order.id).slice(0, 8)} created for ${randomItem}! Event queued to Outbox.`,
        });
        await fetchStats();
      }
    } catch (e) {
      console.error('Quick order failed', e);
      setActionMessage({ type: 'error', text: 'Failed to create order' });
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleToggleChaos = async () => {
    try {
      const nextState = !providerUp;
      const res = await apiFetch(`/api/notifications/chaos?fail=${!nextState}`, { method: 'POST' });
      if (res.ok) {
        setProviderUp(nextState);
        setActionMessage({
          type: nextState ? 'success' : 'warning',
          text: nextState
            ? 'Provider restored! Dead-lettered events automatically redriven.'
            : 'Provider outage simulated! New events will back off and enter DLQ.',
        });
        await fetchStats();
      }
    } catch (e) {
      console.error('Chaos toggle failed', e);
    }
  };

  const nodes = [
    {
      id: 'client',
      name: 'Client',
      icon: Server,
      status: 'healthy',
      description: 'API Client',
      info: 'Initiates idempotent order creation requests with Idempotency-Key header',
    },
    {
      id: 'order-service',
      name: 'Order Service',
      icon: Server,
      status: 'healthy',
      description: 'Order Service (:8081)',
      info: `Orders: ${stats.orders || 0}\nAccepts request, writes order + outbox_event in single DB transaction`,
    },
    {
      id: 'outbox',
      name: 'Outbox',
      icon: Database,
      status: stats.pendingOutbox > 0 ? 'pending' : 'healthy',
      description: 'Transactional Outbox',
      info: `Pending: ${stats.pendingOutbox || 0}\nGuarantees zero dual-write failures before broker publish`,
    },
    {
      id: 'rabbitmq',
      name: 'RabbitMQ',
      icon: MessageSquare,
      status: 'healthy',
      description: 'Message Broker (:5672)',
      info: `Queue Depth: ${stats.queueDepth || 0}\nExchange: orders.exchange | Queue: notification.queue`,
    },
    {
      id: 'notification-service',
      name: 'Notification Service',
      icon: Server,
      status: providerUp ? 'healthy' : 'down',
      description: 'Consumer (:8082)',
      info: providerUp ? 'Active & Idempotent Consumer' : 'Simulated failure (backing off to DLQ)',
    },
    {
      id: 'provider',
      name: 'Provider',
      icon: Mail,
      status: providerUp ? 'healthy' : 'down',
      description: 'Email Provider',
      info: providerUp ? 'Delivering notifications (100% success)' : 'Provider outage simulated (3 retries -> DLQ)',
    },
  ];

  const getNodeStatus = (node) => {
    if (node.status === 'down') return 'down';
    if (node.status === 'pending') return 'pending';
    return 'healthy';
  };

  const isPipelineBroken = () => !providerUp;

  const getAnimationState = () => {
    if (isPipelineBroken()) {
      return 'stopped-at-notification';
    }
    return 'flowing';
  };

  return (
    <div className="page dashboard-page">
      {/* Header */}
      <div className="page-header dashboard-header">
        <div>
          <h2>Event Pipeline</h2>
          <p className="sub">Real-time distributed transactional outbox & notification telemetry</p>
        </div>
        <div className="header-actions">
          <button
            className="btn btn-primary quick-order-btn"
            onClick={handleCreateQuickOrder}
            disabled={creatingOrder}
          >
            {creatingOrder ? (
              <>
                <RefreshCw size={15} className="spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <Zap size={15} />
                <span>Quick Test Order</span>
              </>
            )}
          </button>
          <button
            className={`btn ${providerUp ? 'btn-secondary' : 'btn-danger'}`}
            onClick={handleToggleChaos}
          >
            <Flame size={15} />
            <span>{providerUp ? 'Simulate Outage' : 'Restore Provider'}</span>
          </button>
        </div>
      </div>

      {/* Action Banner */}
      {actionMessage && (
        <div className={`result-alert ${actionMessage.type} dashboard-banner`}>
          {actionMessage.type === 'success' && <CheckCircle size={18} />}
          {actionMessage.type === 'warning' && <AlertCircle size={18} />}
          {actionMessage.type === 'error' && <XCircle size={18} />}
          <span>{actionMessage.text}</span>
          <button className="banner-close" onClick={() => setActionMessage(null)}>×</button>
        </div>
      )}

      {/* Pipeline Visualization */}
      <div className="pipeline-container">
        <div className="pipeline-track">
          {nodes.map((node, index) => {
            const NodeIcon = node.icon;
            const status = getNodeStatus(node);
            const isLast = index === nodes.length - 1;
            const animationState = getAnimationState();
            const shouldStopBefore = animationState === 'stopped-at-notification' && node.id === 'notification-service';
            const shouldStopAfter = animationState === 'stopped-at-notification' && node.id === 'rabbitmq';

            return (
              <div key={node.id} className="pipeline-node-wrapper">
                <div
                  className={`pipeline-node ${status}`}
                  onClick={() => setSelectedNode(node)}
                >
                  <div className="node-icon">
                    <NodeIcon size={20} />
                  </div>
                  <div className="node-info">
                    <p className="node-name">{node.name}</p>
                    <p className="node-desc">{node.description}</p>
                  </div>
                  <div className={`node-status-indicator ${status}`}>
                    {status === 'healthy' && <CheckCircle size={12} />}
                    {status === 'down' && <XCircle size={12} />}
                    {status === 'pending' && <Clock size={12} />}
                  </div>
                </div>

                {!isLast && (
                  <div className="pipeline-connection">
                    <div className="connection-line" />
                    {!shouldStopBefore && !shouldStopAfter && (
                      <div className="animation-dot" />
                    )}
                    {shouldStopAfter && (
                      <div className="animation-dot stopped" />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Node Details Panel (if selected) */}
      {selectedNode && (
        <div className="node-details-panel">
          <div className="panel-header">
            <h3>{selectedNode.name}</h3>
            <button
              className="close-btn"
              onClick={() => setSelectedNode(null)}
            >
              ×
            </button>
          </div>
          <div className="panel-content">
            <p className="panel-description">{selectedNode.description}</p>
            <div className="panel-info">
              <pre>{selectedNode.info}</pre>
            </div>
            <div className={`panel-status ${getNodeStatus(selectedNode)}`}>
              {getNodeStatus(selectedNode) === 'healthy' && (
                <>
                  <CheckCircle size={16} />
                  <span>Healthy & Operating</span>
                </>
              )}
              {getNodeStatus(selectedNode) === 'down' && (
                <>
                  <XCircle size={16} />
                  <span>Down / Outage Simulated</span>
                </>
              )}
              {getNodeStatus(selectedNode) === 'pending' && (
                <>
                  <Clock size={16} />
                  <span>Pending Outbox Events</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Legend & Status Bar */}
      <div className="dashboard-status-bar">
        <div className="legend">
          <div className="legend-item">
            <div className="legend-dot healthy" />
            <span>Healthy</span>
          </div>
          <div className="legend-item">
            <div className="legend-dot pending" />
            <span>Pending</span>
          </div>
          <div className="legend-item">
            <div className="legend-dot down" />
            <span>Down</span>
          </div>
          <div className="legend-item">
            <div className="legend-dot flow" />
            <span>Live Flow</span>
          </div>
        </div>

        <div className={`system-status ${providerUp ? 'healthy' : 'unhealthy'}`}>
          {providerUp ? (
            <>
              <CheckCircle size={16} />
              <span>All distributed services fully operational</span>
            </>
          ) : (
            <>
              <AlertCircle size={16} />
              <span>Provider outage simulated — DLQ capturing failed notifications</span>
            </>
          )}
        </div>
      </div>

      {/* Quick Metrics Grid */}
      <div className="dashboard-metrics-grid">
        <div className="dashboard-metric-card">
          <div className="metric-icon-wrap orders">
            <ShoppingCart size={20} />
          </div>
          <div className="metric-info">
            <span className="label">Total Orders</span>
            <span className="value">{stats.orders || 0}</span>
          </div>
        </div>

        <div className="dashboard-metric-card">
          <div className="metric-icon-wrap outbox">
            <Layers size={20} />
          </div>
          <div className="metric-info">
            <span className="label">Outbox Pending</span>
            <span className="value">{stats.pendingOutbox || 0}</span>
          </div>
        </div>

        <div className="dashboard-metric-card">
          <div className="metric-icon-wrap queue">
            <MessageSquare size={20} />
          </div>
          <div className="metric-info">
            <span className="label">Queue Depth</span>
            <span className="value">{stats.queueDepth || 0}</span>
          </div>
        </div>

        <div className="dashboard-metric-card">
          <div className="metric-icon-wrap delivered">
            <Send size={20} />
          </div>
          <div className="metric-info">
            <span className="label">Delivered</span>
            <span className="value">{stats.sent || 0}</span>
          </div>
        </div>

        <div className="dashboard-metric-card">
          <div className={`metric-icon-wrap ${stats.dlqDepth > 0 ? 'dlq-active' : 'dlq'}`}>
            <AlertCircle size={20} />
          </div>
          <div className="metric-info">
            <span className="label">DLQ Captured</span>
            <span className={`value ${stats.dlqDepth > 0 ? 'error' : ''}`}>{stats.dlqDepth || 0}</span>
          </div>
        </div>
      </div>

      {/* Main Dashboard Two-Column Section */}
      <div className="dashboard-content-grid">
        {/* Left: Live Event Stream */}
        <div className="dashboard-card live-stream-card">
          <div className="dashboard-card-header">
            <div className="header-title">
              <Activity size={18} className="title-icon" />
              <h3>Live Event Stream</h3>
            </div>
            <Link to="/orders" className="card-action-link">
              <span>View All</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="live-stream-list">
            {recentOrders.length === 0 ? (
              <div className="empty-stream">
                <ShoppingCart size={32} className="empty-icon" />
                <p>No orders yet</p>
                <span>Click &quot;Quick Test Order&quot; above to trigger an event!</span>
              </div>
            ) : (
              recentOrders.map((order) => {
                const notif = recentNotifications.find((n) => n.orderId === order.id);
                const status = notif ? (notif.status === 'SENT' ? 'sent' : 'failed') : 'pending';
                return (
                  <div key={order.id} className="stream-item">
                    <div className="stream-item-main">
                      <div className="stream-badge-col">
                        <span className={`status-badge ${status}`}>
                          {status.toUpperCase()}
                        </span>
                      </div>
                      <div className="stream-details">
                        <div className="stream-title-row">
                          <span className="order-item-name">{order.item}</span>
                          <span className="order-id-chip">#{String(order.id).slice(0, 8)}</span>
                        </div>
                        <span className="stream-sub">{order.customerEmail}</span>
                      </div>
                    </div>
                    <div className="stream-time">
                      <span>{new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Architecture Guarantees & Health */}
        <div className="dashboard-card architecture-card">
          <div className="dashboard-card-header">
            <div className="header-title">
              <ShieldCheck size={18} className="title-icon text-success" />
              <h3>System Guarantees & Topology</h3>
            </div>
            <Link to="/metrics" className="card-action-link">
              <span>Metrics</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="guarantees-grid">
            <div className="guarantee-item">
              <div className="guarantee-header">
                <div className="guarantee-dot active" />
                <h4>Transactional Outbox</h4>
              </div>
              <p>Atomic order write + outbox event in a single Postgres transaction. Eliminates dual-write bugs.</p>
            </div>

            <div className="guarantee-item">
              <div className="guarantee-header">
                <div className="guarantee-dot active" />
                <h4>At-Least-Once Delivery</h4>
              </div>
              <p>Publisher confirms on RabbitMQ ensure no message is dropped if the broker restarts.</p>
            </div>

            <div className="guarantee-item">
              <div className="guarantee-header">
                <div className="guarantee-dot active" />
                <h4>Idempotent Processing</h4>
              </div>
              <p>Consumers deduplicate by eventId. Duplicate delivery attempts are safely ignored.</p>
            </div>

            <div className="guarantee-item">
              <div className="guarantee-header">
                <div className={`guarantee-dot ${stats.dlqDepth > 0 ? 'warning' : 'active'}`} />
                <h4>Dead Letter Queue Isolation</h4>
              </div>
              <p>3 exponential backoff retries (1s, 2s) before isolation into DLQ. Zero message loss.</p>
            </div>
          </div>

          <div className="topology-quick-links">
            <Link to="/rabbitmq" className="topo-link">
              <MessageSquare size={16} />
              <span>RabbitMQ Topology</span>
            </Link>
            <Link to="/dlq" className="topo-link">
              <AlertCircle size={16} />
              <span>DLQ Inspection ({stats.dlqDepth || 0})</span>
            </Link>
            <Link to="/chaos" className="topo-link">
              <Flame size={16} />
              <span>Chaos Testing</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
