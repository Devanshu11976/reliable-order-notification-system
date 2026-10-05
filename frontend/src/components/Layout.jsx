import { Link, useLocation } from 'react-router-dom';
import { Activity, ShoppingCart, Send, AlertTriangle, BarChart3, Flame, Layers, Rabbit, Plus } from 'lucide-react';

export default function Layout({ children }) {
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Dashboard', icon: Activity },
    { path: '/create-order', label: 'Create Order', icon: Plus },
    { path: '/orders', label: 'Orders', icon: ShoppingCart },
    { path: '/outbox', label: 'Outbox', icon: Layers },
    { path: '/rabbitmq', label: 'RabbitMQ', icon: Rabbit },
    { path: '/notifications', label: 'Notifications', icon: Send },
    { path: '/dlq', label: 'DLQ', icon: AlertTriangle },
    { path: '/metrics', label: 'Metrics', icon: BarChart3 },
    { path: '/chaos', label: 'Chaos Testing', icon: Flame },
  ];

  return (
    <div className="layout">
      <nav className="sidebar">
        <div className="sidebar-header">
          <h1>Order Processing</h1>
          <p className="sub">Distributed System Control Center</p>
        </div>
        <ul className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <li key={item.path}>
                <Link to={item.path} className={`nav-link ${isActive ? 'active' : ''}`}>
                  <Icon size={18} />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <main className="main-content">
        {children}
      </main>
    </div>
  );
}
