import { useState, useEffect } from 'react';
import { Flame, AlertTriangle, CheckCircle, Power, Zap, RefreshCw, Clock } from 'lucide-react';
import { apiFetch } from '../api';

export default function Chaos() {
  const [providerUp, setProviderUp] = useState(true);
  const [stats, setStats] = useState({});
  const [lastAction, setLastAction] = useState(null);
  const [simulating, setSimulating] = useState(false);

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
    const interval = setInterval(fetchStats, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleSimulateOutage = async () => {
    setSimulating(true);
    setLastAction('Simulating provider outage...');
    try {
      const r = await apiFetch('/api/notifications/chaos?fail=true', { method: 'POST' });
      if (r.ok) {
        setProviderUp(false);
        setLastAction('Provider outage simulated. New orders will fail and go to DLQ.');
      }
    } catch (e) {
      console.error('Failed to simulate outage', e);
      setLastAction('Failed to simulate outage');
    } finally {
      setSimulating(false);
    }
  };

  const handleRestoreProvider = async () => {
    setSimulating(true);
    setLastAction('Restoring provider...');
    try {
      const r = await apiFetch('/api/notifications/chaos?fail=false', { method: 'POST' });
      if (r.ok) {
        setProviderUp(true);
        setLastAction('Provider restored. Processing will resume normally.');
      }
    } catch (e) {
      console.error('Failed to restore provider', e);
      setLastAction('Failed to restore provider');
    } finally {
      setSimulating(false);
    }
  };

  const scenarios = [
    {
      title: 'Provider Outage',
      description: 'Simulate notification provider downtime. Messages will fail and accumulate in DLQ.',
      icon: Power,
      action: handleSimulateOutage,
      disabled: !providerUp || simulating,
      severity: 'high',
    },
    {
      title: 'Restore Provider',
      description: 'Restore the notification provider. DLQ messages can be redriven for processing.',
      icon: CheckCircle,
      action: handleRestoreProvider,
      disabled: providerUp || simulating,
      severity: 'low',
    },
  ];

  return (
    <div className="page">
      <div className="page-header">
        <h2>Chaos Testing</h2>
        <p className="sub">Simulate failures to demonstrate system resilience</p>
      </div>

      {/* System Status */}
      <div className="card status-card">
        <div className="status-header">
          <h3>Current System State</h3>
          <div className={`status-indicator ${providerUp ? 'healthy' : 'unhealthy'}`}>
            {providerUp ? (
              <>
                <CheckCircle size={20} />
                <span>System Healthy</span>
              </>
            ) : (
              <>
                <AlertTriangle size={20} />
                <span>Provider Failing</span>
              </>
            )}
          </div>
        </div>
        <div className="status-details">
          <div className="status-item">
            <span className="label">DLQ Messages:</span>
            <span className={`value ${stats.dlqDepth > 0 ? 'error' : ''}`}>
              {stats.dlqDepth || 0}
            </span>
          </div>
          <div className="status-item">
            <span className="label">Queue Depth:</span>
            <span className="value">{stats.queueDepth || 0}</span>
          </div>
          <div className="status-item">
            <span className="label">Pending Outbox:</span>
            <span className="value">{stats.pendingOutbox || 0}</span>
          </div>
        </div>
      </div>

      {/* Last Action */}
      {lastAction && (
        <div className={`alert ${providerUp ? 'success' : 'warning'}`}>
          <Zap size={16} />
          <span>{lastAction}</span>
        </div>
      )}

      {/* Chaos Scenarios */}
      <div className="card">
        <h3>Failure Scenarios</h3>
        <div className="scenarios-grid">
          {scenarios.map((scenario, index) => {
            const Icon = scenario.icon;
            return (
              <div
                key={index}
                className={`scenario-card ${scenario.severity} ${scenario.disabled ? 'disabled' : ''}`}
              >
                <div className="scenario-icon">
                  <Icon size={32} />
                </div>
                <h4>{scenario.title}</h4>
                <p>{scenario.description}</p>
                <button
                  className={`btn ${scenario.severity === 'high' ? 'btn-danger' : 'btn-primary'}`}
                  onClick={scenario.action}
                  disabled={scenario.disabled}
                >
                  {simulating ? (
                    <>
                      <RefreshCw size={16} className="spin" />
                      Executing...
                    </>
                  ) : (
                    <>
                      <Flame size={16} />
                      Execute
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Demo Workflow */}
      <div className="card info-card">
        <h3>Demonstration Workflow</h3>
        <p>
          Use these controls to demonstrate the system's resilience during an SDE interview:
        </p>
        <div className="workflow-steps">
          <div className="workflow-step">
            <div className="step-number">1</div>
            <div className="step-content">
              <h4>Normal Operation</h4>
              <p>Create orders and observe successful processing. Check Dashboard and Metrics pages.</p>
            </div>
          </div>
          <div className="workflow-step">
            <div className="step-number">2</div>
            <div className="step-content">
              <h4>Simulate Provider Outage</h4>
              <p>Click "Simulate Provider Outage". New orders will fail and messages will accumulate in DLQ.</p>
            </div>
          </div>
          <div className="workflow-step">
            <div className="step-number">3</div>
            <div className="step-content">
              <h4>Observe Failure Handling</h4>
              <p>Visit DLQ page to see failed messages. Check Metrics for increased DLQ count.</p>
            </div>
          </div>
          <div className="workflow-step">
            <div className="step-number">4</div>
            <div className="step-content">
              <h4>Redrive Messages</h4>
              <p>On DLQ page, click "Redrive All" to move messages back to main queue.</p>
            </div>
          </div>
          <div className="workflow-step">
            <div className="step-number">5</div>
            <div className="step-content">
              <h4>Restore Provider</h4>
              <p>Click "Restore Provider". Messages will be processed successfully.</p>
            </div>
          </div>
          <div className="workflow-step">
            <div className="step-number">6</div>
            <div className="step-content">
              <h4>Verify Recovery</h4>
              <p>Check Notifications page to confirm all messages were sent. No data loss!</p>
            </div>
          </div>
        </div>
      </div>

      {/* Key Concepts */}
      <div className="card info-card">
        <h3>Key Concepts Demonstrated</h3>
        <div className="concepts-grid">
          <div className="concept-item">
            <Clock size={20} />
            <div>
              <h4>Transactional Outbox Pattern</h4>
              <p>Events are written to the outbox in the same transaction as the order, ensuring no events are lost.</p>
            </div>
          </div>
          <div className="concept-item">
            <RefreshCw size={20} />
            <div>
              <h4>At-Least-Once Delivery</h4>
              <p>Messages are guaranteed to be delivered at least once, with idempotent consumers handling duplicates.</p>
            </div>
          </div>
          <div className="concept-item">
            <AlertTriangle size={20} />
            <div>
              <h4>Dead Letter Queue</h4>
              <p>Failed messages are captured in DLQ for inspection and redrive, preventing message loss.</p>
            </div>
          </div>
          <div className="concept-item">
            <CheckCircle size={20} />
            <div>
              <h4>Idempotency</h4>
              <p>Using Idempotency-Key headers prevents duplicate order creation on retry.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
