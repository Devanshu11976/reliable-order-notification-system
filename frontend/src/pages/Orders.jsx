import { useState, useEffect } from 'react';
import { Search, ChevronRight, Clock, CheckCircle, Send, XCircle } from 'lucide-react';
import { apiFetch } from '../api';

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [notifications, setNotifications] = useState([]);

  const fetchOrders = async () => {
    try {
      const data = await apiFetch('/api/orders').then((r) => (r.ok ? r.json() : []));
      setOrders(data);
    } catch (e) {
      console.error('Failed to fetch orders', e);
    }
  };

  const fetchNotifications = async () => {
    try {
      const data = await apiFetch('/api/notifications').then((r) => (r.ok ? r.json() : []));
      setNotifications(data);
    } catch (e) {
      console.error('Failed to fetch notifications', e);
    }
  };

  useEffect(() => {
    fetchOrders();
    fetchNotifications();
    const interval = setInterval(() => {
      fetchOrders();
      fetchNotifications();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const filteredOrders = orders.filter((order) =>
    order.customerEmail?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    order.item?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(order.id).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getOrderTimeline = (order) => {
    const timeline = [
      {
        step: 'API Request',
        status: 'success',
        timestamp: order.createdAt,
        description: 'Order received via API',
      },
      {
        step: 'Order Created',
        status: 'success',
        timestamp: order.createdAt,
        description: `Order ${String(order.id).slice(0, 8)} created in database`,
      },
      {
        step: 'Outbox Created',
        status: 'success',
        timestamp: order.createdAt,
        description: 'Event added to outbox table',
      },
    ];

    const notification = notifications.find((n) => n.orderId === order.id);
    if (notification) {
      timeline.push({
        step: 'Published',
        status: 'success',
        timestamp: notification.createdAt,
        description: 'Event published to RabbitMQ',
      });
      timeline.push({
        step: 'RabbitMQ Confirm',
        status: 'success',
        timestamp: notification.createdAt,
        description: 'Broker acknowledged delivery',
      });
      timeline.push({
        step: 'Consumer Received',
        status: 'success',
        timestamp: notification.createdAt,
        description: 'Notification service consumed event',
      });
      timeline.push({
        step: 'Notification Sent',
        status: notification.status === 'SENT' ? 'success' : 'error',
        timestamp: notification.createdAt,
        description: notification.status === 'SENT'
          ? `Notification sent to ${notification.recipient}`
          : 'Notification failed',
      });
    } else {
      timeline.push({
        step: 'Outbox Pending',
        status: 'pending',
        timestamp: order.createdAt,
        description: 'Event waiting to be published',
      });
    }

    return timeline;
  };

  const formatDate = (date) => new Date(date).toLocaleString();

  const getStatusIcon = (status) => {
    switch (status) {
      case 'success':
        return <CheckCircle size={16} className="status-icon success" />;
      case 'error':
        return <XCircle size={16} className="status-icon error" />;
      case 'pending':
        return <Clock size={16} className="status-icon pending" />;
      default:
        return null;
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h2>Orders</h2>
        <p className="sub">View and track order processing status</p>
      </div>

      {/* Search */}
      <div className="search-bar">
        <Search size={20} className="search-icon" />
        <input
          type="text"
          placeholder="Search by email, item, or order ID..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="search-input"
        />
      </div>

      <div className="split-view">
        {/* Orders List */}
        <div className="card orders-list">
          <h3>All Orders ({filteredOrders.length})</h3>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Customer</th>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="empty">
                      No orders found
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const notification = notifications.find((n) => n.orderId === order.id);
                    const eventStatus = notification ? (notification.status === 'SENT' ? 'sent' : 'failed') : 'pending';
                    return (
                      <tr
                        key={order.id}
                        className={selectedOrder?.id === order.id ? 'selected' : ''}
                        onClick={() => setSelectedOrder(order)}
                      >
                        <td className="id">{String(order.id).slice(0, 8)}</td>
                        <td>{order.customerEmail}</td>
                        <td>{order.item}</td>
                        <td>{order.quantity}</td>
                        <td>
                          <span className={`status-badge ${eventStatus}`}>
                            {eventStatus}
                          </span>
                        </td>
                        <td>{formatDate(order.createdAt)}</td>
                        <td>
                          <ChevronRight size={16} className="chevron" />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Order Timeline */}
        {selectedOrder && (
          <div className="card order-timeline">
            <h3>Event Timeline</h3>
            <div className="order-details">
              <p><strong>Order ID:</strong> {String(selectedOrder.id).slice(0, 8)}</p>
              <p><strong>Customer:</strong> {selectedOrder.customerEmail}</p>
              <p><strong>Item:</strong> {selectedOrder.item}</p>
              <p><strong>Quantity:</strong> {selectedOrder.quantity}</p>
            </div>
            <div className="timeline">
              {getOrderTimeline(selectedOrder).map((event, index) => (
                <div key={index} className="timeline-item">
                  <div className="timeline-marker">
                    {getStatusIcon(event.status)}
                  </div>
                  <div className="timeline-content">
                    <p className="timeline-step">{event.step}</p>
                    <p className="timeline-description">{event.description}</p>
                    <p className="timeline-time">{formatDate(event.timestamp)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
