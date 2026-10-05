import { useState, useEffect } from 'react';
import { Clock, CheckCircle, ChevronDown, ChevronRight, FileJson } from 'lucide-react';
import { apiFetch } from '../api';

export default function Outbox() {
  const [outboxEvents, setOutboxEvents] = useState([]);
  const [expandedEvents, setExpandedEvents] = useState(new Set());

  const fetchOutbox = async () => {
    try {
      const data = await apiFetch('/api/orders/outbox').then((r) => (r.ok ? r.json() : []));
      setOutboxEvents(data);
    } catch (e) {
      console.error('Failed to fetch outbox events', e);
    }
  };

  useEffect(() => {
    fetchOutbox();
    const interval = setInterval(fetchOutbox, 5000);
    return () => clearInterval(interval);
  }, []);

  const toggleExpand = (id) => {
    const newExpanded = new Set(expandedEvents);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedEvents(newExpanded);
  };

  const formatDate = (date) => new Date(date).toLocaleString();

  const pendingCount = outboxEvents.filter((e) => !e.sent).length;
  const sentCount = outboxEvents.filter((e) => e.sent).length;

  return (
    <div className="page">
      <div className="page-header">
        <h2>Outbox Events</h2>
        <p className="sub">Transactional outbox pattern - reliable event publishing</p>
      </div>

      {/* Stats */}
      <div className="stats-grid small">
        <div className="stat-card">
          <div className="stat-icon warning">
            <Clock size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Pending</p>
            <p className="stat-value">{pendingCount}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon success">
            <CheckCircle size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Sent</p>
            <p className="stat-value">{sentCount}</p>
          </div>
        </div>
      </div>

      {/* Outbox Table */}
      <div className="card">
        <h3>All Outbox Events ({outboxEvents.length})</h3>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Event ID</th>
                <th>Status</th>
                <th>Created At</th>
                <th>Payload</th>
              </tr>
            </thead>
            <tbody>
              {outboxEvents.length === 0 ? (
                <tr>
                  <td colSpan="4" className="empty">
                    No outbox events
                  </td>
                </tr>
              ) : (
                outboxEvents.map((event) => (
                  <tr key={event.id}>
                    <td className="id">{String(event.id).slice(0, 8)}</td>
                    <td>
                      <span className={`status-badge ${event.sent ? 'sent' : 'pending'}`}>
                        {event.sent ? 'Sent' : 'Pending'}
                      </span>
                    </td>
                    <td>{formatDate(event.createdAt)}</td>
                    <td>
                      <button
                        className="expand-btn"
                        onClick={() => toggleExpand(event.id)}
                      >
                        <FileJson size={16} />
                        {expandedEvents.has(event.id) ? (
                          <ChevronDown size={16} />
                        ) : (
                          <ChevronRight size={16} />
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Expanded Payloads */}
        {expandedEvents.size > 0 && (
          <div className="expanded-payloads">
            {outboxEvents
              .filter((event) => expandedEvents.has(event.id))
              .map((event) => (
                <div key={event.id} className="payload-card">
                  <p className="payload-label">
                    Event: {String(event.id).slice(0, 8)}
                  </p>
                  <pre className="payload-json">{JSON.stringify(JSON.parse(event.payload), null, 2)}</pre>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Info Card */}
      <div className="card info-card">
        <h3>About the Outbox Pattern</h3>
        <p>
          The <strong>Transactional Outbox Pattern</strong> ensures reliable event publishing by:
        </p>
        <ul>
          <li>Writing events to the outbox table in the same database transaction as the order</li>
          <li>A background publisher reads unsent events and publishes them to RabbitMQ</li>
          <li>Events are marked as sent only after successful broker acknowledgment</li>
          <li>If the publisher fails, events remain in the outbox and will be retried</li>
          <li>This guarantees <strong>at-least-once delivery</strong> - no events are lost</li>
        </ul>
      </div>
    </div>
  );
}
