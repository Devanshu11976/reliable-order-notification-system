import { useState, useEffect } from 'react';
import { CheckCircle, XCircle, Mail, Search } from 'lucide-react';
import { apiFetch } from '../api';

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchNotifications = async () => {
    try {
      const data = await apiFetch('/api/notifications').then((r) => (r.ok ? r.json() : []));
      setNotifications(data);
    } catch (e) {
      console.error('Failed to fetch notifications', e);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 5000);
    return () => clearInterval(interval);
  }, []);

  const filteredNotifications = notifications.filter((notif) =>
    notif.recipient?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    notif.message?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(notif.eventId).toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(notif.orderId).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatDate = (date) => new Date(date).toLocaleString();

  const sentCount = notifications.filter((n) => n.status === 'SENT').length;
  const failedCount = notifications.filter((n) => n.status !== 'SENT').length;

  return (
    <div className="page">
      <div className="page-header">
        <h2>Notifications</h2>
        <p className="sub">Notification history and processing status</p>
      </div>

      {/* Stats */}
      <div className="stats-grid small">
        <div className="stat-card">
          <div className="stat-icon success">
            <CheckCircle size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Sent</p>
            <p className="stat-value">{sentCount}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon error">
            <XCircle size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Failed</p>
            <p className="stat-value">{failedCount}</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon info">
            <Mail size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Total</p>
            <p className="stat-value">{notifications.length}</p>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="search-bar">
        <Search size={20} className="search-icon" />
        <input
          type="text"
          placeholder="Search by recipient, message, event ID, or order ID..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="search-input"
        />
      </div>

      {/* Notifications Table */}
      <div className="card">
        <h3>Notification History ({filteredNotifications.length})</h3>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Event ID</th>
                <th>Order ID</th>
                <th>Recipient</th>
                <th>Message</th>
                <th>Status</th>
                <th>Created At</th>
              </tr>
            </thead>
            <tbody>
              {filteredNotifications.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty">
                    No notifications found
                  </td>
                </tr>
              ) : (
                filteredNotifications.map((notif) => (
                  <tr key={notif.eventId}>
                    <td className="id">{String(notif.eventId).slice(0, 8)}</td>
                    <td className="id">{String(notif.orderId).slice(0, 8)}</td>
                    <td>{notif.recipient}</td>
                    <td>{notif.message}</td>
                    <td>
                      <span className={`status-badge ${notif.status === 'SENT' ? 'sent' : 'failed'}`}>
                        {notif.status}
                      </span>
                    </td>
                    <td>{formatDate(notif.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Info Card */}
      <div className="card info-card">
        <h3>About Notification Processing</h3>
        <p>
          Notifications are sent by the <strong>Notification Service</strong> after consuming events from RabbitMQ:
        </p>
        <ul>
          <li>Each order event triggers exactly one notification (idempotent by eventId)</li>
          <li>Notifications are sent to the customer's email address</li>
          <li>Failed notifications are retried according to RabbitMQ retry policy</li>
          <li>After max retries, messages move to the Dead Letter Queue (DLQ)</li>
          <li>DLQ messages can be inspected and redriven from the DLQ page</li>
        </ul>
      </div>
    </div>
  );
}
