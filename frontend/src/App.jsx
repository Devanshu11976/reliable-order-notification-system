import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import CreateOrder from './pages/CreateOrder';
import Orders from './pages/Orders';
import Outbox from './pages/Outbox';
import RabbitMQ from './pages/RabbitMQ';
import Notifications from './pages/Notifications';
import DLQ from './pages/DLQ';
import Metrics from './pages/Metrics';
import Chaos from './pages/Chaos';
import './styles/index.css';

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/create-order" element={<CreateOrder />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/outbox" element={<Outbox />} />
          <Route path="/rabbitmq" element={<RabbitMQ />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/dlq" element={<DLQ />} />
          <Route path="/metrics" element={<Metrics />} />
          <Route path="/chaos" element={<Chaos />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
